import Link from 'next/link';
export default function Page() {
  return (
    <article className="article">
      <h1>Check your email</h1>
      <p>
        Open the verification link and select Verify my email to confirm your
        choices. The link lasts 24 hours.
      </p>
      <Link href="/renter">Start again</Link>
    </article>
  );
}
