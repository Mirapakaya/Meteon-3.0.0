// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { pluginFilePath } from './index';

describe('files in a plugin folder', () => {
  it('are named from inside it', () => {
    expect(pluginFilePath('demo', 'words.txt')).toBe('.meteon/plugins/demo/words.txt');
    expect(pluginFilePath('demo', 'data\\list.json')).toBe('.meteon/plugins/demo/data/list.json');
  });

  it('never reach out of it', () => {
    for (const name of ['', '../other/main.js', 'data/../../x', '/etc/passwd', 'C:/x', 'a//b', './a'])
      expect(pluginFilePath('demo', name)).toBeNull();
  });
});
