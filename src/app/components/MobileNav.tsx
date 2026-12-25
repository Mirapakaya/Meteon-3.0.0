import { Home, Inbox, Search, SquarePen } from 'lucide-react';
import { runAction } from '../actions';
import { useUnreadCount } from '../notifications';
import { useKeyboardOpen } from '../platform/breakpoints';
import { useRoute } from '../router';
import { setUi, useUi } from '../ui';

export function MobileNav() {
  const route = useRoute();
  const ui = useUi();
  const unread = useUnreadCount();
  const keyboardOpen = useKeyboardOpen();

  return (
    <nav
      className={`mobile-bottom-nav${keyboardOpen ? ' is-hidden' : ''}`}
      aria-label="Primary navigation"
      aria-hidden={keyboardOpen}
    >
      <button
        type="button"
        className={`mobile-nav-btn${route.name === 'home' && !ui.mobileSidebar ? ' is-active' : ''}`}
        aria-label="Home"
        aria-current={route.name === 'home' ? 'page' : undefined}
        onClick={() => {
          setUi({ mobileSidebar: false });
          runAction('go.home');
        }}
      >
        <Home size={22} strokeWidth={route.name === 'home' && !ui.mobileSidebar ? 2.1 : 1.75} />
        
      </button>
      <button
        type="button"
        className={`mobile-nav-btn${route.name === 'search' ? ' is-active' : ''}`}
        aria-label="Search"
        onClick={() => {
          setUi({ mobileSidebar: false });
          runAction('search');
        }}
      >
        <Search size={22} strokeWidth={route.name === 'search' ? 2.1 : 1.75} />
        
      </button>
      <button
        type="button"
        className={`mobile-nav-btn${route.name === 'notifications' && !ui.mobileSidebar ? ' is-active' : ''}`}
        aria-label="Inbox"
        aria-current={route.name === 'notifications' ? 'page' : undefined}
        onClick={() => {
          setUi({ mobileSidebar: false });
          runAction('go.notifications');
        }}
      >
        <Inbox size={22} strokeWidth={route.name === 'notifications' && !ui.mobileSidebar ? 2.1 : 1.75} />
        {unread > 0 && (
          <span className="mobile-nav-badge" aria-label={`${unread} unread`}>
            {unread > 99 ? '99+' : unread}
          </span>
        )}
        
      </button>
      <button
        type="button"
        className="mobile-nav-btn"
        aria-label="New page"
        onClick={() => {
          setUi({ mobileSidebar: false });
          runAction('page.new');
        }}
      >
        <SquarePen size={22} strokeWidth={1.75} />
        
      </button>
    </nav>
  );
}
