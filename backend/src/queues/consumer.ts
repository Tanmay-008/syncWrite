import { ConfirmChannel, ConsumeMessage } from 'amqplib';
import { QUEUES } from './queue.constants';
import { rabbitMQ } from '../config/rabbitmq.config';

export interface AIResultPayload {
    jobId: string;
    status: 'COMPLETED' | 'FAILED';
    answer?: string;
    error?: string;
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
                } catch (err) {
                    console.error('[AI Consumer] Error:', err);
                    channel.nack(msg, false, false);
                }
            });

            console.log(`[RabbitMQ] Consuming ${QUEUES.AI_JOBS_REPLY}`);
        },
    });
}