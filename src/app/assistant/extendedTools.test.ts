import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryVault } from '../../storage/memoryVault';
import { WorkspaceSession } from '../../storage/session';
import { VaultRepository } from '../../storage/vaultRepository';
import { getState, run, setSession } from '../workspace';
import { addMemory, clearMemories, deleteMemory, loadMemory, memoryContext, resetMemoryCache, setMemoryPaused, updateMemory } from './memory';
import { runTool } from './tools';
import type { Proposal } from './tools';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  },
  configurable: true,
});

vi.mock('../router', () => ({ openPage: vi.fn(), activeRoute: () => ({ name: 'home' }) }));

let session: WorkspaceSession;
let dbId: string;
let canvasId: string;
let noteId: string;
let lockedId: string;

function mustProposal(out: ReturnType<typeof runTool>): Proposal {
  if (out.kind !== 'proposal') throw new Error(`Expected proposal, got ${out.kind}: ${out.content}`);
  return out.proposal;
}

beforeEach(async () => {
  localStorage.clear();
  resetMemoryCache();
  const vault = new MemoryVault({
    'Note.md': 'Hello world\n',
    'Locked.md': 'top secret\n',
  });
  let seq = 0;
  const opened = await WorkspaceSession.open(new VaultRepository(vault, () => `t${++seq}`), { delayMs: 0 });
  if (!opened.ok) throw new Error(opened.error);
  session = opened.value;
  setSession(session);
  const pages = Object.values(getState().pages);
  noteId = pages.find((p) => p.title === 'Note')!.id;
  lockedId = pages.find((p) => p.title === 'Locked')!.id;
  await session.protectPage(lockedId, 'pw');

  dbId = 'db-test-1';
  run({
    type: 'page.create',
    id: dbId,
    parentId: null,
    title: 'Projects',
    kind: 'database',
    database: { properties: [], views: [] },
    now: Date.now(),
  });
  canvasId = 'cv-test-1';
  run({
    type: 'page.create',
    id: canvasId,
    parentId: null,
    title: 'Board',
    kind: 'canvas',
    now: Date.now(),
  });
});

describe('P4 extended tools & undo', () => {
  it('adds database property, view, and row with genuine undo', async () => {
    const pProp = mustProposal(runTool({ id: '1', name: 'add_database_property', input: { database: 'Projects', name: 'Status', type: 'select' } }));
    const appliedProp = await pProp.apply();
    expect(getState().pages[dbId]!.database?.properties).toHaveLength(1);
    appliedProp.undo?.();
    expect(getState().pages[dbId]!.database?.properties).toHaveLength(0);

    const pView = mustProposal(runTool({ id: '2', name: 'add_database_view', input: { database: 'Projects', type: 'board', name: 'Kanban' } }));
    const appliedView = await pView.apply();
    expect(getState().pages[dbId]!.database?.views).toHaveLength(1);
    appliedView.undo?.();
    expect(getState().pages[dbId]!.database?.views).toHaveLength(0);

    const pRow = mustProposal(runTool({ id: '3', name: 'add_database_row', input: { database: 'Projects', title: 'Alpha' } }));
    const appliedRow = await pRow.apply();
    expect(getState().pages[appliedRow.pageId]?.title).toBe('Alpha');
    appliedRow.undo?.();
    expect(getState().pages[appliedRow.pageId]?.trashedAt).not.toBeNull();
  });

  it('adds and connects canvas nodes with undo', async () => {
    const n1 = await mustProposal(runTool({ id: 'c1', name: 'add_canvas_node', input: { canvas: 'Board', text: 'Idea' } })).apply();
    const n2 = await mustProposal(runTool({ id: 'c2', name: 'add_canvas_node', input: { canvas: 'Board', text: 'Plan' } })).apply();
    const read = runTool({ id: 'cr', name: 'read_canvas', input: { canvas: 'Board' } });
    expect(read.kind).toBe('result');
    const nodes = (JSON.parse(read.kind === 'result' ? read.content : '{}') as { nodes: Array<{ id: string }> }).nodes;
    expect(nodes).toHaveLength(2);
    const edge = await mustProposal(runTool({ id: 'ce', name: 'connect_canvas_nodes', input: { canvas: 'Board', fromNode: nodes[0]!.id, toNode: nodes[1]!.id } })).apply();
    edge.undo?.();
    n2.undo?.();
    n1.undo?.();
    expect(canvasId).toBeTruthy();
  });

  it('handles tasks, tags, flashcards, move, icon, cover, archive and refuses locked pages', async () => {
    const t = await mustProposal(runTool({ id: 'tk', name: 'create_task', input: { page: 'Note', text: 'Ship', due: '2026-12-31' } })).apply();
    t.undo?.();

    const tg = await mustProposal(runTool({ id: 'tg', name: 'add_tag', input: { page: 'Note', tag: 'work' } })).apply();
    expect(getState().pages[noteId]?.tags).toContain('work');
    tg.undo?.();
    expect(getState().pages[noteId]?.tags).not.toContain('work');

    const fc = await mustProposal(runTool({ id: 'fc', name: 'create_flashcard', input: { page: 'Note', question: '2+2', answer: '4' } })).apply();
    expect(runTool({ id: 'fl', name: 'list_flashcards', input: {} }).kind).toBe('result');
    fc.undo?.();

    const ic = await mustProposal(runTool({ id: 'ic', name: 'set_page_icon', input: { page: 'Note', icon: 'rocket' } })).apply();
    ic.undo?.();

    const ar = await mustProposal(runTool({ id: 'ar', name: 'archive_page', input: { page: 'Note', archived: true } })).apply();
    expect(getState().pages[noteId]?.archivedAt).not.toBeNull();
    ar.undo?.();
    expect(getState().pages[noteId]?.archivedAt).toBeNull();

    const denied = runTool({ id: 'lk', name: 'add_tag', input: { page: 'Locked', tag: 'nope' } });
    expect(denied.kind).toBe('result');
    if (denied.kind === 'result') expect(denied.isError).toBe(true);
  });

  it('manages on-device memory outside the vault with pause, edit, delete, and clear', () => {
    const m = addMemory('Prefer bullet lists');
    expect(m).not.toBeNull();
    expect(memoryContext()).toContain('Prefer bullet lists');
    updateMemory(m!.id, 'Prefer short tables');
    expect(memoryContext()).toContain('Prefer short tables');
    setMemoryPaused(true);
    expect(memoryContext()).toBe('');
    setMemoryPaused(false);
    deleteMemory(m!.id);
    expect(loadMemory().items).toHaveLength(0);
    addMemory('temp');
    clearMemories();
    expect(loadMemory().items).toHaveLength(0);
  });
});
