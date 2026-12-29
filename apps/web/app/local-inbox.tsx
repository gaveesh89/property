'use client';
import { useState, useEffect, useRef } from 'react';

type Letter = { email: string; token: string };
export function useLocalInbox() {
  const [letter, setLetter] = useState<Letter>();
  async function receive(res: Response) {
    if (
      location.origin !== 'http://127.0.0.1:3000' ||
      res.headers.get('X-Local-Inbox') !== '1'
    )
      return false;
    const message = await res.json().catch(() => null);
    if (!message || !/^[a-f0-9]{64}$/.test(message.token)) return false;
    setLetter(message);
    return true;
  }
  return { letter, receive, clear: () => setLetter(undefined) };
}

export function LocalInbox({
  letter,
  founder,
  access = false,
}: {
  letter: Letter;
  founder?: (token: string) => void;
  access?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <article className="article journey">
      <p className="status">Local testing inbox · Simulated email</p>
      <h1 tabIndex={-1} ref={heading}>
        Your email is ready
      </h1>
      <section className="panel local-letter">
        <h2>
          {founder
            ? 'Sign in to the founder dashboard'
            : access
              ? 'Manage your Stay & Own details'
              : 'Verify your Stay & Own email'}
        </h2>
        <p>
          For <strong>{letter.email}</strong>
        </p>
        <p>
          On the next screen, select{' '}
          <strong>{founder ? 'Sign in' : 'Verify my email'}</strong>. This link
          lasts {founder || access ? '30 minutes' : '24 hours'}.
        </p>
        <button
          type="button"
          onClick={() =>
            founder
              ? founder(letter.token)
              : location.replace('/verify#' + letter.token)
          }
        >
          {founder ? 'Open sign-in email' : 'Open verification email'}
        </button>
      </section>
      <p>No email was sent outside this computer.</p>
    </article>
  );
}
