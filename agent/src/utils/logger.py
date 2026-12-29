import logging
import os
import sys

LOG_FORMAT = "%(asctime)s | %(levelname)-8s | %(name)s | %(message)s"
DATE_FORMAT = "%Y-%m-%d %H:%M:%S"

_is_configured = False


def _resolve_log_level() -> int:
    raw_level = os.getenv("LOG_LEVEL", "").strip().upper()
    if raw_level and hasattr(logging, raw_level):
        return getattr(logging, raw_level)
    return logging.INFO


def setup_logging(level: int | None = None) -> None:
    """Configure root console logging once for the entire agent application."""
    global _is_configured
    if _is_configured:
        return

    resolved_level = level if level is not None else _resolve_log_level()
    root_logger = logging.getLogger()
    root_logger.setLevel(resolved_level)

    if not root_logger.handlers:
        console_handler = logging.StreamHandler(sys.stdout)
        console_handler.setLevel(resolved_level)
        console_handler.setFormatter(
            logging.Formatter(fmt=LOG_FORMAT, datefmt=DATE_FORMAT)
        )
        root_logger.addHandler(console_handler)

    # Reduce noise from third-party SDKs
    for noisy_logger in ("pika", "boto3", "botocore", "urllib3"):
        logging.getLogger(noisy_logger).setLevel(logging.WARNING)

    _is_configured = True


def get_logger(name: str = "syncwrite-agent") -> logging.Logger:
    """Return a configured logger instance for any module."""
    setup_logging()
    return logging.getLogger(name)


logger = get_logger("syncwrite-agent")
