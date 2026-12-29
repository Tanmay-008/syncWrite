import json
from collections.abc import Callable
from typing import Any

import pika
from pika.adapters.blocking_connection import BlockingChannel
from pika.exceptions import (
    AMQPError,
    ProbableAuthenticationError,
)

from src.config.envConfig import env
from src.exception.main import AgentException
from src.utils.logger import get_logger

logger = get_logger(__name__)


class RabbitMQClient:
    def __init__(
        self,
        user: str,
        password: str,
        host: str,
        port: int,
        default_channel: str = "agent_requests",
        jobs_queue: str = "ai_jobs",
        reply_queue: str = "ai_jobs_reply",
        heartbeat: int = 60,
    ) -> None:
        self.user = user
        self.password = password
        self.host = host
        self.port = port
        self.default_channel = default_channel
        self.jobs_queue = jobs_queue
        self.reply_queue = reply_queue
        self.heartbeat = heartbeat

        self.connection: pika.BlockingConnection | None = None
        self.channel: BlockingChannel | None = None

    def connect(self) -> None:
        try:
            credentials = pika.PlainCredentials(self.user, self.password)
            parameters = pika.ConnectionParameters(
                host=self.host,
                port=self.port,
                credentials=credentials,
                heartbeat=self.heartbeat,
            )
            self.connection = pika.BlockingConnection(parameters)
            self.channel = self.connection.channel()
            logger.info("Connected to RabbitMQ using channel '%s'", self.default_channel)
        except ProbableAuthenticationError as e:
            self.close()
            raise AgentException(
                message="RabbitMQ authentication failed. Check username/password.",
                what_failed="rabbitmq_auth",
                where_failed="RabbitMQClient.connect",
            ) from e
        except (AMQPError, OSError) as e:
            self.close()
            raise AgentException(
                message=f"Failed to connect to RabbitMQ: {e}",
                what_failed="rabbitmq_connection",
                where_failed="RabbitMQClient.connect",
            ) from e

    def _get_channel(self) -> BlockingChannel:
        if not self.connection or self.connection.is_closed:
            raise AgentException(
                message="RabbitMQ is not connected. Please connect to RabbitMQ first.",
                what_failed="rabbitmq_connection",
                where_failed="RabbitMQClient._get_channel",
            )
        if self.channel is None or self.channel.is_closed:
            try:
                self.channel = self.connection.channel()
            except AMQPError as e:
                raise AgentException(
                    message=f"Failed to open RabbitMQ channel: {e}",
                    what_failed="rabbitmq_channel",
                    where_failed="RabbitMQClient._get_channel",
                ) from e
        return self.channel

    def declare_queue(self, queue_name: str) -> None:
        channel = self._get_channel()
        try:
            channel.queue_declare(queue=queue_name, durable=True)
        except AMQPError as e:
            raise AgentException(
                message=f"Failed to declare queue '{queue_name}': {e}",
                what_failed="rabbitmq_declare_queue",
                where_failed="RabbitMQClient.declare_queue",
            ) from e

    def producer(
        self,
        queue_name: str,
        payload: dict[str, Any],
    ) -> None:
        try:
            body = json.dumps(payload)
        except (TypeError, ValueError) as e:
            raise AgentException(
                message=f"Failed to serialize payload for queue '{queue_name}': {e}",
                what_failed="rabbitmq_serialize_payload",
                where_failed="RabbitMQClient.producer",
            ) from e

        channel = self._get_channel()
        self.declare_queue(queue_name)

        try:
            channel.basic_publish(
                exchange="",
                routing_key=queue_name,
                body=body,
                properties=pika.BasicProperties(
                    delivery_mode=2,
                    content_type="application/json",
                ),
            )
        except AMQPError as e:
            raise AgentException(
                message=f"Failed to publish message to '{queue_name}': {e}",
                what_failed="rabbitmq_publish",
                where_failed="RabbitMQClient.producer",
            ) from e

    def consumer(
        self,
        queue_name: str,
        callback: Callable[[dict[str, Any]], None],
    ) -> None:
        channel = self._get_channel()
        self.declare_queue(queue_name)

        def _on_message(ch, method, _properties, body: bytes) -> None:
            try:
                data = json.loads(body.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError) as e:
                logger.error("Invalid JSON payload on '%s': %s", queue_name, e)
                if ch.is_open:
                    ch.basic_nack(delivery_tag=method.delivery_tag, requeue=False)
                return

            try:
                callback(data)
                if ch.is_open:
                    ch.basic_ack(delivery_tag=method.delivery_tag)
            except AgentException as e:
                logger.error("Job failed on '%s': %s", queue_name, e, exc_info=True)
                if ch.is_open:
                    ch.basic_nack(delivery_tag=method.delivery_tag, requeue=False)
            except Exception:
                logger.exception("Unexpected error processing message on '%s'", queue_name)
                if ch.is_open:
                    ch.basic_nack(delivery_tag=method.delivery_tag, requeue=False)

        try:
            channel.basic_qos(prefetch_count=1)
            channel.basic_consume(queue=queue_name, on_message_callback=_on_message)
            logger.info("Listening on queue '%s'...", queue_name)
            channel.start_consuming()
        except AMQPError as e:
            raise AgentException(
                message=f"RabbitMQ consumer error on '{queue_name}': {e}",
                what_failed="rabbitmq_consume",
                where_failed="RabbitMQClient.consumer",
            ) from e

    def close(self) -> None:
        try:
            if self.channel and self.channel.is_open:
                self.channel.close()
            if self.connection and self.connection.is_open:
                self.connection.close()
                logger.info("RabbitMQ connection closed.")
        except Exception as e:
            logger.warning("Error while closing RabbitMQ connection: %s", e)
        finally:
            self.channel = None
            self.connection = None


rmq = RabbitMQClient(
    user=env.rabbitmq_user,
    password=env.rabbitmq_pass,
    host=env.rabbitmq_host,
    port=env.rabbitmq_port,
    default_channel="agent_requests",
)