import { Pause, Play, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { SettingRow, SettingsGroup } from '../components/SettingsRows';
import {
  addMemory,
  clearMemories,
  deleteMemory,
  setMemoryPaused,
  updateMemory,
  useMemory,
} from './memory';

export function MemorySettings() {
  const memory = useMemory();
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');

  return (
    <SettingsGroup title="On-device memory">
      <SettingRow
        label="Remember preferences"
        help="Kept only on this device outside your vault. Never synced or written to notes."
      >
        <div className="assistant-note-actions">
          <button
            type="button"
            className="button small"
            onClick={() => setMemoryPaused(!memory.paused)}
          >
            {memory.paused ? <Play size={14} /> : <Pause size={14} />}
            {memory.paused ? 'Resume' : 'Pause'}
          </button>
          {memory.items.length > 0 && (
            <button type="button" className="button small" onClick={clearMemories}>
              <Trash2 size={14} /> Clear all
            </button>
          )}
        </div>
      </SettingRow>

      <SettingRow label="Add memory" stacked>
        <form
          className="settings-inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (addMemory(draft)) setDraft('');
          }}
        >
          <input
            className="text-input small"
            placeholder="e.g. Prefer concise bullet lists"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" className="button small primary" disabled={!draft.trim()}>
            Save
          </button>
        </form>
      </SettingRow>

      {memory.items.length > 0 && (
        <div className="memory-list">
          {memory.items.map((item) => (
            <div key={item.id} className="memory-item">
              {editingId === item.id ? (
                <form
                  className="settings-inline-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (updateMemory(item.id, editText)) setEditingId(null);
                  }}
                >
                  <input
                    className="text-input small"
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    autoFocus
                  />
                  <button type="submit" className="button small primary" disabled={!editText.trim()}>
                    Save
                  </button>
                  <button type="button" className="button small" onClick={() => setEditingId(null)}>
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="memory-item-row">
                  <span className="small">{item.text}</span>
                  <span className="assistant-note-actions">
                    <button
                      type="button"
                      className="button small"
                      onClick={() => {
                        setEditingId(item.id);
                        setEditText(item.text);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Delete memory"
                      onClick={() => deleteMemory(item.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </SettingsGroup>
  );
}
