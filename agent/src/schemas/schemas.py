from pydantic import BaseModel


class S3Metadata(BaseModel):
    userId: str
    createdAt: str


class S3Context(BaseModel):
    document: str
    userQuery: str
    metadata: S3Metadata | None = None