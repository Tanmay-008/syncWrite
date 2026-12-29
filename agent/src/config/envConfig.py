from pathlib import Path

from pydantic import ValidationError
from pydantic_settings import BaseSettings, SettingsConfigDict

from src.exception.main import AgentException

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    app_env: str = "development"

    aws_s3_access_key: str
    aws_s3_secret_key: str
    aws_s3_bucket_name: str
    aws_region: str = "ap-south-1"
    rabbitmq_user: str
    rabbitmq_pass: str
    rabbitmq_host: str
    rabbitmq_port: int = 5672

    redis_host_url: str
    redis_port: int = 19567
    redis_username: str = "default"
    redis_password: str

    gemini_api_key: str = ""
    openai_api_key: str = ""

    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )


def load_settings() -> Settings:
    try:
        return Settings()
    except ValidationError as e:
        raise AgentException(
            message=f"Invalid environment configuration: {e}",
            what_failed="env_configuration",
            where_failed="src/config/envConfig.py",
        ) from e


env = load_settings()
