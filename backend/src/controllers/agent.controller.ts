import { Response } from "express";
import { AuthRequest } from "../middleware/auth.middleware";
import { createAgentJob, dispatchAgentJob } from "../service/agent.service";
import { sseManager } from "../sse/sseManager";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import { asyncHandler } from "../utils/asyncHandler";
import { getChildLogger } from "../utils/logger";

const logger = getChildLogger("AgentController");

/** POST /api/v1/agent/ask/:id — pushes job to RabbitMQ and returns 202 with jobId. */
export const askAgent = asyncHandler(async (req: AuthRequest, res: Response) => {
    const { userQuestion } = req.body ?? {};
    const userId = req.user?.userId;
    const documentId = req.params.id as string;

    if (!userId) {
        throw new ApiError(401, "User not authenticated");
    }

    if (!documentId || typeof userQuestion !== "string" || !userQuestion.trim()) {
        throw new ApiError(400, "userQuestion and documentId are required");
    }

    const uid = userId.toString();
    const job = await createAgentJob(userQuestion.trim(), documentId, uid);

    // Register job BEFORE publishing so an early reply from RabbitMQ is buffered cleanly.
    sseManager.registerJob(job.jobId, uid);

    try {
        await dispatchAgentJob(job);
    } catch (err: any) {
        sseManager.unregisterJob(job.jobId);
        logger.error(`Failed to dispatch job ${job.jobId}: ${err?.message || err}`);
        throw new ApiError(503, "Failed to queue AI job. Please try again.");
    }

    return res
        .status(202)
        .json(new ApiResponse(202, { jobId: job.jobId }, "Job queued successfully"));
});

/** GET /api/v1/agent/stream/:id — opens SSE stream for jobId with a 60s resetting inactivity timer. */
export const streamAgent = asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user?.userId;
    const jobId = req.params.id as string;

    if (!userId) {
        throw new ApiError(401, "User not authenticated");
    }

    if (!jobId || !jobId.trim()) {
        throw new ApiError(400, "jobId is required");
    }

    const ownerId = sseManager.getJobOwner(jobId);
    if (!ownerId) {
        throw new ApiError(404, "AI job not found or expired");
    }

    if (ownerId !== userId.toString()) {
        throw new ApiError(403, "You do not have access to this AI job");
    }

    sseManager.open(jobId, res, userId.toString());
});
