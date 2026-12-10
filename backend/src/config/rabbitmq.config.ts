import amqp, { AmqpConnectionManager, ChannelWrapper, CreateChannelOpts } from 'amqp-connection-manager';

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
            console.log('[RabbitMQ] Connected');
        });

        this.connection.on('disconnect', ({ err }) => {
            this.isConnected = false;
            console.error('[RabbitMQ] Disconnected:', err?.message || 'Unknown error');
        });

        this.connection.on('connectFailed', ({ err }) => {
            console.error('[RabbitMQ] Connect failed:', err?.message || err);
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
            console.log('[RabbitMQ] Connection closed gracefully');
        }
    }
}

export const rabbitMQ = new RabbitMQClient();