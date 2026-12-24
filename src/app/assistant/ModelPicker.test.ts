import { describe, expect, it } from 'vitest';
import { filterModels } from './ModelPicker';
import type { AssistantModelMeta } from '../platform/desktop';

const SAMPLE: AssistantModelMeta[] = [
  { id: 'open/free-chat:free', free: true, tools: true, contextLength: 128_000 },
  { id: 'pro/vision-model', free: false, vision: true, tools: true, contextLength: 200_000 },
  { id: 'reason/r1', free: null, reasoning: true, contextLength: 64_000 },
  { id: 'local/llama', local: true, contextLength: 32_000 },
];

describe('ModelPicker filterModels', () => {
  it('shows Free only when provider explicitly confirms free === true', () => {
    expect(filterModels(SAMPLE, '', 'free', []).map((m) => m.id)).toEqual(['open/free-chat:free']);
    expect(filterModels(SAMPLE, '', 'paid', []).map((m) => m.id)).toEqual(['pro/vision-model']);
  });

  it('filters by tools, vision, reasoning, long context, local, and favourites', () => {
    expect(filterModels(SAMPLE, '', 'tools', [])).toHaveLength(2);
    expect(filterModels(SAMPLE, '', 'vision', []).map((m) => m.id)).toEqual(['pro/vision-model']);
    expect(filterModels(SAMPLE, '', 'reasoning', []).map((m) => m.id)).toEqual(['reason/r1']);
    expect(filterModels(SAMPLE, '', 'long', [])).toHaveLength(2);
    expect(filterModels(SAMPLE, '', 'local', []).map((m) => m.id)).toEqual(['local/llama']);
    expect(filterModels(SAMPLE, '', 'favorites', ['reason/r1']).map((m) => m.id)).toEqual(['reason/r1']);
  });

  it('filters by search query', () => {
    expect(filterModels(SAMPLE, 'vision', 'all', []).map((m) => m.id)).toEqual(['pro/vision-model']);
  });
});
