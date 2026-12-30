import { askAgent } from "@/api/agentApi";
import { streamAIResponse } from "@/api/eventStrime";
import type { AIAssistantTransport } from "@/types/ai";

export const defaultAIAssistantTransport: AIAssistantTransport = {
  submitJob: (params) => askAgent(params),
  subscribeToJob: (jobId, handlers) => streamAIResponse(jobId, handlers),
};
