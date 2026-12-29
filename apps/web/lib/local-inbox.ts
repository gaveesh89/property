const localWeb = 'http://127.0.0.1:3000';
const worker = 'http://127.0.0.1:8787';
const mailbox = worker + '/cdn-cgi/local/explorer/api/local/email/sending';

type Message = {
  to: string[];
  worker: string;
  subject: string;
  messageId: string;
  text?: string;
};

async function read<T>(url: string) {
  const result = await fetch(url, {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(1800),
  });
  if (!result.ok) throw Error();
  return ((await result.json()) as { result: T }).result;
}

// This is only called after a successful signed request. Never accept a
// mailbox URL, message ID or correlation value supplied by the browser.
export async function localInbox(
  req: Request,
  action: string,
  email: string,
  nonce: string
) {
  if (
    process.env.LOCAL_SYNTHETIC_PREVIEW !== 'true' ||
    process.env.RENTER_PREVIEW !== 'true' ||
    process.env.VERCEL ||
    process.env.WORKER_ORIGIN !== worker ||
    req.headers.get('origin') !== localWeb ||
    req.headers.get('host') !== '127.0.0.1:3000' ||
    ![localWeb, 'http://localhost:3000'].includes(new URL(req.url).origin) ||
    !email.endsWith('@example.com') ||
    !['renter', 'landlord', 'access', 'founder_login'].includes(action)
  )
    return null;
  const founder = action === 'founder_login';
  const subject = founder
    ? 'Sign in to the Stay & Own founder dashboard'
    : action === 'access'
      ? 'Manage your Stay & Own details'
      : 'Verify your Stay & Own email';
  const matches = (m: Message) =>
    m.worker === 'stay-own-api-local' &&
    m.to.length === 1 &&
    m.to[0] === email &&
    m.subject === subject;
  try {
    const items = await read<Message[]>(mailbox);
    for (const item of items.filter(matches).slice(0, 2)) {
      const msg = await read<Message>(
        mailbox + '?email_id=' + encodeURIComponent(item.messageId)
      );
      if (
        !matches(msg) ||
        !msg.text?.trimEnd().endsWith('\nLocal request ' + nonce)
      )
        continue;
      const prefix = localWeb + (founder ? '/admin#' : '/verify#');
      const token = msg.text
        .split(/\r?\n/)
        .find((line) => line.startsWith(prefix))
        ?.slice(prefix.length);
      if (token && /^[a-f0-9]{64}$/.test(token)) {
        return Response.json(
          { email, token },
          {
            status: 202,
            headers: {
              'Cache-Control': 'private, no-store',
              'X-Local-Inbox': '1',
            },
          }
        );
      }
    }
  } catch {
    // Keep normal email delivery usable if the local explorer is unavailable.
  }
  return null;
}
