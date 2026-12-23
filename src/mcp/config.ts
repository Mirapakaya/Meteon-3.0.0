// Configuration and feature-gate helper for Meteon MCP.
// Reads persistent MCP state from Meteon's app data or environment variables.

import { readFile } from 'node:fs/promises';
import path from 'node:path';

export async function isMcpConfigEnabled(customVaultPath?: string): Promise<boolean> {
  // Explicit environment variable override takes top priority
  if (process.env.METEON_MCP_ENABLED !== undefined) {
    return process.env.METEON_MCP_ENABLED === '1' || process.env.METEON_MCP_ENABLED === 'true';
  }

  // Default to enabled during automated unit test suites when not explicitly overridden
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) {
    return true;
  }

  // Check Meteon's global app data (UserData / mcp.json)
  const appData =
    process.env.APPDATA ||
    (process.platform === 'darwin'
      ? path.join(process.env.HOME ?? '', 'Library', 'Application Support')
      : path.join(process.env.HOME ?? '', '.config'));

  if (appData) {
    const configPath = path.join(appData, 'Meteon', 'mcp.json');
    try {
      const raw = await readFile(configPath, 'utf8');
      const parsed = JSON.parse(raw) as { enabled?: boolean };
      if (typeof parsed.enabled === 'boolean') {
        return parsed.enabled;
      }
    } catch {
      // not found or not created yet
    }
  }

  // Optional vault-level override: <vault>/.meteon/mcp.json
  if (customVaultPath) {
    try {
      const vaultConfig = path.join(customVaultPath, '.meteon', 'mcp.json');
      const raw = await readFile(vaultConfig, 'utf8');
      const parsed = JSON.parse(raw) as { enabled?: boolean };
      if (typeof parsed.enabled === 'boolean') {
        return parsed.enabled;
      }
    } catch {
      // not found
    }
  }

  return false;
}
