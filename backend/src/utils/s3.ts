import { PutObjectCommand } from "@aws-sdk/client-s3";
import { s3Client } from "../config/s3.config";
import { randomUUID } from "node:crypto";

interface S3AgentPayload {
    document: string
    userQuery: string;
    metadata?: {
        userId: string;
        createdAt: string;
    };
}

export async function uploadToS3(data: S3AgentPayload) {
    const bucketName = process.env.AWS_S3_BUCKET_NAME;
    if (!bucketName) {
        throw new Error("AWS_S3_BUCKET_NAME is missing");
    }

    const key = randomUUID();
    const command = new PutObjectCommand({
        Bucket: bucketName,
        Key: key,
        Body: JSON.stringify(data),
        ContentType: "application/json",
    });

    await s3Client.send(command);

    return key;
}