import {
  Bold,
  CheckSquare,
  Heading2,
  IndentDecrease,
  IndentIncrease,
  Italic,
  KeyboardOff,
  Link2,
  Plus,
  Undo2,
} from 'lucide-react';
import { useKeyboardOpen } from '../platform/breakpoints';
import { useRoute } from '../router';
import { undoRedo } from '../editor/commits';

function exec(cmd: string, value?: string) {
  try {
    document.execCommand(cmd, false, value);
  } catch {
    // ignore when no editable surface is active
  }
}

function insertSlashTrigger() {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active.isContentEditable) {
    exec('insertText', '/');
  }
}

function hideKeyboard() {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

export function MobileBlockToolbar() {
  const route = useRoute();
  const keyboardOpen = useKeyboardOpen();

  if (route.name !== 'page' || !keyboardOpen) return null;

  return (
    <div className="mobile-block-toolbar" role="toolbar" aria-label="Formatting toolbar">
      <button
        type="button"
        aria-label="Add block"
        onMouseDown={(e) => e.preventDefault()}
        onClick={insertSlashTrigger}
      >
        <Plus size={18} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        aria-label="Heading"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => exec('formatBlock', 'h2')}
      >
        <Heading2 size={18} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        aria-label="Bold"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => exec('bold')}
      >
        <Bold size={18} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        aria-label="Italic"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => exec('italic')}
      >
        <Italic size={18} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        aria-label="Checklist"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => exec('insertText', '[] ')}
      >
        <CheckSquare size={18} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        aria-label="Link"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => exec('insertText', '[[')}
      >
        <Link2 size={18} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        aria-label="Indent"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => exec('indent')}
      >
        <IndentIncrease size={18} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        aria-label="Outdent"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => exec('outdent')}
      >
        <IndentDecrease size={18} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        aria-label="Undo"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => undoRedo('undo')}
      >
        <Undo2 size={18} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        aria-label="Hide keyboard"
        onMouseDown={(e) => e.preventDefault()}
        onClick={hideKeyboard}
      >
        <KeyboardOff size={18} strokeWidth={1.75} />
      </button>
    </div>
  );
}
