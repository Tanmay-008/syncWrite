import { getBaseUrl } from "@/lib/axios";
import type { AIAssistantStreamHandlers } from "@/types/ai";

export const SSE_INACTIVITY_TIMEOUT_MS = 60_000;

/**
 * Opens an EventSource to `GET /api/v1/agent/stream/:jobId` with a 60s
 * sliding inactivity timer that resets every time stream data arrives.
 */
export function streamAIResponse(
  jobId: string,
  handlers: AIAssistantStreamHandlers,
  timeoutMs = SSE_INACTIVITY_TIMEOUT_MS
): () => void {
  const url = `${getBaseUrl()}/agent/stream/${encodeURIComponent(jobId)}`;
  let closed = false;
  let settled = false;
  let inactivityTimer: number | null = null;

  const eventSource = new EventSource(url, {
    withCredentials: true,
  });

  const clearInactivityTimer = () => {
    if (inactivityTimer !== null) {
      window.clearTimeout(inactivityTimer);
      inactivityTimer = null;
    }
  };

  const cleanup = () => {
    if (closed) return;
    closed = true;
    clearInactivityTimer();
    eventSource.close();
  };

  const fail = (error: Error) => {
    if (settled) return;
    settled = true;
    cleanup();
    handlers.onError(error);
  };

  const resetInactivityTimer = () => {
    clearInactivityTimer();
    if (closed || settled) return;
    inactivityTimer = window.setTimeout(() => {
      fail(new Error("AI response timed out after 60 seconds. Please try again."));
    }, timeoutMs);
  };

  const parseJSON = (raw: string): unknown | null => {
    try {
      return JSON.parse(raw);
    } catch {
      fail(new Error("Received invalid response from AI stream."));
      return null;
    }
  };

  // Start initial 60s countdown waiting for stream data
  resetInactivityTimer();

  eventSource.addEventListener("queued", (event) => {
    if (closed || settled) return;
    resetInactivityTimer();
    const raw = (event as MessageEvent).data;
    if (typeof raw === "string") {
      const parsed = parseJSON(raw);
      if (parsed !== null) {
        handlers.onQueued?.(parsed as { jobId?: string; status?: string });
      }
    }
  });

  eventSource.addEventListener("chunk", (event) => {
    if (closed || settled) return;
    resetInactivityTimer();
    const raw = (event as MessageEvent).data;
    if (typeof raw === "string") {
      const parsed = parseJSON(raw);
      if (parsed !== null) {
        handlers.onChunk?.(parsed);
      }
    }
  });

  const handleFinalResult = (event: Event) => {
    if (closed || settled) return;
    const raw = (event as MessageEvent).data;
    if (typeof raw !== "string") return;
    const parsed = parseJSON(raw);
    if (parsed === null) return;

    settled = true;
    cleanup();
    handlers.onResult(parsed);
  };

  eventSource.addEventListener("result", handleFinalResult);
  eventSource.onmessage = handleFinalResult;

  eventSource.addEventListener("error", (event) => {
    if (closed || settled) return;

    const raw = (event as MessageEvent).data;
    if (typeof raw === "string" && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        const msg =
          (typeof parsed?.error === "string" && parsed.error.trim()) ||
          (typeof parsed?.message === "string" && parsed.message.trim()) ||
          "AI request failed.";
        fail(new Error(msg));
        return;
      } catch {
        // Fall through to generic connection error
      }
    }

    fail(new Error("Connection to AI stream lost. Please try again."));
  });

  return cleanup;
}
