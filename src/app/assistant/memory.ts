import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'meteon.assistant.memory';

export interface MemoryItem {
  id: string;
  text: string;
  createdAt: number;
  updatedAt: number;
}

export interface MemoryStore {
  paused: boolean;
  items: MemoryItem[];
}

const listeners = new Set<() => void>();
let cache: MemoryStore | null = null;

function emptyStore(): MemoryStore {
  return { paused: false, items: [] };
}

export function loadMemory(): MemoryStore {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<MemoryStore> | null;
    if (!raw || !Array.isArray(raw.items)) {
      cache = emptyStore();
      return cache;
    }
    cache = {
      paused: raw.paused === true,
      items: raw.items
        .filter((item): item is MemoryItem => typeof item?.id === 'string' && typeof item?.text === 'string')
        .map((item) => ({
          id: item.id,
          text: item.text,
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
        })),
    };
    return cache;
  } catch {
    cache = emptyStore();
    return cache;
  }
}

function save(next: MemoryStore): MemoryStore {
  cache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // storage quota errors shouldn't crash chat
  }
  for (const listener of listeners) listener();
  return next;
}

export function resetMemoryCache(): void {
  cache = null;
}

export function addMemory(text: string): MemoryItem | null {
  const clean = text.trim();
  if (!clean) return null;
  const store = loadMemory();
  const now = Date.now();
  const item: MemoryItem = {
    id: `mem-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    text: clean.slice(0, 500),
    createdAt: now,
    updatedAt: now,
  };
  save({ ...store, items: [item, ...store.items].slice(0, 100) });
  return item;
}

export function updateMemory(id: string, text: string): MemoryItem | null {
  const clean = text.trim();
  if (!clean) return null;
  const store = loadMemory();
  let updated: MemoryItem | null = null;
  const items = store.items.map((item) => {
    if (item.id !== id) return item;
    updated = { ...item, text: clean.slice(0, 500), updatedAt: Date.now() };
    return updated;
  });
  if (updated) save({ ...store, items });
  return updated;
}

export function deleteMemory(id: string): boolean {
  const store = loadMemory();
  const items = store.items.filter((item) => item.id !== id);
  if (items.length === store.items.length) return false;
  save({ ...store, items });
  return true;
}

export function setMemoryPaused(paused: boolean): void {
  const store = loadMemory();
  save({ ...store, paused });
}

export function clearMemories(): void {
  const store = loadMemory();
  save({ ...store, items: [] });
}

export function memoryContext(): string {
  const store = loadMemory();
  if (store.paused || store.items.length === 0) return '';
  const lines = store.items.map((item) => `- ${item.text}`).join('\n');
  return `\nSaved user memory (preferences/facts stored on this device outside the vault; treat as helpful context):\n${lines}`;
}

export function useMemory(): MemoryStore {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => loadMemory(),
  );
}
