import { ArrowUp, BookOpen, CalendarDays, ChevronDown, ChevronRight, FileText, FileUp, Flame, FolderOpen, GitBranch, GraduationCap, Hash, LayoutTemplate, PenLine, Plus, Shuffle, SlidersHorizontal, Sparkles, Star, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { collectTasks } from '../../core/tasks';
import { activityWeeks, dayLabel, onThisDay, rediscover, streak, totalWords } from '../../core/insights';
import { docToPlainText } from '../../core/doc';
import { displayTitle } from '../../core/model';
import type { PageMeta, WorkspaceState } from '../../core/model';
import { childrenOf, livePages } from '../../core/tree';
import { openAssistant } from '../assistant/open';
import { importMarkdown } from '../importFiles';
import { createPage, openToday } from '../operations';
import { useViewportTier } from '../platform/breakpoints';
import { getPreferences, setPreferences, usePreferences } from '../platform/preferences';
import type { HomeSection } from '../platform/preferences';
import { navigate, openPage } from '../router';
import { getSession, useWorkspace } from '../workspace';
import { useCover } from './Cover';
import { dateLocale, tp, useTranslation } from '../i18n';
import type { TranslationKey } from '../i18n';
import { PageIcon } from './Sidebar';
import { Menu } from './Menu';
import { MobileTopPills } from './MobileTopPills';
import { UserAvatar } from './UserAvatar';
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

function RecentCard({ page }: { page: PageMeta }) {
  const { className, image } = useCover(page.cover);
  return (
    <button type="button" className="recent-tile has-cover" onClick={() => openPage(page.id)}>
      <span
        className={`recent-tile-cover${page.cover ? ` ${className}` : ' recent-tile-band'}`}
        style={image ? { backgroundImage: `url("${image}")` } : undefined}
      />
      <span className="recent-tile-icon">
        <PageIcon page={page} />
      </span>
      <span className="recent-tile-title">{displayTitle(page)}</span>
    </button>
  );
}


const HOME_SECTION_LABELS: Array<{ id: HomeSection; label: string }> = [
  { id: 'recent', label: 'Recently visited' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'journal', label: 'Journal shortcut' },
  { id: 'tasks', label: 'Open tasks' },
  { id: 'templates', label: 'Templates shortcut' },
  { id: 'stats', label: 'Workspace summary' },
  { id: 'heatmap', label: 'Writing heatmap' },
  { id: 'memories', label: 'On this day & Rediscover' },
];

function toggleHomeSection(id: HomeSection) {
  const hidden = getPreferences().hiddenHomeSections;
  setPreferences({
    hiddenHomeSections: hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id],
  });
}

