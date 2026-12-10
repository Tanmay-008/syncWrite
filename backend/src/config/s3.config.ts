import { S3Client } from "@aws-sdk/client-s3";

const accessKey = process.env.AWS_S3_ACCESS_KEY;
const secretKey = process.env.AWS_S3_SECRET_KEY;

if (!accessKey || !secretKey) {
    throw new Error("AWS credentials are missing");
}

export const s3Client = new S3Client({
    region: "us-east-1",
    credentials: {
        accessKeyId: accessKey,
        secretAccessKey: secretKey,
    },
});
