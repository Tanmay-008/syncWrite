import type { Editor } from "@tiptap/react";
import type { AIEditPayload } from "@/types/ai";

export interface ApplyAIEditResult {
  ok: boolean;
  error?: string;
}

export function applyAIEdit(
  editor: Editor | null | undefined,
  edit: AIEditPayload
): ApplyAIEditResult {
  if (!editor || editor.isDestroyed) {
    return { ok: false, error: "Editor is not ready." };
  }

  const content = edit.newContent;
  if (!content || !content.trim()) {
    return { ok: false, error: "Generated edit content is empty." };
  }

  try {
    const docSize = editor.state.doc.content.size;

    if (edit.target === "selection") {
      if (!edit.range) {
        return {
          ok: false,
          error: "Original text selection range is missing.",
        };
      }

      const from = Math.max(0, Math.min(edit.range.from, docSize));
      const to = Math.max(from, Math.min(edit.range.to, docSize));

      const applied = editor
        .chain()
        .focus()
        .insertContentAt({ from, to }, content)
        .run();

      return applied
        ? { ok: true }
        : { ok: false, error: "Could not apply edit to selection." };
    }

    if (edit.target === "append") {
      const applied = editor
        .chain()
        .focus()
        .insertContentAt(docSize, content)
        .run();

      return applied
        ? { ok: true }
        : { ok: false, error: "Could not append content to document." };
    }

    if (edit.target === "full_document") {
      const applied = editor.commands.setContent(content);
      return applied
        ? { ok: true }
        : { ok: false, error: "Could not update full document content." };
    }

    return { ok: false, error: "Unsupported edit target." };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || "Failed to apply AI edit to editor.",
    };
  }
}
