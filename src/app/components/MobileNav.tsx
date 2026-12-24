import { CheckSquare, Home, Layers, Search, SquarePen } from 'lucide-react';
import { runAction } from '../actions';
import { useRoute } from '../router';
import { setUi, useUi } from '../ui';

export function MobileNav() {
  const route = useRoute();
  const ui = useUi();

  return (
    <nav className="mobile-bottom-nav" aria-label="Primary navigation">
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
        <Home size={20} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        className="mobile-nav-btn"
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
        className={`mobile-nav-btn${route.name === 'tasks' && !ui.mobileSidebar ? ' is-active' : ''}`}
        aria-label="Tasks"
        aria-current={route.name === 'tasks' ? 'page' : undefined}
        onClick={() => {
          setUi({ mobileSidebar: false });
          runAction('go.tasks');
        }}
      >
        <CheckSquare size={20} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        className={`mobile-nav-btn${ui.mobileSidebar ? ' is-active' : ''}`}
        aria-label="Pages"
        aria-pressed={ui.mobileSidebar}
        onClick={() => setUi({ mobileSidebar: !ui.mobileSidebar })}
      >
        <Layers size={20} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        className="mobile-nav-btn is-compose"
        aria-label="New page"
        onClick={() => {
          setUi({ mobileSidebar: false });
          runAction('page.new');
        }}
      >
        <SquarePen size={19} strokeWidth={1.9} />
      </button>
    </nav>
  );
}
