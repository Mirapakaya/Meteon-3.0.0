import { CaseSensitive, Clock, Hash, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { openAssistant } from '../assistant/open';
import { displayTitle } from '../../core/model';
import { searchWorkspace } from '../../core/search';
import { collectTags } from '../../core/tags';
import type { SearchResult } from '../../core/search';
import { useViewportTier } from '../platform/breakpoints';
import { navigate, openPage } from '../router';
import { usePane } from '../tabs';
import { useWorkspace } from '../workspace';
import { PageIcon } from './Sidebar';
import { relativeTime } from './primitives';
import { useTranslation } from '../i18n';
import { TopBar } from './TopBar';
import { tr } from '../i18n/rich';

type Order = 'best' | 'recent' | 'title';

const MAX_RESULTS = 200;
const SNIPPETS_PER_PAGE = 3;
const RECENT_SEARCHES_KEY = "meteon.recentSearches";

function loadRecentSearches(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, 8) : [];
  } catch {
    return [];
  }
}

function saveRecentSearch(q: string): string[] {
  const clean = q.trim();
  if (clean.length < 2) return loadRecentSearches();
  const next = [clean, ...loadRecentSearches().filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignore quota/unavailable storage
  }
  return next;
}

function sorted(results: SearchResult[], order: Order): SearchResult[] {
  if (order === 'recent') return [...results].sort((a, b) => b.page.updatedAt - a.page.updatedAt);
  if (order === 'title')
    return [...results].sort((a, b) => displayTitle(a.page).localeCompare(displayTitle(b.page)));
  return results;
}

