// Only available across a client-side transition in this tab. No URL or browser storage.
let pending: { session: string; until: number } | undefined;
export function offerHandoff(session?: string) {
  pending = session
    ? { session, until: Date.now() + 30 * 60 * 1000 }
    : undefined;
}
export function takeHandoff() {
  const value = pending;
  pending = undefined;
  return value && value.until > Date.now() ? value.session : undefined;
}
