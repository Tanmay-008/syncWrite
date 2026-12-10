import { ConfirmChannel } from 'amqplib';
import { ChannelWrapper } from 'amqp-connection-manager';
import { QUEUES } from './queue.constants';
import { rabbitMQ } from '../config/rabbitmq.config';

let publisherChannel: ChannelWrapper | null = null;

function getPublisherChannel(): ChannelWrapper {
    if (!publisherChannel) {
        publisherChannel = rabbitMQ.createChannel({
            json: true,
            setup: async (channel: ConfirmChannel) => {
                await channel.assertQueue(QUEUES.AI_JOBS, { durable: true });
            },
        });
    }
    return publisherChannel;
}

export async function publishAIJob(payload: { jobId: string; s3Key: string, userId: string }) {
    const channel = getPublisherChannel();
    await channel.sendToQueue(QUEUES.AI_JOBS, payload, {
        persistent: true,
        contentType: 'application/json',
        messageId: payload.jobId,
    });
}