import { Search, Star, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Sheet } from '../components/Sheet';
import type { AssistantModelMeta } from '../platform/desktop';
import { setPreferences, usePreferences } from '../platform/preferences';

export type ModelFilter =
  | 'all'
  | 'free'
  | 'paid'
  | 'tools'
  | 'vision'
  | 'reasoning'
  | 'long'
  | 'local'
  | 'favorites';

const FILTERS: Array<{ id: ModelFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'free', label: 'Free' },
  { id: 'paid', label: 'Paid' },
  { id: 'tools', label: 'Tools' },
  { id: 'vision', label: 'Vision' },
  { id: 'reasoning', label: 'Reasoning' },
  { id: 'long', label: 'Long context' },
  { id: 'local', label: 'Local' },
  { id: 'favorites', label: 'Favourites' },
];

export function filterModels(
  models: AssistantModelMeta[],
  query: string,
  filter: ModelFilter,
  favorites: string[],
): AssistantModelMeta[] {
  const q = query.trim().toLowerCase();
  const favSet = new Set(favorites);
  return models.filter((m) => {
    if (q && !m.id.toLowerCase().includes(q) && !(m.name ?? '').toLowerCase().includes(q)) return false;
    switch (filter) {
      case 'free':
        return m.free === true;
      case 'paid':
        return m.free === false;
      case 'tools':
        return m.tools === true;
      case 'vision':
        return m.vision === true;
      case 'reasoning':
        return m.reasoning === true;
      case 'long':
        return typeof m.contextLength === 'number' && m.contextLength >= 100_000;
      case 'local':
        return m.local === true;
      case 'favorites':
        return favSet.has(m.id);
      default:
        return true;
    }
  });
}

export function pickRecommendedModel(models: AssistantModelMeta[]): string | null {
  if (models.length === 0) return null;
  const freeAndTools = models.find((m) => m.free === true && m.tools === true);
  if (freeAndTools) return freeAndTools.id;
  const withTools = models.find((m) => m.tools === true);
  if (withTools) return withTools.id;
  const freeOnly = models.find((m) => m.free === true);
  if (freeOnly) return freeOnly.id;
  return models[0]!.id;
}

export function ModelPicker({
  models,
  current,
  freeTierOnly,
  onSelect,
  onClose,
}: {
  models: AssistantModelMeta[];
  current: string;
  freeTierOnly?: boolean;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const { favoriteModels } = usePreferences();
  const [query, setQuery] = useState('');
  const hasFree = models.some((m) => m.free === true);
  const [filter, setFilter] = useState<ModelFilter>(freeTierOnly && hasFree ? 'free' : 'all');

  const counts = useMemo(() => {
    const map: Record<ModelFilter, number> = {
      all: models.length,
      free: 0,
      paid: 0,
      tools: 0,
      vision: 0,
      reasoning: 0,
      long: 0,
      local: 0,
      favorites: 0,
    };
    const favSet = new Set(favoriteModels);
    for (const m of models) {
      if (m.free === true) map.free++;
      if (m.free === false) map.paid++;
      if (m.tools) map.tools++;
      if (m.vision) map.vision++;
      if (m.reasoning) map.reasoning++;
      if (typeof m.contextLength === 'number' && m.contextLength >= 100_000) map.long++;
      if (m.local) map.local++;
      if (favSet.has(m.id)) map.favorites++;
    }
    return map;
  }, [models, favoriteModels]);

  const activeFilters = useMemo(
    () => FILTERS.filter((f) => f.id === 'all' || f.id === 'favorites' || counts[f.id] > 0),
    [counts],
  );

  const visible = useMemo(
    () => filterModels(models, query, filter, favoriteModels),
    [models, query, filter, favoriteModels],
  );

  const toggleFav = (id: string) => {
    const next = favoriteModels.includes(id)
      ? favoriteModels.filter((item) => item !== id)
      : [...favoriteModels, id];
    setPreferences({ favoriteModels: next });
  };

  return (
    <Sheet open label="Choose model" onClose={onClose} className="model-picker-sheet">
        <div className="model-picker-head">
          <strong>Choose model</strong>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="model-picker-search">
          <Search size={14} />
          <input
            className="text-input small"
            placeholder="Search models…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        </div>
        <div className="model-picker-filters" role="tablist">
          {activeFilters.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={`model-filter-chip${filter === f.id ? ' is-active' : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label} ({counts[f.id]})
            </button>
          ))}
        </div>
        {freeTierOnly && (
          <div className="muted small" style={{ padding: '4px 12px 0' }}>
            Showing models available on your free-tier API key.
          </div>
        )}
        <div className="model-picker-list">
          {visible.length === 0 && <div className="muted small model-picker-empty">No matching models.</div>}
          {visible.map((m) => {
            const fav = favoriteModels.includes(m.id);
            return (
              <div
                key={m.id}
                className={`model-picker-row${m.id === current ? ' is-selected' : ''}`}
              >
                <button
                  type="button"
                  className="model-picker-choice"
                  onClick={() => {
                    onSelect(m.id);
                    onClose();
                  }}
                >
                  <span className="model-picker-id">{m.name && m.name !== m.id ? m.name : m.id}</span>
                  <span className="model-picker-badges">
                    {m.free === true && <span className="model-badge is-free">Free</span>}
                    {m.free === false && <span className="model-badge">Paid</span>}
                    {m.tools && <span className="model-badge">Tools</span>}
                    {m.vision && <span className="model-badge">Vision</span>}
                    {m.reasoning && <span className="model-badge">Reasoning</span>}
                    {m.local && <span className="model-badge">Local</span>}
                    {typeof m.contextLength === 'number' && (
                      <span className="model-badge">{Math.round(m.contextLength / 1000)}k</span>
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={fav ? 'Remove favourite' : 'Add favourite'}
                  onClick={() => toggleFav(m.id)}
                >
                  <Star size={14} fill={fav ? 'currentColor' : 'none'} />
                </button>
              </div>
            );
          })}
        </div>
    </Sheet>
  );
}