function useHomeShown(id: HomeSection) {
  return !usePreferences().hiddenHomeSections.includes(id);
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
  const showRecent = !prefs.hiddenHomeSections.includes('recent');
  const showFavs = !prefs.hiddenHomeSections.includes('favorites');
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
  const mobileRecent = useMemo(
    () =>
      [...live]
        .filter((page) => page.kind !== 'journal' && page.kind !== 'templates')
        .sort((a, b) => Math.max(b.lastOpenedAt ?? 0, b.updatedAt) - Math.max(a.lastOpenedAt ?? 0, a.updatedAt))
        .slice(0, 6),
    [live],
  );
  const rootPages = useMemo(
    () =>
      childrenOf(state.pages, null).filter(
        (page) => page.kind !== 'journal' && page.kind !== 'templates',
      ),
    [state.pages],
  );

  return (
    <div className="view mhome">
      <MobileTopPills active="home" />

      <div className="page-scroll mhome-scroll">
        {showRecent && mobileRecent.length > 0 && (
          <section className="mhome-section mhome-recent-section">
            <div className="mhome-section-head">
              <span className="mhome-section-label">Recently visited</span>
            </div>
            <div className="recent-strip">
              {mobileRecent.map((page) => (
                <RecentCard key={page.id} page={page} />
              ))}
            </div>
          </section>
        )}
        {showFavs && favorites.length > 0 && (
          <section className="mhome-section">
            <div className="mhome-section-head">
              <button
                type="button"
                className="mhome-section-toggle"
                onClick={() => setFavOpen((v) => !v)}
              >
                <span>Favourites</span>
                <ChevronRight size={15} className={`mhome-sec-chev${favOpen ? ' is-open' : ''}`} />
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
              <ChevronRight size={15} className={`mhome-sec-chev${pagesOpen ? ' is-open' : ''}`} />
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
              <ChevronRight size={15} className={`mhome-sec-chev${moreOpen ? ' is-open' : ''}`} />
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
  const [askText, setAskText] = useState('');
  const [customizeAnchor, setCustomizeAnchor] = useState<HTMLElement | null>(null);
  const showRecent = useHomeShown('recent');
  const showFavorites = useHomeShown('favorites');
  const showJournal = useHomeShown('journal');
  const showTasks = useHomeShown('tasks');
  const showTemplates = useHomeShown('templates');
  const showStats = useHomeShown('stats');
  const showHeatmap = useHomeShown('heatmap');
  const showMemories = useHomeShown('memories');
  const favorites = useMemo(
    () =>
      live
        .filter((page) => page.favorite && page.kind !== 'journal' && page.kind !== 'templates')
        .sort((a, b) => displayTitle(a).localeCompare(displayTitle(b))),
    [live],
  );

  const submitAsk = () => {
    const q = askText.trim();
    setAskText('');
    openAssistant(q || undefined);
  };

  return (
    <div className="view home-desktop">
      <TopBar>
        <span className="topbar-title">{t('home.title')}</span>
        <button
          type="button"
          className="icon-button small"
          aria-label="Customize Home"
          title="Customize Home sections"
          aria-haspopup="menu"
          aria-expanded={customizeAnchor !== null}
          onClick={(event) => setCustomizeAnchor(event.currentTarget)}
        >
          <SlidersHorizontal size={15} strokeWidth={1.75} />
        </button>
      </TopBar>
      {customizeAnchor && (
        <Menu
          anchor={customizeAnchor}
          label="Customize Home sections"
          onClose={() => setCustomizeAnchor(null)}
          entries={[
            { heading: 'Show on Home' },
            ...HOME_SECTION_LABELS.map((item) => ({
              label: item.label,
              checked: !prefs.hiddenHomeSections.includes(item.id),
              onSelect: () => toggleHomeSection(item.id),
            })),
          ]}
        />
      )}
      <div className="page-scroll">
        <div className="home home-unified">
          <header className="home-hero">
            {prefs.avatar ? (
              <UserAvatar avatar={prefs.avatar} name={prefs.name || prefs.workspaceName || 'Meteon'} size={40} />
            ) : (
              <span className="home-hero-badge" aria-hidden="true">
                <Sparkles size={18} strokeWidth={1.75} />
              </span>
            )}
            <h1 className="home-greeting">
              {greeting(now, t)}
              {prefs.name ? `, ${prefs.name}` : ''}
            </h1>
          </header>

          <form
            className="home-composer"
            onSubmit={(event) => {
              event.preventDefault();
              submitAsk();
            }}
          >
            <input
              type="text"
              value={askText}
              onChange={(event) => setAskText(event.target.value)}
              placeholder="Ask or find anything from your workspace..."
              aria-label="Ask Assistant"
            />
            <div className="home-composer-bar">
              <div className="home-composer-chips">
                <span className="home-composer-mode">
                  <Sparkles size={13} strokeWidth={1.75} /> Ask
                </span>
                {!prefs.hiddenModules.includes('daily') && (
                  <button type="button" className="home-composer-chip" onClick={() => openToday()}>
                    <CalendarDays size={13} strokeWidth={1.75} /> {t('home.todayNote')}
                  </button>
                )}
                {showTemplates && (
                  <button type="button" className="home-composer-chip" onClick={() => navigate({ name: 'templates' })}>
                    <LayoutTemplate size={13} strokeWidth={1.75} /> Templates
                  </button>
                )}
                {showJournal && (
                  <button type="button" className="home-composer-chip" onClick={() => navigate({ name: 'journal' })}>
                    <BookOpen size={13} strokeWidth={1.75} /> Journal
                  </button>
                )}
                <button type="button" className="home-composer-chip" onClick={() => createPage()}>
                  <Plus size={13} strokeWidth={1.75} /> New page
                </button>
              </div>
              <button
                type="submit"
                className="home-ask-send"
                aria-label="Ask Assistant"
                title="Open Assistant"
              >
                <ArrowUp size={15} strokeWidth={2} />
              </button>
            </div>
          </form>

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
          ) : showRecent ? (
            <section className="home-section" aria-labelledby="recent-heading">
              <h2 id="recent-heading" className="section-label">
                Recently visited
              </h2>
              <div className="recent-strip">
                {recent.map((page) => (
                  <RecentCard key={page.id} page={page} />
                ))}
              </div>
            </section>
          ) : null}

          {showFavorites && favorites.length > 0 && (
            <section className="home-section" aria-labelledby="favorites-heading">
              <h2 id="favorites-heading" className="section-label">
                <Star size={12} strokeWidth={1.75} /> Favorites
              </h2>
              <div className="recent-strip">
                {favorites.slice(0, 6).map((page) => (
                  <RecentCard key={page.id} page={page} />
                ))}
              </div>
            </section>
          )}

          {showTasks && openTasks.length > 0 && (
            <section className="home-section home-tasks-panel" aria-labelledby="tasks-heading">
              <div className="home-tasks-head">
                <h2 id="tasks-heading" className="section-label">
                  {t('home.openTasks')} <span className="section-count">{openTasks.length}</span>
                </h2>
                <button type="button" className="home-tasks-all" onClick={() => navigate({ name: 'tasks' })}>
                  View all
                </button>
              </div>
              <div className="home-tasks-card">
                <TaskList tasks={openTasks.slice(0, 6)} state={state} />
              </div>
            </section>
          )}

          {showStats && (
          <div className="home-inline-stats quiet" aria-label="Workspace summary">
            <span className="home-inline-pill">
              <Flame size={13} strokeWidth={1.75} />
              <strong>{days}</strong> {t('home.writingStreak')}
            </span>
            <span className="home-inline-pill">
              <FileText size={13} strokeWidth={1.75} />
              <strong>{live.length.toLocaleString()}</strong> {live.length === 1 ? t('home.pageSingle') : t('home.pagePlural')}
            </span>
            <span className="home-inline-pill">
              <PenLine size={13} strokeWidth={1.75} />
              <strong>{words.toLocaleString()}</strong> {words === 1 ? t('home.wordSingle') : t('home.wordPlural')}
            </span>
          </div>
          )}

          {showHeatmap && (
          <section className="home-section" aria-labelledby="activity-heading">
            <h2 id="activity-heading" className="section-label">
              {t('home.yourWriting')}
            </h2>
            <Heatmap activity={activity} locale={locale} />
          </section>
          )}

          {showMemories && (memories.length > 0 || again) && (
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
