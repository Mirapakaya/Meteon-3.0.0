import {
  BookOpen,
  CircleCheckBig,
  FolderOpen,
  FolderPlus,
  Home as HomeIcon,
  Inbox,
  Settings,
  Vault,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { collectTasks } from '../../core/tasks';
import { useTranslation } from '../i18n';
import { useUnreadCount } from '../notifications';
import { canOpenFolders, desktop } from '../platform/desktop';
import { usePreferences } from '../platform/preferences';
import { useVaultLook, vaultIcon } from '../platform/vault';
import { navigate } from '../router';
import { openDialog } from '../ui';
import { chooseVaultFolder, switchVault } from '../vaults';
import { getSession, useWorkspace } from '../workspace';
import { Menu } from './Menu';
import { UserAvatar } from './UserAvatar';

export type MobileTab = 'home' | 'tasks' | 'journal' | 'inbox';

export function MobileTopPills({ active }: { active: MobileTab }) {
  const { t } = useTranslation();
  const state = useWorkspace();
  const prefs = usePreferences();
  const unread = useUnreadCount();
  const [vaultMenu, setVaultMenu] = useState<{
    anchor: HTMLElement;
    recent: Array<{ path: string; name: string; icon?: string | null; exists: boolean }>;
  } | null>(null);
  const location = getSession().location;
  const { name: shownVaultName } = useVaultLook(location);
  const openTaskCount = useMemo(
    () => collectTasks(state).filter((task) => !task.checked).length,
    [state],
  );
  const displayWorkspace = prefs.workspaceName || shownVaultName || 'Meteon';
  const avatarName = prefs.name || displayWorkspace;

  return (
    <header className="mhome-topbar" aria-label="Workspace navigation">
      <button
        type="button"
        className="mhome-avatar"
        aria-label={t('sidebar.switchVaultAria', { name: displayWorkspace })}
        aria-haspopup="menu"
        aria-expanded={vaultMenu !== null}
        onClick={(event) => {
          const anchor = event.currentTarget;
          if (desktop?.vault) {
            void desktop.vault.state().then((vaults) => setVaultMenu({ anchor, recent: vaults.recent }));
          } else {
            setVaultMenu({ anchor, recent: [] });
          }
        }}
      >
        <UserAvatar avatar={prefs.avatar} name={avatarName} size={34} />
      </button>

      <div className="mhome-pills">
        <button
          type="button"
          className={active === 'home' ? 'mhome-pill is-active' : 'mhome-pill-icon'}
          aria-label={t('home.title')}
          aria-current={active === 'home' ? 'page' : undefined}
          onClick={() => navigate({ name: 'home' })}
        >
          <HomeIcon size={active === 'home' ? 16 : 18} strokeWidth={active === 'home' ? 2 : 1.75} />
          {active === 'home' && <span>{t('home.title')}</span>}
        </button>

        <button
          type="button"
          className={active === 'tasks' ? 'mhome-pill is-active' : 'mhome-pill-icon'}
          aria-label={t('tasks.title')}
          aria-current={active === 'tasks' ? 'page' : undefined}
          onClick={() => navigate({ name: 'tasks' })}
        >
          <CircleCheckBig size={active === 'tasks' ? 16 : 18} strokeWidth={active === 'tasks' ? 2 : 1.75} />
          {active === 'tasks' && <span>{t('tasks.title')}</span>}
          {active !== 'tasks' && openTaskCount > 0 && <span className="mhome-dot" aria-hidden="true" />}
        </button>

        <button
          type="button"
          className={active === 'journal' ? 'mhome-pill is-active' : 'mhome-pill-icon'}
          aria-label="Journal"
          aria-current={active === 'journal' ? 'page' : undefined}
          onClick={() => navigate({ name: 'journal' })}
        >
          <BookOpen size={active === 'journal' ? 16 : 18} strokeWidth={active === 'journal' ? 2 : 1.75} />
          {active === 'journal' && <span>Journal</span>}
        </button>

        <button
          type="button"
          className={active === 'inbox' ? 'mhome-pill is-active' : 'mhome-pill-icon'}
          aria-label="Inbox"
          aria-current={active === 'inbox' ? 'page' : undefined}
          onClick={() => navigate({ name: 'notifications' })}
        >
          <Inbox size={active === 'inbox' ? 16 : 18} strokeWidth={active === 'inbox' ? 2 : 1.75} />
          {active === 'inbox' && <span>Inbox</span>}
          {active !== 'inbox' && unread > 0 && <span className="mhome-dot" aria-hidden="true" />}
        </button>
      </div>

      <button
        type="button"
        className="mhome-pill-icon"
        aria-label={t('settings.title')}
        onClick={() => openDialog({ kind: 'settings' })}
      >
        <Settings size={18} strokeWidth={1.75} />
      </button>

      {vaultMenu && (
        <Menu
          anchor={vaultMenu.anchor}
          label={t('sidebar.vaultsMenu')}
          onClose={() => setVaultMenu(null)}
          entries={[
            { heading: t('sidebar.vaultsHeading') },
            ...vaultMenu.recent
              .filter((item) => item.exists)
              .map((item) => ({
                label: item.name,
                icon: Vault,
                emoji: vaultIcon(item.icon),
                checked: item.path === location,
                onSelect: () => {
                  if (item.path !== location) void switchVault(item.path);
                },
              })),
            ...(vaultMenu.recent.length > 0 ? [{ separator: true as const }] : []),
            ...(!canOpenFolders
              ? []
              : [
                  {
                    label: t('sidebar.openAnotherFolder'),
                    icon: FolderOpen,
                    onSelect: () => void chooseVaultFolder(),
                  },
                ]),
            {
              label: t('sidebar.createNewVault'),
              icon: FolderPlus,
              onSelect: () => openDialog({ kind: 'newVault' }),
            },
          ]}
        />
      )}
    </header>
  );
}
