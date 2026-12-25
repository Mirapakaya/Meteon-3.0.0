import { Search, SquarePen } from 'lucide-react';
import { runAction } from '../actions';
import { useKeyboardOpen } from '../platform/breakpoints';
import { useRoute } from '../router';
import { setUi } from '../ui';

export function MobileNav() {
  const route = useRoute();
  const keyboardOpen = useKeyboardOpen();

  return (
    <nav
      className={`mobile-floating-dock${keyboardOpen ? ' is-hidden' : ''}`}
      aria-label="Quick actions"
      aria-hidden={keyboardOpen}
    >
      <button
        type="button"
        className={`mobile-dock-circle${route.name === 'search' ? ' is-active' : ''}`}
        aria-label="Search"
        onClick={() => {
          setUi({ mobileSidebar: false });
          runAction('search');
        }}
      >
        <Search size={20} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        className="mobile-dock-pill"
        aria-label="Search or jump to page"
        onClick={() => {
          setUi({ mobileSidebar: false });
          runAction('search');
        }}
      >
        <Search size={16} strokeWidth={1.75} />
        <span>Search pages...</span>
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
