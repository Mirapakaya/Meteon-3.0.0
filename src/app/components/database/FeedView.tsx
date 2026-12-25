import { displayTitle } from '../../../core/model';
import type { PageMeta } from '../../../core/model';

export function sortFeedRows(rows: PageMeta[]): PageMeta[] {
  return [...rows].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function FeedView({
  rows,
  onOpenRow,
}: {
  rows: PageMeta[];
  onOpenRow: (id: string) => void;
}) {
  const ordered = sortFeedRows(rows);
  if (ordered.length === 0) {
    return <p className="muted small">No entries yet.</p>;
  }
  return (
    <div className="db-feed-view">
      {ordered.map((row) => {
        const when = row.updatedAt ? new Date(row.updatedAt).toLocaleDateString() : '';
        return (
          <article key={row.id} className="db-feed-item">
            <div className="db-feed-head">
              <button type="button" className="db-feed-title" onClick={() => onOpenRow(row.id)}>
                {displayTitle(row)}
              </button>
              {when && <span className="muted small">{when}</span>}
            </div>
            {row.tags && row.tags.length > 0 && (
              <div className="db-map-list">
                {row.tags.slice(0, 5).map((tag) => (
                  <span key={tag} className="tag-chip">#{tag}</span>
                ))}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
