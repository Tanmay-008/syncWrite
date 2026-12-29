import sys

from src.config.envConfig import env
from src.exception.main import AgentException
from src.infra.s3 import s3
from src.infra.rabbitmq import rmq
from src.services.agent_service import agent_service
from src.utils.logger import get_logger

logger = get_logger(__name__)


def main() -> None:
    logger.info("Starting agent in %s mode", env.app_env)
    s3.connect()
    logger.info("S3 connected successfully.")

    rmq.connect()
    logger.info("S3 and RabbitMQ connected successfully.")

    agent_service(s3_client=s3)


if __name__ == "__main__":
    try:
        main()
    except AgentException as e:
        logger.error("Agent startup failed: %s", e)
        sys.exit(1)
    except KeyboardInterrupt:
        logger.info("Shutting down agent...")
        rmq.close()
        sys.exit(0)
    except Exception:
        logger.exception("Unexpected error during startup")
        sys.exit(1)
