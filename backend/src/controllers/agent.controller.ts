import { Response } from "express";
import { AuthRequest } from "../middleware/auth.middleware";
import { askAgentService } from "../service/agent.service";
import { ApiError } from "../utils/ApiError";
import { asyncHandler } from "../utils/asyncHandler";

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

    const response = await askAgentService(userQuestion.trim(), documentId, userId);
    return res.status(response.statusCode).json(response);
});