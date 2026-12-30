import { useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  FilePenLine,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { AIEditPayload, AIMessage } from "@/types/ai";

interface AIMessageBubbleProps {
  message: AIMessage;
  onApplyEdit: (messageId: string, edit: AIEditPayload) => void;
  onDiscardEdit: (messageId: string) => void;
  applyError?: string | null;
}

const TARGET_LABELS: Record<AIEditPayload["target"], string> = {
  selection: "Replace Selection",
  append: "Append to Document",
  full_document: "Replace Document",
};

export function AIMessageBubble({
  message,
  onApplyEdit,
  onDiscardEdit,
  applyError,
}: AIMessageBubbleProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  if (message.role === "user") {
    return (
      <div className="flex flex-col items-end gap-1.5">
        {message.selectedText && (
          <div className="max-w-[85%] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500">
            <span className="font-medium text-slate-600">Selected text: </span>
            <span className="line-clamp-2 italic">"{message.selectedText}"</span>
          </div>
        )}
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-slate-900 px-3.5 py-2.5 text-sm leading-relaxed text-white shadow-xs">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2.5">
      <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-600">
        <Sparkles className="h-3.5 w-3.5" />
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        {message.status === "loading" && (
          <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-600">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
            <span>{message.content || "Thinking about your document..."}</span>
          </div>
        )}

        {message.status === "error" && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-2.5 text-xs text-rose-700">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
            <p className="leading-relaxed break-words">
              {message.error || "Something went wrong while generating a response."}
            </p>
          </div>
        )}

        {message.status === "done" && message.content && (
          <div className="group relative rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 shadow-2xs">
            <p className="whitespace-pre-wrap break-words pr-6">
              {message.content}
            </p>
            <button
              type="button"
              onClick={() => handleCopy(message.content!)}
              title="Copy answer"
              className="absolute top-2 right-2 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-slate-400 opacity-0 transition-opacity hover:bg-slate-100 hover:text-slate-700 group-hover:opacity-100"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        )}

        {message.status === "done" && message.edit && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <FilePenLine className="h-3.5 w-3.5 text-indigo-600" />
                <span>Suggested Edit</span>
              </div>
              <Badge
                variant="secondary"
                className="h-5 rounded-md bg-slate-200/70 px-1.5 text-[10px] font-medium text-slate-700"
              >
                {TARGET_LABELS[message.edit.target]}
              </Badge>
            </div>

            <div className="space-y-2.5 p-3">
              {message.edit.explanation && (
                <p className="text-xs leading-relaxed text-slate-600">
                  {message.edit.explanation}
                </p>
              )}

              <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200/80 bg-slate-50 p-2.5 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap break-words">
                {message.edit.newContent}
              </div>

              {applyError && (
                <p className="text-[11px] font-medium text-rose-600">
                  {applyError}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-0.5">
                {message.edit.applyStatus === "applied" ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                    <Check className="h-3.5 w-3.5" />
                    Applied
                  </span>
                ) : message.edit.applyStatus === "discarded" ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                    <X className="h-3.5 w-3.5" />
                    Discarded
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    Review before applying
                  </span>
                )}

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={message.edit.applyStatus !== "pending"}
                    onClick={() => onDiscardEdit(message.id)}
                    className="cursor-pointer"
                  >
                    Discard
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    disabled={message.edit.applyStatus !== "pending"}
                    onClick={() => onApplyEdit(message.id, message.edit!)}
                    className="cursor-pointer bg-slate-900 text-white hover:bg-slate-800"
                  >
                    Apply
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
