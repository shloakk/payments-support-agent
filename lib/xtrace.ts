import { MemoryClient } from '@xtraceai/memory';
import { config } from './config';

let _client: MemoryClient | null = null;

export function getMemoryClient(): MemoryClient {
  if (!_client) {
    _client = new MemoryClient({
      apiKey: config.xtraceApiKey,
      orgId: config.xtraceOrgId,
    });
  }
  return _client;
}

// Named export kept for backwards compat — resolved lazily via getter
export const memoryClient: MemoryClient = new Proxy({} as MemoryClient, {
  get(_target, prop) {
    return (getMemoryClient() as unknown as Record<string | symbol, unknown>)[prop];
  },
});
