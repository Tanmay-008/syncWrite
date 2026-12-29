import amqp, { AmqpConnectionManager, ChannelWrapper, CreateChannelOpts } from 'amqp-connection-manager';
import { getChildLogger } from '../utils/logger';

const logger = getChildLogger('RabbitMQ');

class RabbitMQClient {
    private connection: AmqpConnectionManager | null = null;
    private isConnected = false;

    connect(): AmqpConnectionManager {
        if (this.connection) return this.connection;

        const config = {
            protocol: 'amqp',
            hostname: process.env.RABBITMQ_HOST || 'localhost',
            port: parseInt(process.env.RABBITMQ_PORT || '5672', 10),
            username: process.env.RABBITMQ_USER,
            password: process.env.RABBITMQ_PASS,
            vhost: process.env.RABBITMQ_VHOST || '/',
            heartbeat: 30,
        };

        this.connection = amqp.connect([config], {
            heartbeatIntervalInSeconds: 30,
            reconnectTimeInSeconds: 5,
        });

        this.connection.on('connect', () => {
            this.isConnected = true;
            logger.info(`Connected to ${config.hostname}:${config.port} (vhost: ${config.vhost})`);
        });

        this.connection.on('disconnect', ({ err }) => {
            this.isConnected = false;
            logger.error(`Disconnected: ${err?.message || 'Unknown error'}`);
        });

        this.connection.on('connectFailed', ({ err }) => {
            logger.error(`Connect failed: ${err?.message || err}`);
        });

        return this.connection;
    }

    createChannel(opts: CreateChannelOpts): ChannelWrapper {
        if (!this.connection) {
            this.connect();
        }
        return this.connection!.createChannel(opts);
    }

    getStatus(): boolean {
        return this.isConnected;
    }

    async close(): Promise<void> {
        if (this.connection) {
            await this.connection.close();
            this.connection = null;
            this.isConnected = false;
            logger.info('Connection closed gracefully');
        }
    }
}

export const rabbitMQ = new RabbitMQClient();