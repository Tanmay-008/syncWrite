from src.config.envConfig import env
import json
import boto3
from botocore.exceptions import BotoCoreError, ClientError

from src.exception.main import AgentException


class S3Client:
    def __init__(
        self,
        bucket: str,
        region: str,
        access_key: str,
        secret_key: str,
    ):
        self.bucket = bucket
        self.region = region
        self.access_key = access_key
        self.secret_key = secret_key
        self.client = None

    def connect(self) -> None:
        try:
            self.client = boto3.client(
                "s3",
                region_name=self.region,
                aws_access_key_id=self.access_key,
                aws_secret_access_key=self.secret_key,
            )
            self.client.head_bucket(Bucket=self.bucket)
        except (ClientError, BotoCoreError) as e:
            self.client = None
            raise AgentException(
                message="Failed to initialize or verify S3 access",
                what_failed="s3_connection",
                where_failed="S3Client.connect",
            ) from e

    def get_data(self, key: str) -> dict:
        if self.client is None:
            self.connect()

        try:
            response = self.client.get_object(
                Bucket=self.bucket,
                Key=key,
            )
            content = response["Body"].read().decode("utf-8")
            return json.loads(content)
        except (ClientError, BotoCoreError, json.JSONDecodeError) as e:
            raise AgentException(
                message="Failed to retrieve or parse document from S3",
                what_failed="s3_document_retrieval",
                where_failed="S3Client.get_data",
            ) from e


s3 = S3Client(
        bucket=env.aws_s3_bucket_name,
        region=env.aws_region,
        access_key=env.aws_s3_access_key,
        secret_key=env.aws_s3_secret_key,
    )