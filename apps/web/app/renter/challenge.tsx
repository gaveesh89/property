'use client';
import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';

interface Widget {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: Widget;
  }
}
export function Challenge({
  action,
  onChange,
}: {
  action: string;
  onChange: (v: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const key = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  useEffect(() => {
    const api = window.turnstile;
    if (!api || !ready || !root.current || !key) return;
    const id = api.render(root.current, {
      sitekey: key,
      action,
      callback: onChange,
      'expired-callback': () => onChange(''),
      'error-callback': () => {
        onChange('');
        setFailed(true);
      },
    });
    return () => api.remove(id);
  }, [action, ready, key, onChange]);
  return (
    <>
      {key && (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          // Multiple widgets can mount while the shared script is loading.
          onLoad={() => setReady(true)}
          onReady={() => setReady(true)}
          onError={() => setFailed(true)}
        />
      )}
      <div ref={root} />
      {(!key || failed) && (
        <p role="status">
          {failed
            ? 'The security check could not load. Try again.'
            : 'Submission is closed until the preview security check is configured.'}
        </p>
      )}
    </>
  );
}
