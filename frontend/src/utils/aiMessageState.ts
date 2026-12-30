import type {
  AIEditApplyStatus,
  AIMessage,
  AIResultPayload,
  AISelectionRange,
} from "@/types/ai";

export function createPromptMessages(params: {
  prompt: string;
  selectedText?: string;
}): {
  userMessage: AIMessage;
  assistantPlaceholder: AIMessage;
} {
  const now = Date.now();
  return {
    userMessage: {
      id: crypto.randomUUID(),
      role: "user",
      content: params.prompt,
      selectedText: params.selectedText,
      createdAt: now,
    },
    assistantPlaceholder: {
      id: crypto.randomUUID(),
      role: "assistant",
      status: "loading",
      content: "Sending question...",
      createdAt: now + 1,
    },
  };
}

export function updateLoadingMessageText(
  messages: AIMessage[],
  assistantId: string,
  text: string
): AIMessage[] {
  return messages.map((msg) =>
    msg.id === assistantId && msg.status === "loading"
      ? { ...msg, content: text }
      : msg
  );
}

export function applyAssistantResult(
  messages: AIMessage[],
  assistantId: string,
  result: AIResultPayload,
  capturedRange?: AISelectionRange
): AIMessage[] {
  return messages.map((msg) => {
    if (msg.id !== assistantId) return msg;

    if (result.type === "answer") {
      return {
        ...msg,
        status: "done",
        content: result.content,
      };
    }

    return {
      ...msg,
      status: "done",
      edit: {
        explanation: result.explanation,
        newContent: result.newContent,
        target: result.target,
        range: result.target === "selection" ? capturedRange : undefined,
        applyStatus: "pending",
      },
    };
  });
}

export function markAssistantError(
  messages: AIMessage[],
  assistantId: string,
  error: string,
  onlyIfLoading = false
): AIMessage[] {
  return messages.map((msg) => {
    if (msg.id !== assistantId) return msg;
    if (onlyIfLoading && msg.status !== "loading") return msg;
    return {
      ...msg,
      status: "error",
      error,
    };
  });
}

export function updateMessageEditStatus(
  messages: AIMessage[],
  messageId: string,
  applyStatus: AIEditApplyStatus
): AIMessage[] {
  return messages.map((msg) =>
    msg.id === messageId && msg.edit
      ? {
          ...msg,
          edit: {
            ...msg.edit,
            applyStatus,
          },
        }
      : msg
  );
}
