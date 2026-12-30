from typing import Any

from src.exception.main import AgentException
from src.graph import graph
from src.infra.rabbitmq import rmq
from src.infra.s3 import S3Client
from src.schemas.agent_state import AgentState
from src.schemas.schemas import S3Context
from src.utils.logger import get_logger
from src.workers.producer import send_reply

logger = get_logger(__name__)


def handle_ai_job(message: dict[str, Any], s3_client: S3Client) -> dict[str, Any]:
    logger.info("Received job message: %s", message)

    if not isinstance(message, dict):
        raise AgentException(
            message="Invalid job message format: expected JSON object",
            what_failed="invalid_job_payload",
            where_failed="handle_ai_job",
        )

    job_id = message.get("jobId")
    user_id = message.get("userId")
    s3_key = message.get("s3Key") or message.get("s3_key")

    if not isinstance(s3_key, str) or not s3_key.strip():
        logger.error("No s3Key in the message")
        raise AgentException(
            message="Missing or invalid 's3Key' in job message",
            what_failed="missing_s3_key",
            where_failed="handle_ai_job",
        )

    s3_key = s3_key.strip()

    try:
        data = s3_client.get_data(s3_key)
        s3_context = S3Context(**data)

        if s3_context.document is None or not s3_context.userQuery.strip():
            raise AgentException(
                message="No document or userQuery in the S3 payload",
                what_failed="invalid_s3_payload",
                where_failed="handle_ai_job",
            )
        print(s3_context)

        initial_state: AgentState = {
            "documentContent": s3_context.document,
            "user_query": s3_context.userQuery,
            "query_type": "qa",
            "result": None,
        }
        final_state = graph.invoke(initial_state)

        node_result = final_state.get("result") or {}
        answer = (
            node_result.get("content")
            if isinstance(node_result, dict)
            else None
        )

        reply_payload = send_reply(
            job_id=job_id,
            status="COMPLETED",
            result=node_result if isinstance(node_result, dict) else None,
            answer=answer,
            user_id=user_id,
            s3_key=s3_key,
        )

        logger.info(
            "Job completed | jobId=%s query_type=%s",
            job_id,
            final_state.get("query_type"),
        )
        return reply_payload

    except Exception as exc:
        if job_id:
            try:
                send_reply(
                    job_id=job_id,
                    status="FAILED",
                    error=str(exc),
                    user_id=user_id,
                    s3_key=s3_key,
                )
            except Exception:
                logger.exception(
                    "Failed to publish error reply for jobId=%s", job_id
                )
        raise


def agent_service(s3_client: S3Client) -> None:
    rmq.consumer(
        queue_name=rmq.jobs_queue,
        callback=lambda msg: handle_ai_job(msg, s3_client),
    )
