import { AIResultPayload } from "../queues/consumer";
import { sseManager } from "../sse/sseManager";
import { getChildLogger } from "../utils/logger";

const logger = getChildLogger("AgentReplyService");

/** Forwards an agent reply from RabbitMQ to the waiting SSE stream (or buffers it if /stream/:id hasn't opened yet). */
export const handleAIReply = async (reply: AIResultPayload): Promise<void> => {
    const { jobId } = reply;
    if (!jobId) {
        logger.warn("Received AI reply without jobId, ignoring");
        return;
    }

    const ownerId = sseManager.getJobOwner(jobId);
    if (!ownerId) {
        logger.warn(`No active or pending job found for ${jobId} (expired or disconnected)`);
        return;
    }

    if (reply.userId && reply.userId !== ownerId) {
        logger.warn(`User mismatch for job ${jobId}, dropping reply`);
        return;
    }

    const event = reply.status === "COMPLETED" ? "result" : "error";
    sseManager.deliver(jobId, event, reply, true);
};
