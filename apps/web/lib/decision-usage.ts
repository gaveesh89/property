import type { usage } from '@stay-own/shared/manage';

export function recordUsage(event: typeof usage._output) {
  void fetch('/api/usage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
    keepalive: true,
  }).catch(() => {});
}
