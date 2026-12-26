import {
  Bold,
  CheckSquare,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  IndentDecrease,
  IndentIncrease,
  Italic,
  KeyboardOff,
  Link2,
  List,
  ListOrdered,
  Minus,
  Plus,
  Quote,
  Redo2,
  Table2,
  Type,
  Undo2,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { focusedEditor, undoRedo } from "../editor/commits";
import { useKeyboardOpen } from "../platform/breakpoints";
import { useRoute } from "../router";

function exec(cmd: string, value?: string) {
  try {
    document.execCommand(cmd, false, value);
  } catch {
    // ignore when no editable surface is active
  }
}

interface BlockOption {
  id: string;
  label: string;
  icon: LucideIcon;
  run: () => void;
}

const BASIC_BLOCKS: readonly BlockOption[] = [
  {
    id: "text",
    label: "Text",
    icon: Type,
    run: () => {
      const ed = focusedEditor();
      if (ed) ed.chain().focus().setParagraph().run();
      else exec("formatBlock", "p");
    },
  },
  {
    id: "h1",
    label: "Heading 1",
    icon: Heading1,
    run: () => {
      const ed = focusedEditor();
      if (ed) ed.chain().focus().toggleHeading({ level: 1 }).run();
      else exec("formatBlock", "h1");
    },
  },
  {
    id: "h2",
    label: "Heading 2",
    icon: Heading2,
    run: () => {
      const ed = focusedEditor();
      if (ed) ed.chain().focus().toggleHeading({ level: 2 }).run();
      else exec("formatBlock", "h2");
    },
  },
  {
    id: "h3",
    label: "Heading 3",
    icon: Heading3,
    run: () => {
      const ed = focusedEditor();
      if (ed) ed.chain().focus().toggleHeading({ level: 3 }).run();
      else exec("formatBlock", "h3");
    },
  },
  {
    id: "todo",
    label: "To-do list",
    icon: CheckSquare,
    run: () => {
      const ed = focusedEditor();
      if (ed) ed.chain().focus().toggleTaskList().run();
      else exec("insertText", "[] ");
    },
  },
  {
    id: "bullet",
    label: "Bulleted list",
    icon: List,
    run: () => {
      const ed = focusedEditor();
      if (ed) ed.chain().focus().toggleBulletList().run();
      else exec("insertUnorderedList");
    },
  },
  {
    id: "ordered",
    label: "Numbered list",
    icon: ListOrdered,
    run: () => {
      const ed = focusedEditor();
      if (ed) ed.chain().focus().toggleOrderedList().run();
      else exec("insertOrderedList");
    },
  },
  {
    id: "quote",
    label: "Quote",
    icon: Quote,
    run: () => {
      const ed = focusedEditor();
      if (ed) ed.chain().focus().toggleBlockquote().run();
      else exec("formatBlock", "blockquote");
    },
  },
  {
    id: "code",
    label: "Code block",
    icon: Code2,
    run: () => {
      const ed = focusedEditor();
      if (ed) ed.chain().focus().toggleCodeBlock().run();
      else exec("insertText", "```\n```");
    },
  },
  {
    id: "divider",
    label: "Divider",
    icon: Minus,
    run: () => {
      const ed = focusedEditor();
      if (ed) ed.chain().focus().setHorizontalRule().run();
      else exec("insertHorizontalRule");
    },
  },
  {
    id: "table",
    label: "Table",
    icon: Table2,
    run: () => {
      const ed = focusedEditor();
      if (ed && typeof ed.chain().focus().insertTable === "function") {
        ed.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
      } else {
        exec("insertText", "/table");
      }
    },
  },
  {
    id: "slash",
    label: "All blocks…",
    icon: Plus,
    run: () => {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.isContentEditable) {
        exec("insertText", "/");
      }
    },
  },
];

function hideKeyboard() {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

export function MobileBlockToolbar() {
  const route = useRoute();
  const keyboardOpen = useKeyboardOpen();
  const [sheetOpen, setSheetOpen] = useState(false);

  if (route.name !== "page" || (!keyboardOpen && !sheetOpen)) return null;

  return (
    <>
      {sheetOpen && (
        <div className="block-sheet-backdrop" onClick={() => setSheetOpen(false)}>
          <div
            className="block-sheet"
            role="dialog"
            aria-label="Basic blocks"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="block-sheet-handle" aria-hidden="true" />
            <div className="block-sheet-head">
              <h3>Basic blocks</h3>
              <button
                type="button"
                className="icon-button small"
                aria-label="Close block picker"
                onClick={() => setSheetOpen(false)}
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            </div>
            <div className="block-sheet-grid">
              {BASIC_BLOCKS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="block-sheet-tile"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      item.run();
                      setSheetOpen(false);
                    }}
                  >
                    <Icon size={18} strokeWidth={1.75} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {keyboardOpen && (
        <div className="mobile-block-toolbar" role="toolbar" aria-label="Formatting toolbar">
          <button
            type="button"
            className={sheetOpen ? "is-active" : undefined}
            aria-label="Add block"
            aria-expanded={sheetOpen}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setSheetOpen((open) => !open)}
          >
            <Plus size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label="Heading"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const ed = focusedEditor();
              if (ed) ed.chain().focus().toggleHeading({ level: 2 }).run();
              else exec("formatBlock", "h2");
            }}
          >
            <Heading2 size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label="Bold"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const ed = focusedEditor();
              if (ed) ed.chain().focus().toggleBold().run();
              else exec("bold");
            }}
          >
            <Bold size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label="Italic"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const ed = focusedEditor();
              if (ed) ed.chain().focus().toggleItalic().run();
              else exec("italic");
            }}
          >
            <Italic size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label="Checklist"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const ed = focusedEditor();
              if (ed) ed.chain().focus().toggleTaskList().run();
              else exec("insertText", "[] ");
            }}
          >
            <CheckSquare size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label="Link"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec("insertText", "[[")}
          >
            <Link2 size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label="Indent"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec("indent")}
          >
            <IndentIncrease size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label="Outdent"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec("outdent")}
          >
            <IndentDecrease size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label="Undo"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => undoRedo("undo")}
          >
            <Undo2 size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label="Redo"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => undoRedo("redo")}
          >
            <Redo2 size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label="Hide keyboard"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setSheetOpen(false);
              hideKeyboard();
            }}
          >
            <KeyboardOff size={18} strokeWidth={1.75} />
          </button>
        </div>
      )}
    </>
  );
}
