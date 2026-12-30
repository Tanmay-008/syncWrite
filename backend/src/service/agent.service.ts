import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { Document } from "../model/document.model";
import { ApiError } from "../utils/ApiError";
import { getChildLogger } from "../utils/logger";
import { uploadToS3 } from "../utils/s3";
import { xmlParser } from "../utils/xmlParser";
import { publishAIJob } from "../queues/producer";

const logger = getChildLogger("AgentService");

export interface AgentJob {
    jobId: string;
    s3Key: string;
    userId: string;
}


export const createAgentJob = async (
    userQuestion: string,
    documentId: string,
    userId: string
): Promise<AgentJob> => {
    const userQueryText = userQuestion.trim();
    if (!userQueryText) {
        throw new ApiError(400, "User question is required");
    }

    if (!mongoose.Types.ObjectId.isValid(documentId)) {
        throw new ApiError(400, "Invalid Document ID");
    }

    const uid = userId.toString();
    logger.info(`createAgentJob started for doc ${documentId} by user ${uid}`);

    const document = await Document.findById(documentId)
        .select("authorId collaborators")
        .lean();

    if (!document) {
        throw new ApiError(404, "Document not found");
    }

    const isAuthor = document.authorId?.toString() === uid;
    const isCollaborator =
        document.collaborators?.some((c) => c?.toString() === uid) ?? false;

    if (!isAuthor && !isCollaborator) {
        throw new ApiError(403, "You do not have access to this document");
    }

    const documentText = await xmlParser(documentId);
    if (!documentText) {
        throw new ApiError(400, "Document is empty");
    }

    const s3Key = await uploadToS3({
        document: documentText,
        userQuery: userQueryText,
        metadata: {
            userId: uid,
            createdAt: new Date().toISOString(),
        },
    });

    return { jobId: randomUUID(), s3Key, userId: uid };
};

export const dispatchAgentJob = async (job: AgentJob): Promise<void> => {
    logger.info(`Publishing AI job ${job.jobId} (s3Key: ${job.s3Key})`);
    await publishAIJob(job);
};
