export function isLocalEndpoint(baseUrl: string): boolean {
  try {
    const parsed = new URL(baseUrl);
    return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(parsed.hostname);
  } catch {
    return false;
  }
}

export function consentKey(providerId: string, baseUrl: string): string {
  try {
    const host = baseUrl ? new URL(baseUrl).hostname : providerId;
    return `${providerId}:${host}`;
  } catch {
    return providerId;
  }
}

export function dataPolicySummary(providerId: string, baseUrl: string): string {
  let host = providerId;
  try {
    if (baseUrl) host = new URL(baseUrl).hostname;
  } catch {
    host = providerId;
  }
  return `Your prompt and any note text you ask about will be sent to ${host}. Locked (encrypted) pages are never sent. Your API key is stored on this device per provider.`;
}
