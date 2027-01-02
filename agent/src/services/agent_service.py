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


def _resolve_thread_id(message: dict[str, Any]) -> str:
    """Build a stable thread_id per document+user so InMemorySaver retains chat history across turns."""
    explicit_thread = message.get("threadId") or message.get("thread_id")
    if isinstance(explicit_thread, str) and explicit_thread.strip():
        return explicit_thread.strip()

    document_id = message.get("documentId") or message.get("document_id")
    user_id = message.get("userId") or message.get("user_id")

    if document_id and user_id:
        return f"{document_id}:{user_id}"
    if user_id:
        return f"user:{user_id}"
    return str(message.get("jobId") or "default")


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
    thread_id = _resolve_thread_id(message)

    try:
        data = s3_client.get_data(s3_key)
        s3_context = S3Context(**data)

        if s3_context.document is None or not s3_context.userQuery.strip():
            raise AgentException(
                message="No document or userQuery in the S3 payload",
                what_failed="invalid_s3_payload",
                where_failed="handle_ai_job",
            )

        initial_state: AgentState = {
            "documentContent": s3_context.document,
            "user_query": s3_context.userQuery,
            "query_type": "qa",
            "result": None,
        }

        config = {"configurable": {"thread_id": thread_id}}
        final_state = graph.invoke(initial_state, config=config)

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
            "Job completed | jobId=%s thread_id=%s query_type=%s history_len=%d",
            job_id,
            thread_id,
            final_state.get("query_type"),
            len(final_state.get("messages", [])),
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
