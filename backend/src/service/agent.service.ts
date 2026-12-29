import mongoose from "mongoose";
import { Document } from "../model/document.model";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import { getChildLogger } from "../utils/logger";
import { uploadToS3 } from "../utils/s3";
import { xmlParser } from "../utils/xmlParser";
import { publishAIJob } from "../queues/producer";

const logger = getChildLogger("AgentService");

export const askAgentService = async (
    userQuestion: string,
    documentId: string,
    userId: string
) => {
    const jobId = crypto.randomUUID();
    const userQueryText = userQuestion.trim();
    if (!userQueryText) {
        throw new ApiError(400, "User question is required");
    }

    if (!mongoose.Types.ObjectId.isValid(documentId)) {
        throw new ApiError(400, "Invalid Document ID");
    }

    const uid = userId.toString();
    logger.info(`askAgentService started for doc ${documentId} by user ${uid}`);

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

    logger.info(`Parsing XML for doc ${documentId}`);
    const documentText = await xmlParser(documentId);
    if (!documentText) {
        throw new ApiError(400, "Document is empty");
    }

    logger.info(`Uploading payload to S3 for doc ${documentId}`);
    const objectId = await uploadToS3({
        document: documentText,
        userQuery: userQueryText,
        metadata: {
            userId: uid,
            createdAt: new Date().toISOString(),
        },
    });

    logger.info(`Enqueuing syncwriteJob for doc ${documentId} (objectId: ${objectId})`);
    await publishAIJob({
        jobId: jobId,
        s3Key: objectId,
        userId: uid,
    });

    return new ApiResponse(
        202,
        {},
        "Job added successfully"
    );
};