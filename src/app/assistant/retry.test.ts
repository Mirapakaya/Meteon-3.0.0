import { describe, expect, it } from 'vitest';
import {
  backoffDelayMs,
  formatErrorDetails,
  isDailyQuotaError,
  isRetryableFailure,
  isRetryableStatus,
  parseRetryAfterMs,
  redactSecrets,
  selectRelevantTools,
  trimHistory,
} from './retry';
import type { AssistantToolSpec } from '../platform/desktop';

const mkTool = (name: string): AssistantToolSpec => ({
  name,
  description: name,
  parameters: { type: 'object', properties: {} },
});

describe('assistant retry & token helpers', () => {
  it('retries 429 (non-quota), 500, 502, 503, 504, 529 and skips 400, 401, 403, 404, and daily quota', () => {
    for (const status of [429, 500, 502, 503, 504, 529]) {
      expect(isRetryableStatus(status, 'rate limit exceeded')).toBe(true);
    }
    for (const status of [400, 401, 403, 404]) {
      expect(isRetryableStatus(status, 'error')).toBe(false);
    }
    expect(isRetryableStatus(429, 'exceeded your current quota for today')).toBe(false);
    expect(isDailyQuotaError('insufficient_quota')).toBe(true);
    expect(isDailyQuotaError('Daily limit reached')).toBe(true);
    expect(isDailyQuotaError('temporary rate limit')).toBe(false);
  });

  it('classifies failures and respects Retry-After and backoff bounds', () => {
    expect(isRetryableFailure({ status: 401, error: 'bad key' })).toBe(false);
    expect(isRetryableFailure({ status: 429, error: 'too many requests' })).toBe(true);
    expect(isRetryableFailure({ status: 429, error: 'daily quota exceeded' })).toBe(false);
    expect(isRetryableFailure({ status: 500, error: 'too long', code: 'context' })).toBe(false);
    expect(parseRetryAfterMs('3')).toBe(3000);
    expect(parseRetryAfterMs('999')).toBe(30_000);
    expect(parseRetryAfterMs('not-a-date')).toBeNull();
    expect(backoffDelayMs(0, null, 0.5)).toBe(1000);
    expect(backoffDelayMs(1, null, 0.5)).toBe(2000);
    expect(backoffDelayMs(0, 5000, 0.5)).toBe(5000);
  });

  it('redacts API keys and bearer tokens from copied error details', () => {
    const raw = 'Authorization: Bearer secret-token-123456 sk-proj-abcdefghijklmnop AIzaSyABCDEFGHIJKLMNOPQRSTUV ?api_key=mysecret';
    const cleaned = redactSecrets(raw, ['custom-secret-key']);
    expect(cleaned).not.toContain('secret-token-123456');
    expect(cleaned).not.toContain('sk-proj-abcdefghijklmnop');
    expect(cleaned).not.toContain('AIzaSyABCDEFGHIJKLMNOPQRSTUV');
    expect(cleaned).not.toContain('mysecret');
    const formatted = formatErrorDetails({
      provider: 'openai',
      model: 'gpt-4o',
      status: 401,
      error: 'Invalid key sk-1234567890abcdef',
    });
    expect(formatted).toContain('Provider: openai');
    expect(formatted).not.toContain('sk-1234567890abcdef');
  });

  it('filters tools to relevant subset for token reduction', () => {
    const all = [
      mkTool('search_pages'),
      mkTool('read_page'),
      mkTool('create_database'),
      mkTool('add_database_row'),
      mkTool('create_canvas'),
      mkTool('list_actions'),
      mkTool('run_action'),
      mkTool('web_search'),
    ];
    const plain = selectRelevantTools('summarize my Garden note', all).map((t) => t.name);
    expect(plain).toContain('read_page');
    expect(plain).not.toContain('add_database_row');
    expect(plain).not.toContain('list_actions');

    const db = selectRelevantTools('add a row to my Projects database', all).map((t) => t.name);
    expect(db).toContain('add_database_row');
    expect(db).toContain('create_database');
  });

  it('trims history without starting on an orphaned tool result', () => {
    const history = [
      { role: 'user', content: 'old 1' },
      { role: 'assistant', tool_calls: [{ id: 'c1' }] },
      { role: 'tool', tool_call_id: 'c1', content: 'result 1' },
      { role: 'assistant', content: 'done 1' },
      { role: 'user', content: 'recent' },
      { role: 'assistant', content: 'answer' },
    ];
    const trimmed = trimHistory(history, 4, 10_000) as Array<{ role: string }>;
    expect(trimmed[0]?.role).not.toBe('tool');
    expect(trimmed.at(-1)?.role).toBe('assistant');
  });
});
