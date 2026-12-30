export interface AISelectionRange {
  from: number;
  to: number;
}

export type AIEditTarget = "selection" | "full_document" | "append";

export type AIEditApplyStatus = "pending" | "applied" | "discarded";

export interface AIEditPayload {
  explanation: string;
  newContent: string;
  target: AIEditTarget;
  range?: AISelectionRange;
  applyStatus?: AIEditApplyStatus;
}

export type AIResultPayload =
  | {
    type: "answer";
    content: string;
  }
  | {
    type: "edit";
    explanation: string;
    newContent: string;
    target: AIEditTarget;
  };

export interface AIMessage {
  id: string;
  role: "user" | "assistant";
  content?: string;
  selectedText?: string;
  edit?: AIEditPayload;
  status?: "loading" | "done" | "error";
  error?: string;
  createdAt: number;
}

export interface SendAIMessageParams {
  documentId: string;
  prompt: string;
  selectedText?: string;
  selectionRange?: AISelectionRange | null;
}

export interface NormalizedAIResponse {
  result?: AIResultPayload;
  error?: string;
}

export interface SubmitAIJobParams {
  documentId: string;
  userQuestion: string;
  selectedText?: string;
  selectionRange?: AISelectionRange | null;
}

export interface AIAssistantStreamHandlers {
  onQueued?: (data: { jobId?: string; status?: string }) => void;
  onChunk?: (data: unknown) => void;
  onResult: (data: unknown) => void;
  onError: (error: Error) => void;
}

export interface AIAssistantTransport {
  submitJob: (params: SubmitAIJobParams) => Promise<{ jobId: string }>;
  subscribeToJob: (
    jobId: string,
    handlers: AIAssistantStreamHandlers
  ) => () => void;
}
