import { Search, Sparkles, SquarePen } from 'lucide-react';
import { runAction } from '../actions';
import { openAssistant } from '../assistant/open';
import { useKeyboardOpen } from '../platform/breakpoints';
import { usePreferences } from '../platform/preferences';
import { navigate, useRoute } from '../router';
import { setUi } from '../ui';

export function MobileNav() {
  const route = useRoute();
  const keyboardOpen = useKeyboardOpen();
  const prefs = usePreferences();
  const hidden =
    keyboardOpen ||
    route.name === 'search' ||
    (prefs.assistant && prefs.assistantOpen);

  return (
    <nav
      className={`mobile-floating-dock${hidden ? ' is-hidden' : ''}`}
      aria-label="Quick actions"
      aria-hidden={hidden}
    >
      <button
        type="button"
        className="mobile-dock-circle"
        aria-label="Search"
        onClick={() => {
          setUi({ mobileSidebar: false });
          navigate({ name: 'search', query: '' });
        }}
      >
        <Search size={20} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        className="mobile-dock-pill"
        aria-label="Ask Assistant"
        onClick={() => openAssistant()}
      >
        <span className="mobile-dock-badge" aria-hidden="true">
          <Sparkles size={15} strokeWidth={1.85} />
        </span>
        <span>Ask Assistant</span>
      </button>
      <button
        type="button"
        className="mobile-dock-circle"
        aria-label="New page"
        onClick={() => {
          setUi({ mobileSidebar: false });
          runAction('page.new');
        }}
      >
        <SquarePen size={20} strokeWidth={1.75} />
      </button>
    </nav>
  );
}
