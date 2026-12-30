import { useEffect, useState, useCallback } from "react";
import type { Editor } from "@tiptap/react";
import { Sparkles } from "lucide-react";
import type { AISelectionRange } from "@/types/ai";

interface AIBubbleMenuProps {
  editor: Editor | null;
  onAskAI: (selectedText: string, range: AISelectionRange) => void;
}

interface MenuPosition {
  top: number;
  left: number;
  text: string;
  range: AISelectionRange;
}

export function AIBubbleMenu({ editor, onAskAI }: AIBubbleMenuProps) {
  const [menu, setMenu] = useState<MenuPosition | null>(null);

  const updateMenu = useCallback(() => {
    if (!editor || editor.isDestroyed) {
      setMenu(null);
      return;
    }

    const { from, to, empty } = editor.state.selection;
    if (empty || from === to) {
      setMenu(null);
      return;
    }

    const selectedText = editor.state.doc.textBetween(from, to, " ").trim();
    if (!selectedText) {
      setMenu(null);
      return;
    }

    try {
      const startCoords = editor.view.coordsAtPos(from);
      const endCoords = editor.view.coordsAtPos(to);
      const centerX = (startCoords.left + endCoords.right) / 2;
      const top = Math.max(12, startCoords.top - 42);
      const clampedLeft = Math.max(
        60,
        Math.min(window.innerWidth - 60, centerX)
      );

      setMenu({
        top,
        left: clampedLeft,
        text: selectedText,
        range: { from, to },
      });
    } catch {
      setMenu(null);
    }
  }, [editor]);

  useEffect(() => {
    if (!editor) return;

    const handleBlur = () => {
      // Delay hiding slightly so mousedown on the Ask AI button registers first
      window.setTimeout(() => {
        if (!editor.isFocused) {
          setMenu(null);
        }
      }, 150);
    };

    editor.on("selectionUpdate", updateMenu);
    editor.on("blur", handleBlur);
    window.addEventListener("resize", updateMenu);

    return () => {
      editor.off("selectionUpdate", updateMenu);
      editor.off("blur", handleBlur);
      window.removeEventListener("resize", updateMenu);
    };
  }, [editor, updateMenu]);

  if (!menu) {
    return null;
  }

  return (
    <div
      style={{ top: `${menu.top}px`, left: `${menu.left}px` }}
      className="fixed z-30 -translate-x-1/2 animate-in fade-in zoom-in-95 duration-100"
    >
      <button
        type="button"
        onMouseDown={(e) => {
          e.preventDefault();
          onAskAI(menu.text, menu.range);
          setMenu(null);
        }}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 shadow-md transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
      >
        <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
        <span>Ask AI</span>
      </button>
    </div>
  );
}