// every page that matches, with each place it matched, the query lives in the address so tabs keep it
export function SearchView({ query }: { query: string }) {
  const { t } = useTranslation();
  const state = useWorkspace();
  const isCompact = useViewportTier() !== 'desktop';
  const orders: Array<[Order, string]> = [
    ['best', t('searchView.orders.best')],
    ['recent', t('searchView.orders.recent')],
    ['title', t('searchView.orders.title')],
  ];
  const pane = usePane();
  const [text, setText] = useState(query);
  const [order, setOrder] = useState<Order>('best');
  const [matchCase, setMatchCase] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [recents, setRecents] = useState<string[]>(() => loadRecentSearches());
  const topTags = useMemo(() => collectTags(state).slice(0, 8), [state]);

  const runSearch = (nextQuery: string) => {
    setText(nextQuery);
    if (nextQuery.trim().length >= 2) setRecents(saveRecentSearch(nextQuery));
    navigate({ name: 'search', query: nextQuery }, { replace: true, pane });
  };
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // typing updates the address after a pause, without a history entry for every letter
  useEffect(() => {
    if (text === query) return;
    const timer = setTimeout(() => navigate({ name: 'search', query: text }, { replace: true, pane }), 250);
    return () => clearTimeout(timer);
  }, [text, query, pane]);

  const results = useMemo(
    () => sorted(searchWorkspace(state, query, MAX_RESULTS, SNIPPETS_PER_PAGE, { matchCase }), order),
    [state, query, order, matchCase],
  );

  const trimmed = text.trim();

  return (
    <div className={`view${isCompact ? ' is-compact-search' : ''}`}>
      <TopBar>
        <span className="topbar-title">{t('common.search')}</span>
      </TopBar>
      <div className="page-scroll">
        <div className="collection search-view">
          {!isCompact && (
            <header className="collection-header">
              <label className="search-field">
                <Search size={18} strokeWidth={1.75} />
                <input
                  ref={inputRef}
                  type="search"
                  placeholder={t('searchView.placeholder')}
                  aria-label={t('searchView.ariaLabel')}
                  value={text}
                  spellCheck={false}
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') runSearch(text);
                  }}
                />
                <button
                  type="button"
                  className={`icon-button small${matchCase ? ' is-active' : ''}`}
                  aria-label={t('editor.matchCase')}
                  title={t('editor.matchCase')}
                  aria-pressed={matchCase}
                  onClick={() => setMatchCase((value) => !value)}
                >
                  <CaseSensitive size={16} strokeWidth={1.75} />
                </button>
              </label>
              <p className="muted small search-tips">
                {tr('searchView.tips', {
                  phrase: <code>{t('searchView.tipPhrase')}</code>,
                  exclude: <code>{t('searchView.tipExclude')}</code>,
                  tag: <code>{t('searchView.tipTag')}</code>,
                })}
              </p>
              {query.trim() && (
                <div className="search-meta">
                  <span className="muted">
                    {results.length === 1
                      ? t('searchView.pageCountSingular', { count: 1 })
                      : t('searchView.pageCountPlural', {
                          count: results.length === MAX_RESULTS ? `${MAX_RESULTS}+` : results.length,
                        })}
                  </span>
                  <div className="segmented" role="radiogroup" aria-label={t('searchView.orderAria')}>
                    {orders.map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={order === value}
                        className={order === value ? 'is-active' : ''}
                        onClick={() => setOrder(value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </header>
          )}

          <button
            type="button"
            className="search-ask-row"
            onClick={() => openAssistant(trimmed || undefined)}
          >
            <span className="search-ask-badge" aria-hidden="true">
              <Sparkles size={16} strokeWidth={1.85} />
            </span>
            <span className="search-ask-text">
              {trimmed ? `Ask Assistant “${trimmed}”` : 'Ask Assistant anything in your workspace'}
            </span>
          </button>

          {!trimmed && (recents.length > 0 || topTags.length > 0) && (
            <div className="search-discovery">
              {recents.length > 0 && (
                <section className="search-discovery-block" aria-label="Recent searches">
                  <div className="search-recent-head">
                    <span className="section-label">
                      <Clock size={12} strokeWidth={1.75} /> Recent searches
                    </span>
                    <button
                      type="button"
                      className="link-button small"
                      onClick={() => {
                        setRecents([]);
                        try {
                          localStorage.removeItem(RECENT_SEARCHES_KEY);
                        } catch {
                          // ignore
                        }
                      }}
                    >
                      Clear
                    </button>
                  </div>
                  <div className="search-chip-row">
                    {recents.map((item) => (
                      <button
                        key={item}
                        type="button"
                        className="search-chip"
                        onClick={() => runSearch(item)}
                      >
                        <Clock size={12} strokeWidth={1.75} /> {item}
                      </button>
                    ))}
                  </div>
                </section>
              )}
              {topTags.length > 0 && (
                <section className="search-discovery-block" aria-label="Filter by tag">
                  <span className="section-label">
                    <Hash size={12} strokeWidth={1.75} /> Browse by tag
                  </span>
                  <div className="search-chip-row">
                    {topTags.map((entry) => (
                      <button
                        key={entry.tag}
                        type="button"
                        className="search-chip"
                        onClick={() => runSearch(`#${entry.tag}`)}
                      >
                        #{entry.tag}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {query.trim() && results.length === 0 && (
            <div className="empty-state compact">
              <Search size={24} strokeWidth={1.5} />
              <p>{t('searchView.noMatches', { query })}</p>
            </div>
          )}
          <ul className="search-results">
            {results.map((result) => (
              <li key={result.page.id}>
                <button
                  type="button"
                  className="search-result"
                  data-page-id={result.page.id}
                  title={t('searchView.resultTooltip')}
                  onClick={() => {
                    if (trimmed.length >= 2) setRecents(saveRecentSearch(trimmed));
                    openPage(result.page.id, result.titleMatch ? null : result.firstMatch);
                  }}
                >
                  <span className="search-result-head">
                    <span className="tree-icon">
                      <PageIcon page={result.page} />
                    </span>
                    <span className="search-result-title">{displayTitle(result.page)}</span>
                    {result.path.length > 0 && (
                      <span className="search-result-path">{result.path.join(' / ')}</span>
                    )}
                    <span className="search-result-time">{relativeTime(result.page.updatedAt)}</span>
                  </span>
                  {result.snippets.map((snippet, index) => (
                    <span key={index} className="search-snippet">
                      {snippet.before}
                      <mark>{snippet.match}</mark>
                      {snippet.after}
                    </span>
                  ))}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {isCompact && (
        <div className="search-bottom-dock">
          {filtersOpen && (
            <div className="search-filter-pop" role="dialog" aria-label="Search filters">
              <div className="segmented" role="radiogroup" aria-label={t('searchView.orderAria')}>
                {orders.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={order === value}
                    className={order === value ? 'is-active' : ''}
                    onClick={() => setOrder(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`search-filter-chip${matchCase ? ' is-active' : ''}`}
                aria-pressed={matchCase}
                onClick={() => setMatchCase((value) => !value)}
              >
                <CaseSensitive size={15} strokeWidth={1.75} />
                <span>{t('editor.matchCase')}</span>
              </button>
            </div>
          )}
          <div className="search-bottom-row">
            <label className="search-bottom-pill">
              <Search size={18} strokeWidth={1.75} />
              <input
                ref={inputRef}
                type="search"
                placeholder="Search or ask Assistant"
                aria-label={t('searchView.ariaLabel')}
                value={text}
                spellCheck={false}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') runSearch(text);
                }}
              />
              {text && (
                <button
                  type="button"
                  className="search-pill-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    setText('');
                    navigate({ name: 'search', query: '' }, { replace: true, pane });
                    inputRef.current?.focus();
                  }}
                >
                  <X size={14} strokeWidth={2} />
                </button>
              )}
              <button
                type="button"
                className={`search-pill-filter${filtersOpen || matchCase || order !== 'best' ? ' is-active' : ''}`}
                aria-label="Search filters"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen((v) => !v)}
              >
                <SlidersHorizontal size={16} strokeWidth={1.75} />
              </button>
            </label>
            <button
              type="button"
              className="mobile-dock-circle"
              aria-label="Close search"
              onClick={() => navigate({ name: 'home' }, { pane })}
            >
              <X size={20} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
