import { ConfirmChannel, ConsumeMessage } from "amqplib";
import { QUEUES } from "./queue.constants";
import { rabbitMQ } from "../config/rabbitmq.config";
import { getChildLogger } from "../utils/logger";

const logger = getChildLogger("AIReplyConsumer");

export interface AIResultPayload {
    jobId: string;
    status: "COMPLETED" | "FAILED";
    userId?: string;
    s3Key?: string;
    answer?: string | null;
    result?: Record<string, unknown> | null;
    error?: string | null;
}

export function startAIReplyConsumer(
    onResult: (result: AIResultPayload) => Promise<void>
) {
    rabbitMQ.createChannel({
        setup: async (channel: ConfirmChannel) => {
            await channel.assertQueue(QUEUES.AI_JOBS_REPLY, { durable: true });
            await channel.prefetch(10);

            await channel.consume(QUEUES.AI_JOBS_REPLY, async (msg: ConsumeMessage | null) => {
                if (!msg) return;

                try {
                    const data: AIResultPayload = JSON.parse(msg.content.toString());
                    await onResult(data);
                    channel.ack(msg);
                } catch (err: any) {
                    logger.error(`Failed to process reply: ${err?.message || err}`);
                    channel.nack(msg, false, false);
                }
            });

            logger.info(`Consuming ${QUEUES.AI_JOBS_REPLY}`);
        },
    });
}
