import { useCallback, useEffect, useRef, useState } from "react";
import { defaultAIAssistantTransport } from "@/services/aiAssistantService";
import { parseAIResponsePayload } from "@/utils/aiPayloadParser";
import {
  applyAssistantResult,
  createPromptMessages,
  markAssistantError,
  updateLoadingMessageText,
  updateMessageEditStatus,
} from "@/utils/aiMessageState";
import type {
  AIAssistantTransport,
  AIEditApplyStatus,
  AIMessage,
  AISelectionRange,
  SendAIMessageParams,
} from "@/types/ai";

export function useAIBot(
  transport: AIAssistantTransport = defaultAIAssistantTransport
) {
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const closeStreamRef = useRef<(() => void) | null>(null);
  const isMountedRef = useRef(true);
  const activeAssistantIdRef = useRef<string | null>(null);

  const closeActiveStream = useCallback(() => {
    if (closeStreamRef.current) {
      closeStreamRef.current();
      closeStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      closeActiveStream();
    };
  }, [closeActiveStream]);

  const finishStream = useCallback((assistantId: string) => {
    closeStreamRef.current = null;
    if (activeAssistantIdRef.current === assistantId) {
      activeAssistantIdRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  const cancelStream = useCallback(() => {
    closeActiveStream();
    const activeId = activeAssistantIdRef.current;
    activeAssistantIdRef.current = null;

    if (!isMountedRef.current) return;
    setIsStreaming(false);

    if (activeId) {
      setMessages((prev) =>
        markAssistantError(prev, activeId, "Request cancelled.", true)
      );
    }
  }, [closeActiveStream]);

  const sendMessage = useCallback(
    async ({
      documentId,
      prompt,
      selectedText,
      selectionRange,
    }: SendAIMessageParams): Promise<boolean> => {
      const trimmedPrompt = prompt.trim();
      if (!trimmedPrompt || !documentId) return false;

      closeActiveStream();
      if (activeAssistantIdRef.current) {
        const previousId = activeAssistantIdRef.current;
        setMessages((prev) =>
          markAssistantError(
            prev,
            previousId,
            "Superseded by a newer request.",
            true
          )
        );
      }

      const trimmedSelection = selectedText?.trim() || undefined;
      const capturedRange: AISelectionRange | undefined = selectionRange
        ? { ...selectionRange }
        : undefined;

      const { userMessage, assistantPlaceholder } = createPromptMessages({
        prompt: trimmedPrompt,
        selectedText: trimmedSelection,
      });

      const assistantId = assistantPlaceholder.id;
      activeAssistantIdRef.current = assistantId;

      setMessages((prev) => [...prev, userMessage, assistantPlaceholder]);
      setIsStreaming(true);

      try {
        // Step 1: POST /agent/ask/:documentId -> 202 { jobId } once queued in RabbitMQ
        const { jobId } = await transport.submitJob({
          documentId,
          userQuestion: trimmedPrompt,
          selectedText: trimmedSelection,
          selectionRange: capturedRange,
        });

        if (
          !isMountedRef.current ||
          activeAssistantIdRef.current !== assistantId
        ) {
          return false;
        }

        setMessages((prev) =>
          updateLoadingMessageText(
            prev,
            assistantId,
            "Queued — waiting for AI response..."
          )
        );

        // Step 2: Open GET /agent/stream/:jobId EventSource with 60s resetting timer
        closeStreamRef.current = transport.subscribeToJob(jobId, {
          onQueued: () => {
            if (
              !isMountedRef.current ||
              activeAssistantIdRef.current !== assistantId
            ) {
              return;
            }
            setMessages((prev) =>
              updateLoadingMessageText(
                prev,
                assistantId,
                "Thinking about your document..."
              )
            );
          },
          onChunk: (rawChunk) => {
            if (
              !isMountedRef.current ||
              activeAssistantIdRef.current !== assistantId
            ) {
              return;
            }
            const parsed = parseAIResponsePayload(rawChunk);
            if (parsed.result?.type === "answer") {
              const chunkContent = parsed.result.content;
              setMessages((prev) =>
                updateLoadingMessageText(prev, assistantId, chunkContent)
              );
            }
          },
          onResult: (rawData) => {
            if (
              !isMountedRef.current ||
              activeAssistantIdRef.current !== assistantId
            ) {
              return;
            }
            finishStream(assistantId);

            const { result, error } = parseAIResponsePayload(rawData);
            if (error || !result) {
              setMessages((prev) =>
                markAssistantError(
                  prev,
                  assistantId,
                  error || "Something went wrong."
                )
              );
              return;
            }

            setMessages((prev) =>
              applyAssistantResult(prev, assistantId, result, capturedRange)
            );
          },
          onError: (err) => {
            if (
              !isMountedRef.current ||
              activeAssistantIdRef.current !== assistantId
            ) {
              return;
            }
            finishStream(assistantId);

            const errorMessage =
              err.message || "Connection to AI stream lost. Please try again.";

            setMessages((prev) =>
              markAssistantError(prev, assistantId, errorMessage)
            );
          },
        });

        return true;
      } catch (err: any) {
        if (!isMountedRef.current) return false;
        finishStream(assistantId);

        const message =
          err?.response?.data?.message ||
          err?.message ||
          "Failed to send question to AI assistant.";

        setMessages((prev) => markAssistantError(prev, assistantId, message));
        return false;
      }
    },
    [closeActiveStream, finishStream, transport]
  );

  const updateEditStatus = useCallback(
    (messageId: string, applyStatus: AIEditApplyStatus) => {
      setMessages((prev) =>
        updateMessageEditStatus(prev, messageId, applyStatus)
      );
    },
    []
  );

  const clearMessages = useCallback(() => {
    closeActiveStream();
    activeAssistantIdRef.current = null;
    setIsStreaming(false);
    setMessages([]);
  }, [closeActiveStream]);

  return {
    messages,
    isStreaming,
    sendMessage,
    cancelStream,
    updateEditStatus,
    clearMessages,
  };
}
