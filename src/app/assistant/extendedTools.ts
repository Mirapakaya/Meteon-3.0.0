import { canvasDoc, canvasFromDoc } from '../../core/canvas';
import type { CanvasEdge, CanvasNode } from '../../core/canvas';
import { newView } from '../../core/database';
import { collectCards } from '../../core/flashcards';
import { displayTitle, emptyDoc } from '../../core/model';
import type { DatabaseDef, DocNode, PageMeta, PropDef, PropType, PropValue, ViewType, WorkspaceState } from '../../core/model';
import { collectTasks } from '../../core/tasks';
const newId = () => `id${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
import type { AssistantToolSpec } from '../platform/desktop';
import { getState, run } from '../workspace';
import { addMemory, deleteMemory, loadMemory } from './memory';
import type { Proposal, ToolCall, ToolOutcome } from './tools';

const PROP_TYPES: readonly PropType[] = [
  'text',
  'number',
  'select',
  'multiSelect',
  'checkbox',
  'date',
  'url',
  'email',
  'phone',
  'status',
];

const VIEW_TYPES: readonly ViewType[] = [
  'table',
  'board',
  'calendar',
  'list',
  'gallery',
  'timeline',
  'chart',
  'form',
  'dashboard',
  'map',
  'feed',
];

export const EXTENDED_TOOL_SPECS: AssistantToolSpec[] = [
  { name: 'list_databases', description: 'List all databases in the vault.', parameters: { type: 'object', properties: {} } },
  {
    name: 'read_database',
    description: 'Read a database schema (properties, views) and its rows.',
    parameters: { type: 'object', properties: { database: { type: 'string' } }, required: ['database'] },
  },
  {
    name: 'add_database_property',
    description: 'Add a property column to a database.',
    parameters: {
      type: 'object',
      properties: {
        database: { type: 'string' },
        name: { type: 'string' },
        type: { type: 'string', description: PROP_TYPES.join(', ') },
      },
      required: ['database', 'name'],
    },
  },
  {
    name: 'add_database_view',
    description: 'Add a view (table, board, calendar, list, gallery, timeline, chart, form, dashboard) to a database.',
    parameters: {
      type: 'object',
      properties: {
        database: { type: 'string' },
        type: { type: 'string' },
        name: { type: 'string' },
      },
      required: ['database', 'type'],
    },
  },
  {
    name: 'add_database_row',
    description: 'Add a new row page to a database with optional properties.',
    parameters: {
      type: 'object',
      properties: {
        database: { type: 'string' },
        title: { type: 'string' },
        properties: { type: 'object' },
      },
      required: ['database', 'title'],
    },
  },
  {
    name: 'update_database_row',
    description: 'Update property values on an existing database row.',
    parameters: {
      type: 'object',
      properties: {
        page: { type: 'string' },
        properties: { type: 'object' },
      },
      required: ['page', 'properties'],
    },
  },
  {
    name: 'list_tasks',
    description: 'List tasks across notes (optionally filtered by done status).',
    parameters: { type: 'object', properties: { includeDone: { type: 'boolean' } } },
  },
  {
    name: 'create_task',
    description: 'Add a checklist task (with optional YYYY-MM-DD due date) to a page.',
    parameters: {
      type: 'object',
      properties: {
        page: { type: 'string' },
        text: { type: 'string' },
        due: { type: 'string' },
      },
      required: ['page', 'text'],
    },
  },
  {
    name: 'toggle_task',
    description: 'Check or uncheck a task item on a page by its 0-based task index.',
    parameters: {
      type: 'object',
      properties: {
        page: { type: 'string' },
        index: { type: 'number' },
        checked: { type: 'boolean' },
      },
      required: ['page', 'index', 'checked'],
    },
  },
  {
    name: 'read_canvas',
    description: 'Read nodes and edges from a canvas.',
    parameters: { type: 'object', properties: { canvas: { type: 'string' } }, required: ['canvas'] },
  },
  {
    name: 'add_canvas_node',
    description: 'Add a text node to a canvas.',
    parameters: {
      type: 'object',
      properties: {
        canvas: { type: 'string' },
        text: { type: 'string' },
        x: { type: 'number' },
        y: { type: 'number' },
        width: { type: 'number' },
        height: { type: 'number' },
      },
      required: ['canvas', 'text'],
    },
  },
  {
    name: 'connect_canvas_nodes',
    description: 'Connect two nodes on a canvas with an edge.',
    parameters: {
      type: 'object',
      properties: {
        canvas: { type: 'string' },
        fromNode: { type: 'string' },
        toNode: { type: 'string' },
        label: { type: 'string' },
      },
      required: ['canvas', 'fromNode', 'toNode'],
    },
  },
  {
    name: 'add_tag',
    description: 'Add a tag to a page.',
    parameters: { type: 'object', properties: { page: { type: 'string' }, tag: { type: 'string' } }, required: ['page', 'tag'] },
  },
  {
    name: 'remove_tag',
    description: 'Remove a tag from a page.',
    parameters: { type: 'object', properties: { page: { type: 'string' }, tag: { type: 'string' } }, required: ['page', 'tag'] },
  },
  { name: 'list_templates', description: 'List available templates.', parameters: { type: 'object', properties: {} } },
  {
    name: 'create_from_template',
    description: 'Create a new page copied from a template.',
    parameters: {
      type: 'object',
      properties: { template: { type: 'string' }, title: { type: 'string' } },
      required: ['template', 'title'],
    },
  },
  { name: 'list_flashcards', description: 'List flashcards across the vault.', parameters: { type: 'object', properties: {} } },
  {
    name: 'create_flashcard',
    description: 'Append a spaced-repetition flashcard (question :: answer) to a page.',
    parameters: {
      type: 'object',
      properties: { page: { type: 'string' }, question: { type: 'string' }, answer: { type: 'string' } },
      required: ['page', 'question', 'answer'],
    },
  },
  {
    name: 'move_page',
    description: 'Move a page under another parent page (or root when parent is empty).',
    parameters: { type: 'object', properties: { page: { type: 'string' }, parent: { type: 'string' } }, required: ['page'] },
  },
  {
    name: 'set_page_icon',
    description: 'Set or clear a page icon (emoji).',
    parameters: { type: 'object', properties: { page: { type: 'string' }, icon: { type: 'string' } }, required: ['page'] },
  },
  {
    name: 'set_page_cover',
    description: 'Set or clear a page cover.',
    parameters: { type: 'object', properties: { page: { type: 'string' }, cover: { type: 'string' } }, required: ['page'] },
  },
  {
    name: 'archive_page',
    description: 'Archive or unarchive a page.',
    parameters: { type: 'object', properties: { page: { type: 'string' }, archived: { type: 'boolean' } }, required: ['page'] },
  },
  { name: 'list_memories', description: 'List on-device assistant memories (stored outside vault).', parameters: { type: 'object', properties: {} } },
  {
    name: 'save_memory',
    description: 'Save a short user preference/fact to on-device memory (outside the vault).',
    parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
  },
  {
    name: 'delete_memory',
    description: 'Delete a saved on-device memory item by id.',
    parameters: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
];

export const EXTENDED_TOOL_NAMES = new Set(EXTENDED_TOOL_SPECS.map((s) => s.name));

function str(input: Record<string, unknown>, key: string): string {
  const val = input[key];
  return typeof val === 'string' ? val.trim() : '';
}

function findPage(state: WorkspaceState, ref: string): PageMeta | null {
  const needle = ref.trim();
  if (!needle) return null;
  if (state.pages[needle] && state.pages[needle]!.trashedAt == null) return state.pages[needle]!;
  const lower = needle.toLowerCase();
  return (
    Object.values(state.pages).find(
      (p) => p.trashedAt == null && displayTitle(p).toLowerCase() === lower,
    ) ?? null
  );
}

function requireUnlocked(page: PageMeta | null, ref: string): PageMeta {
  if (!page) throw new Error(`Could not find "${ref}".`);
  if (page.encrypted) throw new Error(`"${displayTitle(page)}" is locked and cannot be accessed.`);
  return page;
}

function wrapProposal(proposal: Proposal): ToolOutcome {
  return { kind: 'proposal', proposal };
}

function err(message: string): ToolOutcome {
  return { kind: 'result', content: message, isError: true };
}

function ok(data: unknown): ToolOutcome {
  return { kind: 'result', content: typeof data === 'string' ? data : JSON.stringify(data) };
}

function cloneDoc(doc: DocNode | undefined): DocNode {
  return structuredClone(doc ?? emptyDoc());
}

export function runExtendedTool(call: ToolCall): ToolOutcome {
  try {
    const state = getState();
    const input = call.input;
    switch (call.name) {
      case 'list_databases': {
        const dbs = Object.values(state.pages)
          .filter((p) => p.trashedAt == null && p.kind === 'database' && !p.encrypted)
          .map((p) => ({
            id: p.id,
            title: displayTitle(p),
            properties: p.database?.properties.length ?? 0,
            views: p.database?.views.length ?? 0,
          }));
        return ok(dbs);
      }
      case 'read_database': {
        const db = requireUnlocked(findPage(state, str(input, 'database')), str(input, 'database'));
        if (db.kind !== 'database') return err(`"${displayTitle(db)}" is not a database.`);
        const rows = Object.values(state.pages)
          .filter((p) => p.parentId === db.id && p.trashedAt == null && !p.encrypted)
          .map((p) => ({ id: p.id, title: displayTitle(p), properties: p.properties ?? {} }));
        return ok({
          id: db.id,
          title: displayTitle(db),
          properties: db.database?.properties ?? [],
          views: db.database?.views ?? [],
          rows,
        });
      }
      case 'add_database_property': {
        const db = requireUnlocked(findPage(state, str(input, 'database')), str(input, 'database'));
        if (db.kind !== 'database' || !db.database) return err(`"${displayTitle(db)}" is not a database.`);
        const propName = str(input, 'name');
        if (!propName) return err('Property name is required.');
        const requested = str(input, 'type') as PropType;
        const propType: PropType = PROP_TYPES.includes(requested) ? requested : 'text';
        const beforeDef = structuredClone(db.database);
        const prop: PropDef = { id: newId(), name: propName, type: propType, options: [] };
        const nextDef: DatabaseDef = { ...beforeDef, properties: [...beforeDef.properties, prop] };
        return wrapProposal({
          title: `Add property “${propName}” (${propType}) to “${displayTitle(db)}”`,
          pageId: db.id,
          before: `${beforeDef.properties.length} properties`,
          after: `${nextDef.properties.length} properties (+ ${propName})`,
          apply: async () => {
            const res = run({ type: 'database.set', id: db.id, database: nextDef, now: Date.now() });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: db.id,
              message: `Added property "${propName}" (${prop.id}) to "${displayTitle(db)}".`,
              undo: () => run({ type: 'database.set', id: db.id, database: beforeDef, now: Date.now() }),
            };
          },
        });
      }
      case 'add_database_view': {
        const db = requireUnlocked(findPage(state, str(input, 'database')), str(input, 'database'));
        if (db.kind !== 'database' || !db.database) return err(`"${displayTitle(db)}" is not a database.`);
        const requested = str(input, 'type') as ViewType;
        if (!VIEW_TYPES.includes(requested)) return err(`Unknown view type "${requested}".`);
        const beforeDef = structuredClone(db.database);
        const view = newView(requested, beforeDef, newId);
        const customName = str(input, 'name');
        if (customName) view.name = customName;
        const nextDef: DatabaseDef = { ...beforeDef, views: [...beforeDef.views, view] };
        return wrapProposal({
          title: `Add ${requested} view “${view.name}” to “${displayTitle(db)}”`,
          pageId: db.id,
          before: `${beforeDef.views.length} views`,
          after: `${nextDef.views.length} views (+ ${view.name})`,
          apply: async () => {
            const res = run({ type: 'database.set', id: db.id, database: nextDef, now: Date.now() });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: db.id,
              message: `Added view "${view.name}" (${requested}) to "${displayTitle(db)}".`,
              undo: () => run({ type: 'database.set', id: db.id, database: beforeDef, now: Date.now() }),
            };
          },
        });
      }
      case 'add_database_row': {
        const db = requireUnlocked(findPage(state, str(input, 'database')), str(input, 'database'));
        if (db.kind !== 'database') return err(`"${displayTitle(db)}" is not a database.`);
        const title = str(input, 'title') || 'Untitled row';
        const props = (input.properties && typeof input.properties === 'object'
          ? input.properties
          : {}) as Record<string, PropValue>;
        return wrapProposal({
          title: `Add row “${title}” to “${displayTitle(db)}”`,
          pageId: db.id,
          before: '',
          after: title,
          apply: async () => {
            const rowId = newId();
            const res = run({
              type: 'page.create',
              id: rowId,
              parentId: db.id,
              title,
              properties: props,
              now: Date.now(),
            });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: rowId,
              message: `Added row "${title}" (id: ${rowId}) to "${displayTitle(db)}".`,
              undo: () => run({ type: 'page.trash', id: rowId, now: Date.now() }),
            };
          },
        });
      }
      case 'update_database_row': {
        const row = requireUnlocked(findPage(state, str(input, 'page')), str(input, 'page'));
        const patch = (input.properties && typeof input.properties === 'object'
          ? input.properties
          : null) as Record<string, PropValue> | null;
        if (!patch) return err('properties object is required.');
        const beforeProps = structuredClone(row.properties ?? {});
        const nextProps = { ...beforeProps, ...patch };
        return wrapProposal({
          title: `Update properties on “${displayTitle(row)}”`,
          pageId: row.id,
          before: JSON.stringify(beforeProps),
          after: JSON.stringify(nextProps),
          apply: async () => {
            const res = run({ type: 'page.setProperties', id: row.id, values: nextProps, now: Date.now() });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: row.id,
              message: `Updated properties on "${displayTitle(row)}".`,
              undo: () => run({ type: 'page.setProperties', id: row.id, values: beforeProps, now: Date.now() }),
            };
          },
        });
      }
      case 'list_tasks': {
        const includeDone = input.includeDone === true;
        const tasks = collectTasks(state)
          .filter((task) => includeDone || !task.checked)
          .slice(0, 100)
          .map((task) => {
            const owner = state.pages[task.pageId];
            return {
              pageId: task.pageId,
              page: owner ? displayTitle(owner) : task.pageId,
              index: task.index,
              text: task.text,
              checked: task.checked,
              ...(task.date ? { due: task.date } : {}),
            };
          });
        return ok(tasks);
      }
      case 'create_task': {
        const page = requireUnlocked(findPage(state, str(input, 'page')), str(input, 'page'));
        const taskText = str(input, 'text');
        if (!taskText) return err('Task text is required.');
        const due = str(input, 'due');
        const label = due ? `${taskText} @${due}` : taskText;
        const beforeDoc = cloneDoc(state.docs[page.id]);
        const nextDoc = cloneDoc(state.docs[page.id]);
        const taskItem: DocNode = {
          type: 'taskItem',
          attrs: { checked: false },
          content: [{ type: 'paragraph', content: [{ type: 'text', text: label }] }],
        };
        const content = nextDoc.content ? [...nextDoc.content] : [];
        content.push({ type: 'taskList', content: [taskItem] });
        nextDoc.content = content;
        return wrapProposal({
          title: `Add task “${label}” to “${displayTitle(page)}”`,
          pageId: page.id,
          before: '',
          after: `- [ ] ${label}`,
          apply: async () => {
            const res = run({ type: 'page.setDoc', id: page.id, doc: nextDoc, now: Date.now() });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: page.id,
              message: `Added task "${label}" to "${displayTitle(page)}".`,
              undo: () => run({ type: 'page.setDoc', id: page.id, doc: beforeDoc, now: Date.now() }),
            };
          },
        });
      }
      case 'toggle_task': {
        const page = requireUnlocked(findPage(state, str(input, 'page')), str(input, 'page'));
        const index = typeof input.index === 'number' ? input.index : -1;
        const checked = Boolean(input.checked);
        return wrapProposal({
          title: `${checked ? 'Complete' : 'Reopen'} task #${index} on “${displayTitle(page)}”`,
          pageId: page.id,
          before: '',
          after: `checked: ${checked}`,
          apply: async () => {
            const res = run({ type: 'task.setChecked', pageId: page.id, index, checked, now: Date.now() });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: page.id,
              message: `${checked ? 'Completed' : 'Reopened'} task #${index} on "${displayTitle(page)}".`,
              undo: () => run({ type: 'task.setChecked', pageId: page.id, index, checked: !checked, now: Date.now() }),
            };
          },
        });
      }
      case 'read_canvas': {
        const canvas = requireUnlocked(findPage(state, str(input, 'canvas')), str(input, 'canvas'));
        if (canvas.kind !== 'canvas') return err(`"${displayTitle(canvas)}" is not a canvas.`);
        return ok(canvasFromDoc(state.docs[canvas.id]));
      }
      case 'add_canvas_node': {
        const canvas = requireUnlocked(findPage(state, str(input, 'canvas')), str(input, 'canvas'));
        if (canvas.kind !== 'canvas') return err(`"${displayTitle(canvas)}" is not a canvas.`);
        const nodeText = str(input, 'text');
        if (!nodeText) return err('Node text is required.');
        const beforeDoc = cloneDoc(state.docs[canvas.id]);
        const data = canvasFromDoc(state.docs[canvas.id]);
        const node: CanvasNode = {
          id: newId(),
          type: 'text',
          text: nodeText,
          x: typeof input.x === 'number' ? input.x : data.nodes.length * 40,
          y: typeof input.y === 'number' ? input.y : data.nodes.length * 40,
          width: typeof input.width === 'number' ? input.width : 240,
          height: typeof input.height === 'number' ? input.height : 120,
        };
        const nextDoc = canvasDoc({ ...data, nodes: [...data.nodes, node] });
        return wrapProposal({
          title: `Add canvas node “${nodeText}” to “${displayTitle(canvas)}”`,
          pageId: canvas.id,
          before: `${data.nodes.length} nodes`,
          after: `${data.nodes.length + 1} nodes (+ ${nodeText})`,
          apply: async () => {
            const res = run({ type: 'page.setDoc', id: canvas.id, doc: nextDoc, now: Date.now() });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: canvas.id,
              message: `Added node "${nodeText}" (id: ${node.id}) to "${displayTitle(canvas)}".`,
              undo: () => run({ type: 'page.setDoc', id: canvas.id, doc: beforeDoc, now: Date.now() }),
            };
          },
        });
      }
      case 'connect_canvas_nodes': {
        const canvas = requireUnlocked(findPage(state, str(input, 'canvas')), str(input, 'canvas'));
        if (canvas.kind !== 'canvas') return err(`"${displayTitle(canvas)}" is not a canvas.`);
        const fromNode = str(input, 'fromNode');
        const toNode = str(input, 'toNode');
        const label = str(input, 'label');
        const beforeDoc = cloneDoc(state.docs[canvas.id]);
        const data = canvasFromDoc(state.docs[canvas.id]);
        const edge: CanvasEdge = {
          id: newId(),
          fromNode,
          toNode,
          toEnd: 'arrow',
          ...(label ? { label } : {}),
        };
        const nextDoc = canvasDoc({ ...data, edges: [...data.edges, edge] });
        return wrapProposal({
          title: `Connect nodes on “${displayTitle(canvas)}”`,
          pageId: canvas.id,
          before: `${data.edges.length} edges`,
          after: `${data.edges.length + 1} edges`,
          apply: async () => {
            const res = run({ type: 'page.setDoc', id: canvas.id, doc: nextDoc, now: Date.now() });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: canvas.id,
              message: `Connected ${fromNode} to ${toNode} on "${displayTitle(canvas)}".`,
              undo: () => run({ type: 'page.setDoc', id: canvas.id, doc: beforeDoc, now: Date.now() }),
            };
          },
        });
      }
      case 'add_tag':
      case 'remove_tag': {
        const page = requireUnlocked(findPage(state, str(input, 'page')), str(input, 'page'));
        const tag = str(input, 'tag').replace(/^#/, '');
        if (!tag) return err('Tag is required.');
        const beforeTags = [...(page.tags ?? [])];
        const nextTags =
          call.name === 'add_tag'
            ? beforeTags.includes(tag)
              ? beforeTags
              : [...beforeTags, tag]
            : beforeTags.filter((t) => t !== tag);
        return wrapProposal({
          title: `${call.name === 'add_tag' ? 'Add' : 'Remove'} tag #${tag} on “${displayTitle(page)}”`,
          pageId: page.id,
          before: beforeTags.join(', '),
          after: nextTags.join(', '),
          apply: async () => {
            const res = run({ type: 'page.setTags', id: page.id, tags: nextTags, now: Date.now() });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: page.id,
              message: `${call.name === 'add_tag' ? 'Added' : 'Removed'} #${tag} on "${displayTitle(page)}".`,
              undo: () => run({ type: 'page.setTags', id: page.id, tags: beforeTags, now: Date.now() }),
            };
          },
        });
      }
      case 'list_templates': {
        const templateRoots = new Set(
          Object.values(state.pages)
            .filter((p) => p.trashedAt == null && p.kind === 'templates')
            .map((p) => p.id),
        );
        const templates = Object.values(state.pages)
          .filter((p) => p.trashedAt == null && p.parentId !== null && templateRoots.has(p.parentId) && !p.encrypted)
          .map((p) => ({ id: p.id, title: displayTitle(p) }));
        return ok(templates);
      }
      case 'create_from_template': {
        const tpl = requireUnlocked(findPage(state, str(input, 'template')), str(input, 'template'));
        const title = str(input, 'title') || displayTitle(tpl);
        const doc = cloneDoc(state.docs[tpl.id]);
        return wrapProposal({
          title: `New page “${title}” from template “${displayTitle(tpl)}”`,
          pageId: null,
          before: '',
          after: title,
          apply: async () => {
            const id = newId();
            const res = run({ type: 'page.create', id, parentId: null, title, doc, now: Date.now() });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: id,
              message: `Created "${title}" (id: ${id}) from template "${displayTitle(tpl)}".`,
              undo: () => run({ type: 'page.trash', id, now: Date.now() }),
            };
          },
        });
      }
      case 'list_flashcards': {
        const cards = collectCards(state).slice(0, 100).map((c) => ({
          id: c.id,
          pageId: c.pageId,
          front: c.front,
          back: c.back,
        }));
        return ok(cards);
      }
      case 'create_flashcard': {
        const page = requireUnlocked(findPage(state, str(input, 'page')), str(input, 'page'));
        const q = str(input, 'question');
        const a = str(input, 'answer');
        if (!q || !a) return err('Both question and answer are required.');
        const beforeDoc = cloneDoc(state.docs[page.id]);
        const nextDoc = cloneDoc(state.docs[page.id]);
        nextDoc.content = [
          ...(nextDoc.content ?? []),
          { type: 'paragraph', content: [{ type: 'text', text: `${q} :: ${a}` }] },
        ];
        return wrapProposal({
          title: `Add flashcard to “${displayTitle(page)}”`,
          pageId: page.id,
          before: '',
          after: `${q} :: ${a}`,
          apply: async () => {
            const res = run({ type: 'page.setDoc', id: page.id, doc: nextDoc, now: Date.now() });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: page.id,
              message: `Added flashcard to "${displayTitle(page)}".`,
              undo: () => run({ type: 'page.setDoc', id: page.id, doc: beforeDoc, now: Date.now() }),
            };
          },
        });
      }
      case 'move_page': {
        const page = requireUnlocked(findPage(state, str(input, 'page')), str(input, 'page'));
        const parentRef = str(input, 'parent');
        const target = parentRef ? requireUnlocked(findPage(state, parentRef), parentRef) : null;
        const prevParent = page.parentId;
        return wrapProposal({
          title: `Move “${displayTitle(page)}”${target ? ` into “${displayTitle(target)}”` : ' to root'}`,
          pageId: page.id,
          before: prevParent ?? 'root',
          after: target?.id ?? 'root',
          apply: async () => {
            const res = run({ type: 'page.move', id: page.id, parentId: target?.id ?? null });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: page.id,
              message: `Moved "${displayTitle(page)}"${target ? ` into "${displayTitle(target)}"` : ' to root'}.`,
              undo: () => run({ type: 'page.move', id: page.id, parentId: prevParent }),
            };
          },
        });
      }
      case 'set_page_icon': {
        const page = requireUnlocked(findPage(state, str(input, 'page')), str(input, 'page'));
        const icon = str(input, 'icon') || null;
        const prevIcon = page.icon ?? null;
        return wrapProposal({
          title: `${icon ? `Set icon ${icon}` : 'Clear icon'} on “${displayTitle(page)}”`,
          pageId: page.id,
          before: prevIcon ?? '',
          after: icon ?? '',
          apply: async () => {
            const res = run({ type: 'page.setIcon', id: page.id, icon, now: Date.now() });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: page.id,
              message: `Updated icon on "${displayTitle(page)}".`,
              undo: () => run({ type: 'page.setIcon', id: page.id, icon: prevIcon, now: Date.now() }),
            };
          },
        });
      }
      case 'set_page_cover': {
        const page = requireUnlocked(findPage(state, str(input, 'page')), str(input, 'page'));
        const cover = str(input, 'cover') || null;
        const prevCover = page.cover ?? null;
        return wrapProposal({
          title: `${cover ? 'Set cover' : 'Clear cover'} on “${displayTitle(page)}”`,
          pageId: page.id,
          before: prevCover ?? '',
          after: cover ?? '',
          apply: async () => {
            const res = run({ type: 'page.setCover', id: page.id, cover, now: Date.now() });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: page.id,
              message: `Updated cover on "${displayTitle(page)}".`,
              undo: () => run({ type: 'page.setCover', id: page.id, cover: prevCover, now: Date.now() }),
            };
          },
        });
      }
      case 'archive_page': {
        const page = requireUnlocked(findPage(state, str(input, 'page')), str(input, 'page'));
        const archived = input.archived !== false;
        const prevArchived = page.archivedAt ?? null;
        return wrapProposal({
          title: `${archived ? 'Archive' : 'Unarchive'} “${displayTitle(page)}”`,
          pageId: page.id,
          before: prevArchived ? 'archived' : 'active',
          after: archived ? 'archived' : 'active',
          apply: async () => {
            const res = run({ type: 'page.setArchived', id: page.id, now: archived ? Date.now() : null });
            if (!res.ok) throw new Error(res.error);
            return {
              pageId: page.id,
              message: `${archived ? 'Archived' : 'Unarchived'} "${displayTitle(page)}".`,
              undo: () => run({ type: 'page.setArchived', id: page.id, now: prevArchived }),
            };
          },
        });
      }
      case 'list_memories': {
        return ok(loadMemory());
      }
      case 'save_memory': {
        const store = loadMemory();
        if (store.paused) return err('On-device memory is paused.');
        const saved = addMemory(str(input, 'text'));
        if (!saved) return err('Memory text cannot be empty.');
        return ok(saved);
      }
      case 'delete_memory': {
        const deleted = deleteMemory(str(input, 'id'));
        return deleted ? ok('Deleted memory.') : err('Memory id not found.');
      }
      default:
        return err(`Unknown extended tool "${call.name}".`);
    }
  } catch (error) {
    return err(error instanceof Error ? error.message : String(error));
  }
}
