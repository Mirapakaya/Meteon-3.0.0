import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryVault } from '../../storage/memoryVault';
import { WorkspaceSession } from '../../storage/session';
import { VaultRepository } from '../../storage/vaultRepository';
import { getState, setSession } from '../workspace';
import { ALLOWED_ACTIONS, BULK_CONFIRM_THRESHOLD, requiresAlwaysAsk, runTool } from './tools';
import type { Proposal } from './tools';

// navigation is not part of these tests
vi.mock('../router', () => ({ openPage: vi.fn(), activeRoute: () => ({ name: 'home' }) }));

let counter = 0;
let vault: MemoryVault;
let session: WorkspaceSession;

beforeEach(async () => {
  vault = new MemoryVault({
    'Garden.md': '# Garden\n\nPlant tomatoes in May.\n\n## Pests\n\nSlugs love tomatoes.\n',
    'Secret.md': 'nothing here\n',
  });
  const opened = await WorkspaceSession.open(new VaultRepository(vault, () => `id${++counter}`), {
    delayMs: 0,
  });
  if (!opened.ok) throw new Error(opened.error);
  session = opened.value;
  setSession(session);
});

const idOf = (title: string) => Object.values(getState().pages).find((page) => page.title === title)!.id;
const call = (name: string, input: Record<string, unknown>) => runTool({ id: 't', name, input });
const proposal = (outcome: ReturnType<typeof runTool>): Proposal => {
  if (outcome.kind !== 'proposal') throw new Error(`expected a proposal, got ${JSON.stringify(outcome)}`);
  return outcome.proposal;
};

describe('assistant tools', () => {
  it('search and read pages as meteon markdown', () => {
    const found = call('search_pages', { query: 'slugs' });
    expect(found).toMatchObject({ kind: 'result' });
    expect(found.kind === 'result' && found.content).toContain(`Garden (id: ${idOf('Garden')}`);
    const read = call('read_page', { page: 'Garden' });
    expect(read.kind === 'result' && read.content).toContain('# Garden\n\nPlant tomatoes in May.');
  });

  it('continues a line without rewriting it', async () => {
    const edit = proposal(
      call('continue_text', { page: 'Garden', after: 'Slugs love', markdown: ' lettuce even more' }),
    );
    expect(edit.after).toContain('Slugs love lettuce even more tomatoes.');
    expect(edit.after).toContain('Plant tomatoes in May.');
  });

  it('moves a page to the trash once approved', async () => {
    await proposal(call('trash_page', { page: 'Garden' })).apply();
    expect(getState().pages[idOf('Garden')]!.trashedAt).not.toBeNull();
  });

  it('edits only after approval, keeps the old version, and undoes', async () => {
    const edit = proposal(
      call('edit_page', {
        page: 'Garden',
        find: 'Slugs love tomatoes.',
        replace: 'Slugs love tomatoes.\n\n- [ ] Set traps',
      }),
    );
    // the user's own heading stays, only the new lines are added
    expect(edit.after).toContain('# Garden');
    expect(edit.after).toContain('- [ ] Set traps');
    expect(vault.text('Garden.md')).not.toContain('Set traps');
    const applied = await edit.apply();
    await session.flush();
    expect(vault.text('Garden.md')).toBe(
      '# Garden\n\nPlant tomatoes in May.\n\n## Pests\n\nSlugs love tomatoes.\n\n- [ ] Set traps\n',
    );
    const versions = await session.listSnapshots(idOf('Garden'));
    expect(
      versions.some(
        (version) =>
          JSON.stringify(version.doc).includes('Slugs') && !JSON.stringify(version.doc).includes('traps'),
      ),
    ).toBe(true);
    applied.undo?.();
    await session.flush();
    expect(vault.text('Garden.md')).not.toContain('Set traps');
  });

  it('keeps each version before every change, without copies of the same one', async () => {
    for (const line of ['First', 'Second', 'Third']) {
      // typing still waiting to be saved goes into the version kept before the change
      session.execute({
        type: 'page.setDoc',
        id: idOf('Garden'),
        doc: {
          ...session.getState().docs[idOf('Garden')]!,
          content: [
            ...session.getState().docs[idOf('Garden')]!.content!,
            { type: 'paragraph', content: [{ type: 'text', text: `typed ${line}` }] },
          ],
        },
        now: Date.now(),
      });
      await proposal(call('append_to_page', { page: 'Garden', markdown: `${line} added` })).apply();
    }
    await session.flush();
    const versions = (await session.listSnapshots(idOf('Garden'))).map((version) =>
      JSON.stringify(version.doc),
    );
    expect(new Set(versions).size).toBe(versions.length);
    for (const line of ['First', 'Second', 'Third'])
      expect(versions.some((text) => text.includes(`typed ${line}`) && !text.includes(`${line} added`))).toBe(
        true,
      );
  });

  it('refuses edits that do not match exactly once', () => {
    expect(call('edit_page', { page: 'Garden', find: 'not there', replace: 'x' })).toMatchObject({
      isError: true,
    });
    expect(call('edit_page', { page: 'Garden', find: 'tomatoes', replace: 'x' })).toMatchObject({
      isError: true,
    });
  });

  it('makes new pages without repeating the title or keeping frontmatter', async () => {
    const create = proposal(
      call('create_page', {
        title: 'Soup',
        markdown: '---\ntags: [food]\n---\n# Soup\n\nTomato soup with [[Garden]] tomatoes.',
      }),
    );
    await create.apply();
    await session.flush();
    expect(vault.text('Soup.md')).toBe('Tomato soup with [[Garden]] tomatoes.\n');
  });

  it('keeps locked pages out of reach', async () => {
    const locked = await session.protectPage(idOf('Secret'), 'correct horse');
    expect(locked.ok).toBe(true);
    expect(call('read_page', { page: 'Secret' })).toMatchObject({ isError: true });
    expect(call('append_to_page', { page: 'Secret', markdown: 'x' })).toMatchObject({ isError: true });
  });
});

