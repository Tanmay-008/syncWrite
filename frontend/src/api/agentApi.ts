import { axiosAPI } from "@/lib/axios";
import type { SubmitAIJobParams } from "@/types/ai";

export interface AskAgentResponse {
  jobId: string;
  message?: string;
}

/** POST /api/v1/agent/ask/:documentId — queues job in RabbitMQ and returns 202 with jobId. */
export const askAgent = async ({
  documentId,
  userQuestion,
  selectedText,
  selectionRange,
}: SubmitAIJobParams): Promise<AskAgentResponse> => {
  const response = await axiosAPI.post(
    `/agent/ask/${encodeURIComponent(documentId)}`,
    {
      userQuestion,
      ...(selectedText ? { selectedText } : {}),
      ...(selectionRange ? { selectionRange } : {}),
    }
  );

  const payload = response.data;
  const jobId = payload?.data?.jobId ?? payload?.jobId;

  if (!jobId || typeof jobId !== "string") {
    throw new Error(
      payload?.message || "Server did not return a jobId for the AI request."
    );
  }

  return {
    jobId,
    message: payload?.message,
  };
};
