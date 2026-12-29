from typing import Any, Literal

from src.infra.rabbitmq import rmq
from src.utils.logger import get_logger

logger = get_logger(__name__)


def send_reply(
    job_id: str | None,
    status: Literal["COMPLETED", "FAILED"],
    result: dict[str, Any] | None = None,
    answer: str | None = None,
    error: str | None = None,
    user_id: str | None = None,
    s3_key: str | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "jobId": job_id,
        "userId": user_id,
        "s3Key": s3_key,
        "status": status,
        "answer": answer,
        "result": result,
        "error": error,
    }

    rmq.producer(
        queue_name=rmq.reply_queue,
        payload=payload,
    )
    logger.info("Reply published to '%s' for jobId=%s (%s)", rmq.reply_queue, job_id, status)
    return payload
