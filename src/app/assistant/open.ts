import { desktop } from '../platform/desktop';
import { getPreferences, setPreferences } from '../platform/preferences';
import { openTab } from '../tabs';
import { openDialog, setUi } from '../ui';

export const ASSISTANT_DRAFT_EVENT = 'meteon:assistant-draft';

let pendingDraft: string | null = null;

export function consumeAssistantDraft(): string | null {
  const value = pendingDraft;
  pendingDraft = null;
  return value;
}

export function openAssistant(draft?: string): void {
  const cleanDraft = draft?.trim();
  if (cleanDraft) {
    pendingDraft = cleanDraft;
  }
  setUi({ mobileSidebar: false });
  const prefs = getPreferences();
  if (!desktop?.assistant && !desktop?.acp) {
    openDialog({ kind: 'settings', section: 'assistant' });
    return;
  }
  if (prefs.assistantEngine === 'acp' && desktop?.acp && prefs.acpChatLocation === 'tab') {
    setPreferences({ assistant: true });
    openTab('#/agent');
    return;
  }
  setPreferences({ assistant: true, assistantOpen: true });
  if (cleanDraft) {
    window.dispatchEvent(new CustomEvent(ASSISTANT_DRAFT_EVENT, { detail: cleanDraft }));
  }
}

export function toggleAssistant(): void {
  const prefs = getPreferences();
  if (prefs.assistant && prefs.assistantOpen && (desktop?.assistant || desktop?.acp)) {
    setPreferences({ assistantOpen: false });
    return;
  }
  openAssistant();
}
