import type { NormalizedAIResponse } from "@/types/ai";

type PayloadNormalizer = (
  obj: Record<string, unknown>
) => NormalizedAIResponse | null;

const normalizers: PayloadNormalizer[] = [
  // Backend FAILED reply
  (obj) =>
    obj.status === "FAILED"
      ? {
          error:
            typeof obj.error === "string" && obj.error.trim()
              ? obj.error
              : "AI request failed while processing.",
        }
      : null,

  // Backend COMPLETED reply with Python agent QA node result: { result: { type: "qa", content: "..." } }
  (obj) => {
    const nested = obj.result;
    if (nested && typeof nested === "object") {
      const record = nested as Record<string, unknown>;
      if (typeof record.content === "string" && record.content.trim()) {
        return { result: { type: "answer", content: record.content } };
      }
    }
    return null;
  },

  // Top-level answer string from RabbitMQ reply payload
  (obj) =>
    typeof obj.answer === "string" && obj.answer.trim()
      ? { result: { type: "answer", content: obj.answer } }
      : null,

  // Plain { content: "..." } payload
  (obj) =>
    typeof obj.content === "string" && obj.content.trim()
      ? { result: { type: "answer", content: obj.content } }
      : null,

  // Error field fallback
  (obj) =>
    typeof obj.error === "string" && obj.error.trim()
      ? { error: obj.error }
      : null,
];

export function parseAIResponsePayload(raw: unknown): NormalizedAIResponse {
  if (!raw || typeof raw !== "object") {
    return { error: "Received an unrecognized response from the AI assistant." };
  }

  const record = raw as Record<string, unknown>;
  for (const normalize of normalizers) {
    const output = normalize(record);
    if (output) return output;
  }

  return { error: "Received an empty or unrecognized response from the AI assistant." };
}
