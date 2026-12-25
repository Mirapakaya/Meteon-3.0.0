import { BookOpen, CalendarDays, ChevronDown, ChevronRight, CircleCheckBig, FileText, FileUp, Flame, FolderOpen, GitBranch, GraduationCap, Hash, Home as HomeIcon, Inbox, LayoutTemplate, PenLine, Plus, Settings, Shuffle, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { collectTasks } from '../../core/tasks';
import { activityWeeks, dayLabel, onThisDay, rediscover, streak, totalWords } from '../../core/insights';
import { docToPlainText } from '../../core/doc';
import { displayTitle } from '../../core/model';
import type { PageMeta, WorkspaceState } from '../../core/model';
import { ancestorsOf, childrenOf, livePages } from '../../core/tree';
import { importMarkdown } from '../importFiles';
import { createPage, openToday } from '../operations';
import { useUnreadCount } from '../notifications';
import { useViewportTier } from '../platform/breakpoints';
import { openDialog } from '../ui';
import { getPreferences, usePreferences } from '../platform/preferences';
import { navigate, openPage } from '../router';
import { getSession, useWorkspace } from '../workspace';
import { useCover } from './Cover';
import { dateLocale, tp, useTranslation } from '../i18n';
import type { TranslationKey } from '../i18n';
import { relativeTime } from './primitives';
import { PageIcon } from './Sidebar';
import { TopBar } from './TopBar';
import { TaskList } from './Views';

// figures for the home page, worked out once for each version of the workspace
const factsCache = new WeakMap<WorkspaceState, ReturnType<typeof computeFacts>>();
function computeFacts(state: WorkspaceState) {
  const today = new Date();
  return {
    openTasks: collectTasks(state).filter((task) => !task.checked),
    words: totalWords(state),
    memories: onThisDay(state, today),
    again: rediscover(state, today),
  };
}
function factsOf(state: WorkspaceState) {
  let facts = factsCache.get(state);
  if (!facts) {
    facts = computeFacts(state);
    factsCache.set(state, facts);
  }
  return facts;
}

function greeting(date: Date, t: (key: TranslationKey) => string): string {
  const hour = date.getHours();
  if (hour < 5) return t('home.greetings.night');
  if (hour < 12) return t('home.greetings.morning');
  if (hour < 18) return t('home.greetings.afternoon');
  return t('home.greetings.evening');
}

function PageCard({ page }: { page: PageMeta }) {
  const state = useWorkspace();
  const { className, image } = useCover(page.cover);
  const path = ancestorsOf(state.pages, page.id).reverse().map(displayTitle).join(' / ');
  return (
    <button type="button" className="home-card" onClick={() => openPage(page.id)}>
      <span
        className={`home-card-cover ${page.cover ? className : 'is-plain'}`}
        style={image ? { backgroundImage: `url("${image}")` } : undefined}
      >
        <span className="home-card-icon">
          <PageIcon page={page} />
        </span>
      </span>
      <span className="home-card-body">
        <span className="home-card-title">{displayTitle(page)}</span>
        <span className="home-card-meta">
          {path ? `${path} · ` : ''}
          {relativeTime(Math.max(page.updatedAt, page.lastOpenedAt ?? 0))}
        </span>
      </span>
    </button>
  );
}

const WEEKS = 53;

// a year of writing, one square a day, filling the width like github's chart
function Heatmap({ activity, locale }: { activity: Record<string, number>; locale: string }) {
  const { t } = useTranslation();
  const weeks = activityWeeks(activity, new Date(), WEEKS, getPreferences().weekStart);
  const days = weeks.flat().filter((day) => !day.future);
  const max = Math.max(1, ...days.map((day) => day.count));
  const level = (count: number) => (count === 0 ? 0 : Math.min(4, Math.ceil((count / max) * 4)));
  const active = days.filter((day) => day.count > 0).length;
  // a month name over the first week that starts in that month
  const months = weeks.map((week, index) => {
    const first = week[0]!.key;
    const previous = index > 0 ? weeks[index - 1]![0]!.key : null;
    return !previous || previous.slice(5, 7) !== first.slice(5, 7)
      ? new Date(`${first}T00:00`).toLocaleDateString(dateLocale(), { month: 'short' })
      : '';
  });
  return (
    <div className="heatmap-card">
      <div className="heatmap-months" aria-hidden="true">
        {months.map((month, index) => (
          <span key={index}>{index > 0 && index < WEEKS - 2 ? month : ''}</span>
        ))}
      </div>
      <div className="heatmap" role="img" aria-label={t('home.writingAria', { active })}>
        {weeks.map((week, index) => (
          <div key={index} className="heatmap-week">
            {week.map((day) => (
              <span
                key={day.key}
                className={`heatmap-day level-${day.future ? 'future' : level(day.count)}`}
                title={day.future ? '' : `${dayLabel(day.key)}: ${tp('home.saveCount', day.count)}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="heatmap-foot">
        <span>
          {t('home.wroteOnDays', {
            count: active.toLocaleString(locale),
            days: active === 1 ? t('home.wroteDaySingle') : t('home.wroteDayPlural'),
          })}
        </span>
        <span className="heatmap-legend" aria-hidden="true">
          {t('home.heatmapLess')}
          {[0, 1, 2, 3, 4].map((value) => (
            <span key={value} className={`heatmap-day level-${value}`} />
          ))}
          {t('home.heatmapMore')}
        </span>
      </div>
    </div>
  );
}


function MobilePageRow({
  page,
  state,
  depth = 0,
}: {
  page: PageMeta;
  state: WorkspaceState;
  depth?: number;
}) {
  const kids = childrenOf(state.pages, page.id).filter(
    (item) => item.kind !== 'journal' && item.kind !== 'templates',
  );
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="mhome-row" style={{ paddingInlineStart: 16 + depth * 18 }}>
        {kids.length > 0 ? (
          <button
            type="button"
            className="mhome-chevron"
            aria-label={open ? 'Collapse' : 'Expand'}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <ChevronDown size={16} strokeWidth={1.75} /> : <ChevronRight size={16} strokeWidth={1.75} />}
          </button>
        ) : (
          <span className="mhome-chevron-gap" aria-hidden="true" />
        )}
        <button type="button" className="mhome-row-main" onClick={() => openPage(page.id)}>
          <span className="mhome-row-icon">
            <PageIcon page={page} open={open} />
          </span>
          <span className="mhome-row-title">{displayTitle(page)}</span>
        </button>
      </div>
      {open &&
        kids.map((child) => (
          <MobilePageRow key={child.id} page={child} state={state} depth={depth + 1} />
        ))}
    </>
  );
}

function MobileHome() {
  const { t } = useTranslation();
  const state = useWorkspace();
  const prefs = usePreferences();
  const unread = useUnreadCount();
  const [favOpen, setFavOpen] = useState(true);
  const [pagesOpen, setPagesOpen] = useState(true);
  const [moreOpen, setMoreOpen] = useState(false);

  const live = useMemo(() => livePages(state.pages), [state.pages]);
  const favorites = useMemo(
    () =>
      live
        .filter((page) => page.favorite && page.kind !== 'journal' && page.kind !== 'templates')
        .sort((a, b) => displayTitle(a).localeCompare(displayTitle(b))),
    [live],
  );
  const rootPages = useMemo(
    () =>
      childrenOf(state.pages, null).filter(
        (page) => page.kind !== 'journal' && page.kind !== 'templates',
      ),
    [state.pages],
  );
  const openTaskCount = factsOf(state).openTasks.length;
  const initial = (prefs.name?.trim()?.[0] || 'M').toUpperCase();

  return (
    <div className="view mhome">
      <header className="mhome-topbar" aria-label="Workspace navigation">
        <button
          type="button"
          className="mhome-avatar"
          aria-label="Workspace settings"
          onClick={() => openDialog({ kind: 'settings' })}
        >
          {initial}
        </button>
        <div className="mhome-pills">
          <button type="button" className="mhome-pill is-active" aria-current="page">
            <HomeIcon size={16} strokeWidth={2} />
            <span>{t('home.title')}</span>
          </button>
          <button
            type="button"
            className="mhome-pill-icon"
            aria-label="Tasks"
            onClick={() => navigate({ name: 'tasks' })}
          >
            <CircleCheckBig size={18} strokeWidth={1.75} />
            {openTaskCount > 0 && <span className="mhome-dot" aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="mhome-pill-icon"
            aria-label="Journal"
            onClick={() => navigate({ name: 'journal' })}
          >
            <BookOpen size={18} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="mhome-pill-icon"
            aria-label="Inbox"
            onClick={() => navigate({ name: 'notifications' })}
          >
            <Inbox size={18} strokeWidth={1.75} />
            {unread > 0 && <span className="mhome-dot" aria-hidden="true" />}
          </button>
        </div>
        <button
          type="button"
          className="mhome-pill-icon"
          aria-label="Settings"
          onClick={() => openDialog({ kind: 'settings' })}
        >
          <Settings size={18} strokeWidth={1.75} />
        </button>
      </header>

      <div className="page-scroll mhome-scroll">
        {favorites.length > 0 && (
          <section className="mhome-section">
            <div className="mhome-section-head">
              <button
                type="button"
                className="mhome-section-toggle"
                onClick={() => setFavOpen((v) => !v)}
              >
                <span>Favourites</span>
                {favOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              </button>
            </div>
            {favOpen && (
              <div className="mhome-list">
                {favorites.map((page) => (
                  <button
                    key={page.id}
                    type="button"
                    className="mhome-row-flat"
                    onClick={() => openPage(page.id)}
                  >
                    <span className="mhome-row-icon">
                      <PageIcon page={page} />
                    </span>
                    <span className="mhome-row-title">{displayTitle(page)}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="mhome-section">
          <div className="mhome-section-head">
            <button
              type="button"
              className="mhome-section-toggle"
              onClick={() => setPagesOpen((v) => !v)}
            >
              <span>Pages</span>
              {pagesOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            </button>
            <button
              type="button"
              className="mhome-section-add"
              aria-label="New page"
              onClick={() => createPage()}
            >
              <Plus size={18} strokeWidth={1.75} />
            </button>
          </div>
          {pagesOpen && (
            <div className="mhome-list">
              {rootPages.length === 0 ? (
                <div className="mhome-empty">
                  <p>{t('home.emptyVaultBody')}</p>
                  <button type="button" className="button primary" onClick={() => createPage()}>
                    <Plus size={15} /> {t('home.createPageButton')}
                  </button>
                </div>
              ) : (
                rootPages.map((page) => <MobilePageRow key={page.id} page={page} state={state} />)
              )}
            </div>
          )}
        </section>

        <section className="mhome-section">
          <div className="mhome-section-head">
            <button
              type="button"
              className="mhome-section-toggle"
              onClick={() => setMoreOpen((v) => !v)}
            >
              <span>Workspace</span>
              {moreOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            </button>
          </div>
          {moreOpen && (
            <div className="mhome-list">
              <button type="button" className="mhome-row-flat" onClick={() => navigate({ name: 'templates' })}>
                <span className="mhome-row-icon"><LayoutTemplate size={16} strokeWidth={1.75} /></span>
                <span className="mhome-row-title">Templates</span>
              </button>
              <button type="button" className="mhome-row-flat" onClick={() => navigate({ name: 'tags' })}>
                <span className="mhome-row-icon"><Hash size={16} strokeWidth={1.75} /></span>
                <span className="mhome-row-title">Tags</span>
              </button>
              <button type="button" className="mhome-row-flat" onClick={() => navigate({ name: 'graph', focus: null })}>
                <span className="mhome-row-icon"><GitBranch size={16} strokeWidth={1.75} /></span>
                <span className="mhome-row-title">Graph</span>
              </button>
              <button type="button" className="mhome-row-flat" onClick={() => navigate({ name: 'files' })}>
                <span className="mhome-row-icon"><FolderOpen size={16} strokeWidth={1.75} /></span>
                <span className="mhome-row-title">Files</span>
              </button>
              <button type="button" className="mhome-row-flat" onClick={() => navigate({ name: 'review' })}>
                <span className="mhome-row-icon"><GraduationCap size={16} strokeWidth={1.75} /></span>
                <span className="mhome-row-title">Review</span>
              </button>
              <button type="button" className="mhome-row-flat" onClick={() => navigate({ name: 'trash' })}>
                <span className="mhome-row-icon"><Trash2 size={16} strokeWidth={1.75} /></span>
                <span className="mhome-row-title">Trash</span>
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function HomeView() {
  const isPhone = useViewportTier() === 'phone';
  if (isPhone) return <MobileHome />;
  return <DesktopHome />;
}

function DesktopHome() {
  const { t, locale } = useTranslation();
  const state = useWorkspace();
  const now = new Date();
  const live = useMemo(() => livePages(state.pages), [state.pages]);
  const recent = useMemo(
    () =>
      [...live]
        .filter((page) => page.kind !== 'journal' && page.kind !== 'templates')
        .sort(
          (a, b) => Math.max(b.lastOpenedAt ?? 0, b.updatedAt) - Math.max(a.lastOpenedAt ?? 0, a.updatedAt),
        )
        .slice(0, 6),
    [live],
  );
  const { openTasks, words, memories, again } = factsOf(state);
  // read on every render, the workspace changing rerenders this view so the chart follows writing as it happens
  const activity = getSession().activity();
  const days = streak(activity, now);
  const prefs = usePreferences();

  return (
    <div className="view">
      <TopBar>
        <span className="topbar-title">{t('home.title')}</span>
      </TopBar>
      <div className="page-scroll">
        <div className="home">
          <header className="home-header">
            <div className="home-hello">
              <p className="home-date">
                {now.toLocaleDateString(locale, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
              <h1 className="home-greeting">
                {greeting(now, t)}
                {prefs.name ? `, ${prefs.name}` : ''}.
              </h1>
            </div>
            {!prefs.hiddenModules.includes('daily') && (
              <button type="button" className="button primary home-today" onClick={() => openToday()}>
                <CalendarDays size={15} /> {t('home.todayNote')}
              </button>
            )}
          </header>

          <div className="home-stats">
            <div className="home-stat">
              <Flame size={18} />
              <strong>{days}</strong>
              <span>{t('home.writingStreak')}</span>
            </div>
            <div className="home-stat">
              <FileText size={18} />
              <strong>{live.length.toLocaleString()}</strong>
              <span>{live.length === 1 ? t('home.pageSingle') : t('home.pagePlural')}</span>
            </div>
            <div className="home-stat">
              <PenLine size={18} />
              <strong>{words.toLocaleString()}</strong>
              <span>{words === 1 ? t('home.wordSingle') : t('home.wordPlural')}</span>
            </div>
            <button
              type="button"
              className="home-stat"
              onClick={() => navigate({ name: 'tasks' })}
            >
              <CircleCheckBig size={18} />
              <strong>{openTasks.length}</strong>
              <span>{openTasks.length === 1 ? t('home.openTaskSingle') : t('home.openTaskPlural')}</span>
            </button>
          </div>

          {/* what was written lately beside the tasks still open, when there is room for both */}
          <div className={`home-columns${openTasks.length > 0 && live.length > 0 ? ' has-tasks' : ''}`}>
            {live.length === 0 ? (
              <section className="home-empty">
                <h2>{t('home.emptyVaultTitle')}</h2>
                <p>{t('home.emptyVaultBody')}</p>
                <div className="button-row">
                  <button type="button" className="button primary" onClick={() => createPage()}>
                    <Plus size={15} /> {t('home.createPageButton')}
                  </button>
                  <button type="button" className="button" onClick={() => void importMarkdown()}>
                    <FileUp size={15} /> {t('home.importButton')}
                  </button>
                </div>
              </section>
            ) : (
              <section className="home-section" aria-labelledby="recent-heading">
                <h2 id="recent-heading" className="section-label">
                  {t('home.jumpBackIn')}
                </h2>
                <div className="home-cards">
                  {recent.map((page) => (
                    <PageCard key={page.id} page={page} />
                  ))}
                </div>
              </section>
            )}

            {openTasks.length > 0 && (
              <section className="home-section home-tasks" aria-labelledby="tasks-heading">
                <h2 id="tasks-heading" className="section-label">
                  {t('home.openTasks')} <span className="section-count">{openTasks.length}</span>
                </h2>
                <TaskList tasks={openTasks.slice(0, 6)} state={state} />
              </section>
            )}
          </div>

          <section className="home-section" aria-labelledby="activity-heading">
            <h2 id="activity-heading" className="section-label">
              {t('home.yourWriting')}
            </h2>
            <Heatmap activity={activity} locale={locale} />
          </section>

          {(memories.length > 0 || again) && (
            <div className="home-pair">
              {memories.length > 0 && (
                <section className="home-section home-memory" aria-labelledby="memory-heading">
                  <h2 id="memory-heading" className="section-label">
                    {t('home.onThisDay')}
                  </h2>
                  <ul className="link-list">
                    {memories.map((page) => (
                      <li key={page.id}>
                        <button type="button" className="link-row" onClick={() => openPage(page.id)}>
                          <span className="link-row-title">{displayTitle(page)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {again && (
                <section className="home-section home-memory" aria-labelledby="again-heading">
                  <h2 id="again-heading" className="section-label">
                    <Shuffle size={12} /> {t('home.rediscover')}
                  </h2>
                  <button type="button" className="rediscover" onClick={() => openPage(again.id)}>
                    <strong>{displayTitle(again)}</strong>
                    <span>{docToPlainText(state.docs[again.id] ?? { type: 'doc' }).slice(0, 180)}…</span>
                  </button>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
