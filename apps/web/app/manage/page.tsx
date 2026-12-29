import Link from 'next/link';
export default function Page() {
  return (
    <article className="article">
      <h1>Manage your details</h1>
      <p>
        Editing and withdrawal will open in a later preview. This preview is for
        made-up details only.
      </p>
      <Link href="/">Back to home</Link>
    </article>
  );
}
