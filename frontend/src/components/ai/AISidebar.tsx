import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  ArrowUp,
  RotateCcw,
  Sparkles,
  Square,
  TextQuote,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AIMessageBubble } from "@/components/ai/AIMessageBubble";
import { applyAIEdit } from "@/utils/applyAIEdit";
import type {
  AIEditApplyStatus,
  AIEditPayload,
  AIMessage,
  AISelectionRange,
  SendAIMessageParams,
} from "@/types/ai";

interface AISidebarProps {
  isOpen: boolean;
  onClose: () => void;
  documentId: string;
  editor: Editor | null;
  messages: AIMessage[];
  isStreaming: boolean;
  sendMessage: (params: SendAIMessageParams) => Promise<boolean>;
  cancelStream: () => void;
  updateEditStatus: (messageId: string, status: AIEditApplyStatus) => void;
  clearMessages: () => void;
  attachedSelection: { text: string; range: AISelectionRange } | null;
  onClearSelection: () => void;
}

const SUGGESTED_PROMPTS = [
  "Summarize this document in 3 bullet points",
  "Check for grammar and clarity improvements",
  "List the key takeaways and action items",
];

export function AISidebar({
  isOpen,
  onClose,
  documentId,
  editor,
  messages,
  isStreaming,
  sendMessage,
  cancelStream,
  updateEditStatus,
  clearMessages,
  attachedSelection,
  onClearSelection,
}: AISidebarProps) {
  const [prompt, setPrompt] = useState("");
  const [applyErrors, setApplyErrors] = useState<Record<string, string>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isOpen) {
      textareaRef.current?.focus();
    }
  }, [isOpen, attachedSelection]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isStreaming]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? prompt).trim();
    if (!text || isStreaming) return;

    const currentSelection = attachedSelection;
    if (!overridePrompt) {
      setPrompt("");
    }
    if (currentSelection) {
      onClearSelection();
    }

    await sendMessage({
      documentId,
      prompt: text,
      selectedText: currentSelection?.text,
      selectionRange: currentSelection?.range ?? null,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleApplyEdit = (messageId: string, edit: AIEditPayload) => {
    const result = applyAIEdit(editor, edit);
    if (result.ok) {
      setApplyErrors((prev) => {
        const next = { ...prev };
        delete next[messageId];
        return next;
      });
      updateEditStatus(messageId, "applied");
    } else {
      setApplyErrors((prev) => ({
        ...prev,
        [messageId]: result.error || "Could not apply edit.",
      }));
    }
  };

  const handleDiscardEdit = (messageId: string) => {
    updateEditStatus(messageId, "discarded");
  };

  return (
    <aside
      aria-label="AI Assistant"
      className="flex h-full w-full shrink-0 flex-col border-l border-slate-200 bg-white sm:w-[360px] lg:w-[400px]"
    >
      {/* Header */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 px-4">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-50 text-indigo-600">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <span className="text-sm font-semibold text-slate-800">
            SyncWrite AI
          </span>
        </div>

        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={clearMessages}
              title="Clear chat"
              aria-label="Clear chat"
              className="cursor-pointer text-slate-400 hover:text-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            title="Close AI Assistant"
            aria-label="Close AI Assistant"
            className="cursor-pointer text-slate-400 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Messages area */}
      <div
        ref={scrollRef}
        className="flex-1 space-y-4 overflow-y-auto px-4 py-4"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-2 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-indigo-100 bg-indigo-50/80 text-indigo-600">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-800">
              Ask about this document
            </h3>
            <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-slate-500">
              Ask questions, summarize sections, or select text in the editor to
              get targeted suggestions.
            </p>

            <div className="mt-5 flex w-full flex-col gap-2">
              {SUGGESTED_PROMPTS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => handleSubmit(suggestion)}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100/80"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) => (
            <AIMessageBubble
              key={message.id}
              message={message}
              onApplyEdit={handleApplyEdit}
              onDiscardEdit={handleDiscardEdit}
              applyError={applyErrors[message.id]}
            />
          ))
        )}
      </div>

      {/* Prompt composer */}
      <div className="shrink-0 border-t border-slate-200 bg-slate-50/50 p-3">
        {attachedSelection && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-xs text-indigo-900">
            <div className="flex min-w-0 items-center gap-1.5">
              <TextQuote className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
              <span className="truncate font-medium">
                {attachedSelection.text}
              </span>
            </div>
            <button
              type="button"
              onClick={onClearSelection}
              aria-label="Remove selected text context"
              className="inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded text-indigo-500 hover:bg-indigo-100 hover:text-indigo-800"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-2xs focus-within:border-slate-300 focus-within:ring-2 focus-within:ring-slate-200/70">
          <textarea
            ref={textareaRef}
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              attachedSelection
                ? "Ask AI about the selected text..."
                : "Ask a question about this document..."
            }
            disabled={isStreaming}
            className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-1 py-0.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
          />

          {isStreaming ? (
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              onClick={cancelStream}
              title="Stop generating"
              aria-label="Stop generating"
              className="shrink-0 cursor-pointer rounded-lg border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </Button>
          ) : (
            <Button
              type="button"
              size="icon-sm"
              disabled={!prompt.trim()}
              onClick={() => handleSubmit()}
              title="Send message"
              aria-label="Send message"
              className="shrink-0 cursor-pointer rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
          )}
        </div>
        <p className="mt-1.5 px-1 text-[10px] text-slate-400">
          Press Enter to send, Shift+Enter for a new line
        </p>
      </div>
    </aside>
  );
}
