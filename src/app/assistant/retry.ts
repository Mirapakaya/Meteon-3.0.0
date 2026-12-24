import type { AssistantToolSpec } from '../platform/desktop';

export const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504, 529]);
export const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404]);
export const MAX_RETRIES = 3;

const QUOTA_PATTERNS = [
  /insufficient[\s_-]*quota/i,
  /daily[\s_-]*(limit|quota|cap|exceeded)/i,
  /quota[\s_-]*(exceeded|exhausted)/i,
  /per[\s_-]*day/i,
  /requests[\s_-]*per[\s_-]*day/i,
  /billing/i,
  /exceeded your current quota/i,
];

export function isDailyQuotaError(text: string): boolean {
  return QUOTA_PATTERNS.some((pattern) => pattern.test(text));
}

export function isRetryableStatus(status: number | null | undefined, body = ''): boolean {
  if (status == null) return false;
  if (NON_RETRYABLE_STATUSES.has(status)) return false;
  if (status === 429) return !isDailyQuotaError(body);
  return RETRYABLE_STATUSES.has(status);
}

export function isRetryableFailure(result: {
  status?: number | null;
  error: string;
  code?: string | null;
  retryable?: boolean;
}): boolean {
  if (typeof result.retryable === 'boolean') return result.retryable;
  if (result.code === 'context' || result.code === 'contextLikely') return false;
  if (isDailyQuotaError(result.error)) return false;
  if (result.status != null) return isRetryableStatus(result.status, result.error);
  return /timeout|timed out|connection|network|reset|temporar/i.test(result.error);
}

export function parseRetryAfterMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const ms = Math.round(Number(trimmed) * 1000);
    return Number.isFinite(ms) && ms > 0 ? Math.min(ms, 30_000) : null;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const delta = dateMs - Date.now();
    return delta > 0 ? Math.min(delta, 30_000) : null;
  }
  return null;
}

export function backoffDelayMs(
  attempt: number,
  retryAfterMs: number | null = null,
  jitter = Math.random(),
): number {
  const base = Math.min(1000 * 2 ** Math.max(0, attempt), 8000);
  const clampedJitter = Math.max(0, Math.min(1, jitter));
  const withJitter = Math.round(base * (0.75 + clampedJitter * 0.5));
  return Math.min(Math.max(withJitter, retryAfterMs ?? 0), 30_000);
}

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [redacted]'],
  [/\b(sk-[A-Za-z0-9_-]{12,})\b/g, '[redacted-key]'],
  [/\b(AIza[0-9A-Za-z_-]{20,})\b/g, '[redacted-key]'],
  [/\b(gsk_[A-Za-z0-9]{16,})\b/g, '[redacted-key]'],
  [/\b(xai-[A-Za-z0-9_-]{16,})\b/g, '[redacted-key]'],
  [/\b(hf_[A-Za-z0-9]{16,})\b/g, '[redacted-key]'],
  [/\b(tvly-[A-Za-z0-9_-]{16,})\b/g, '[redacted-key]'],
  [/([?&](?:api_?key|key|token)=)[^&\s]+/gi, '$1[redacted]'],
];

