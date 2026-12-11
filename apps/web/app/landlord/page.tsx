import Link from 'next/link';
import { PropertyJourney } from './journey';
export default function Page() {
  return (
    <>
      <PropertyJourney />
      <p className="article">
        <Link href="/landlord/compare">Try the keep or sell example</Link>
      </p>
    </>
  );
}