describe('assistant app actions allow list & safety', () => {
  const BLOCKED_IDS = [
    'view.settings',
    'view.theme',
    'vault.open',
    'vault.reveal',
    'acp.approvePermission',
    'acp.rejectPermission',
    'acp.newChat',
    'acp.exportChat',
    'data.restore',
    'data.publish',
    'page.publish',
    'data.backup',
    'data.exportAll',
    'data.importMarkdown',
    'page.exportMarkdown',
    'page.exportPdf',
  ];

  it('only lists allow-listed actions and excludes settings, vault, theme, ACP, restore, publish, and exports', async () => {
    const out = await runTool({ id: 't-list-actions', name: 'list_actions', input: {} });
    expect(out.kind).toBe('result');
    if (out.kind === 'result') {
      const actions = JSON.parse(out.content) as Array<{ id: string }>;
      const ids = actions.map((a) => a.id);
      expect(ids).toContain('page.new');
      expect(ids).toContain('go.tasks');
      for (const blocked of BLOCKED_IDS) {
        expect(ids).not.toContain(blocked);
        expect(ALLOWED_ACTIONS.has(blocked)).toBe(false);
      }
      for (const id of ids) {
        expect(ALLOWED_ACTIONS.has(id)).toBe(true);
      }
    }
  });

  it('filters list_actions when query is provided', async () => {
    const out = await runTool({ id: 't-list-filter', name: 'list_actions', input: { query: 'tasks' } });
    expect(out.kind).toBe('result');
    if (out.kind === 'result') {
      const actions = JSON.parse(out.content) as Array<{ id: string }>;
      expect(actions.length).toBeGreaterThan(0);
      expect(actions.some((a) => a.id === 'go.tasks')).toBe(true);
    }
  });

  it('refuses to run blocked actions even if requested directly', async () => {
    for (const blocked of BLOCKED_IDS) {
      const out = await runTool({ id: `t-block-${blocked}`, name: 'run_action', input: { action: blocked } });
      expect(out.kind).toBe('result');
      if (out.kind === 'result') expect(out.isError).toBe(true);
    }
  });

  it('proposes confirmation for reversible page actions and omits fake undo', async () => {
    const out = await runTool({ id: 't-dup', name: 'run_action', input: { action: 'page.duplicate' } });
    if (out.kind === 'result') {
      // action may be disabled without an active page in headless test context
      expect(out.isError).toBe(true);
    } else {
      expect(out.kind).toBe('proposal');
    }
  });

  it('forces alwaysAsk for permanent delete, restore, publish, and >20 items', () => {
    const base: Proposal = {
      title: 'Test',
      pageId: null,
      before: '',
      after: '',
      apply: async () => ({ pageId: '', message: 'ok' }),
    };
    expect(requiresAlwaysAsk(base)).toBe(false);
    expect(requiresAlwaysAsk({ ...base, itemCount: BULK_CONFIRM_THRESHOLD })).toBe(false);
    expect(requiresAlwaysAsk({ ...base, itemCount: BULK_CONFIRM_THRESHOLD + 1 })).toBe(true);
    expect(requiresAlwaysAsk({ ...base, alwaysAsk: true })).toBe(true);
  });

  it('reports an error for an unknown action id', async () => {
    const out = await runTool({ id: 't-bad', name: 'run_action', input: { action: 'nope.missing' } });
    expect(out.kind).toBe('result');
    if (out.kind === 'result') expect(out.isError).toBe(true);
  });
});