export function redactSecrets(text: string, knownKeys: string[] = []): string {
  let out = text;
  for (const key of knownKeys) {
    if (key && key.length >= 6) {
      out = out.split(key).join('[redacted]');
    }
  }
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function formatErrorDetails(info: {
  provider: string;
  model: string;
  status?: number | null;
  error: string;
  code?: string | null;
  details?: string;
}): string {
  const lines = [
    `Provider: ${info.provider}`,
    `Model: ${info.model || '(unset)'}`,
    ...(info.status != null ? [`Status: ${info.status}`] : []),
    ...(info.code ? [`Code: ${info.code}`] : []),
    `Error: ${redactSecrets(info.error)}`,
  ];
  if (info.details && info.details.trim() && info.details.trim() !== info.error.trim()) {
    lines.push(`Details: ${redactSecrets(info.details.trim())}`);
  }
  return lines.join('\n');
}

const CORE_TOOLS = new Set([
  'search_pages',
  'list_pages',
  'read_page',
  'todays_note',
  'open_page',
  'create_page',
  'edit_page',
  'continue_text',
  'append_to_page',
  'replace_page',
  'trash_page',
  'rename_page',
  'toggle_favorite',
]);

const TOOL_GROUPS: Array<{ match: RegExp; tools: string[] }> = [
  {
    match: /action|button|command|sidebar|focus|reading|split|tab|graph|review|template|shortcut|capture|navigate|go to|open /i,
    tools: ['list_actions', 'run_action'],
  },
  {
    match: /database|table|board|gallery|timeline|chart|dashboard|row|column|propert|view|filter|sort|schema|csv/i,
    tools: [
      'create_database',
      'list_databases',
      'read_database',
      'add_database_row',
      'update_database_row',
      'add_database_property',
      'add_database_view',
    ],
  },
  {
    match: /canvas|diagram|node|edge|card|board|mind ?map|handwrit|draw|sticky/i,
    tools: ['create_canvas', 'read_canvas', 'add_canvas_node', 'connect_canvas_nodes'],
  },
  {
    match: /task|todo|due|overdue|check|reminder|calendar|schedule|journal|daily|date/i,
    tools: ['list_tasks', 'create_task', 'toggle_task', 'set_reminder'],
  },
  {
    match: /tag|label|topic|category|folder|move|archive|icon|cover|emoji|template|flashcard|card|review|spaced/i,
    tools: ['move_page', 'set_page_icon', 'set_page_cover', 'archive_page', 'add_tag', 'list_templates', 'create_from_template', 'list_flashcards', 'create_flashcard'],
  },
  {
    match: /remember|memory|forget|preference|about me|save note for later/i,
    tools: ['list_memories', 'save_memory', 'delete_memory'],
  },
  {
    match: /search|web|internet|online|latest|current|news|lookup|url|http/i,
    tools: ['web_search'],
  },
];

export function selectRelevantTools(message: string, allTools: AssistantToolSpec[]): AssistantToolSpec[] {
  const chosen = new Set<string>(CORE_TOOLS);
  if (allTools.some((t) => t.name === "web_search")) chosen.add("web_search");
  for (const group of TOOL_GROUPS) {
    if (group.match.test(message)) {
      for (const name of group.tools) chosen.add(name);
    }
  }
  const filtered = allTools.filter((tool) => chosen.has(tool.name));
  // If user message is very short/generic or mentions tools/everything, keep everything
  if (/\b(all tools|everything|what can you do|help|capabilities)\b/i.test(message)) {
    return allTools;
  }
  return filtered.length > 0 ? filtered : allTools;
}

function hasToolResult(entry: unknown): boolean {
  if (!entry || typeof entry !== 'object') return false;
  const obj = entry as Record<string, unknown>;
  if (obj.role === 'tool') return true;
  if (Array.isArray(obj.content)) {
    return obj.content.some(
      (part) => part && typeof part === 'object' && (part as Record<string, unknown>).type === 'tool_result',
    );
  }
  return false;
}

function hasToolUse(entry: unknown): boolean {
  if (!entry || typeof entry !== 'object') return false;
  const obj = entry as Record<string, unknown>;
  if (Array.isArray(obj.tool_calls) && obj.tool_calls.length > 0) return true;
  if (Array.isArray(obj.content)) {
    return obj.content.some(
      (part) => part && typeof part === 'object' && (part as Record<string, unknown>).type === 'tool_use',
    );
  }
  return false;
}

/**
 * Trim oldest conversation turns while preserving tool_use / tool_result pairs
 * so providers never reject the trimmed history as malformed.
 */
export function trimHistory(history: unknown[], maxMessages = 24, maxChars = 60_000): unknown[] {
  if (history.length <= 2) return history;
  let start = Math.max(0, history.length - maxMessages);
  // Measure total size and advance start if over character budget
  const sizeOf = (items: unknown[]) => {
    try {
      return JSON.stringify(items).length;
    } catch {
      return 0;
    }
  };
  let sliced = history.slice(start);
  while (sliced.length > 2 && sizeOf(sliced) > maxChars) {
    start += 1;
    sliced = history.slice(start);
  }
  // Never start on an orphaned tool result or right after an assistant tool_use
  while (start > 0 && start < history.length && (hasToolResult(history[start]) || hasToolUse(history[start - 1]))) {
    start += 1;
  }
  if (start >= history.length) return history.slice(-2);
  return history.slice(start);
}
