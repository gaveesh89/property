import { Register } from './register';
import Link from 'next/link';
import { RenterJourney } from './journey';

export const metadata = { title: 'For renters' };

const routes = [
  [
    'current',
    'Buy the home I rent',
    'Compare costs or register your interest privately.',
  ],
  [
    'rent_to_buy',
    'Rent now, buy later',
    'Tell us where you’d rent and when you might want to buy.',
  ],
  [
    'new_build',
    'Buy a new-build home',
    'Register for future opportunities. The pilot has no available new builds yet.',
  ],
];

function Choice({
  href,
  title,
  children,
}: {
  href: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Link className="renter-choice" href={href}>
      <div>
        <strong>{title}</strong>
        <span>{children}</span>
      </div>
      <span aria-hidden="true">→</span>
    </Link>
  );
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ route?: string; from?: string; next?: string }>;
}) {
  const { route, from, next } = await searchParams;
  if (route === 'help')
    return (
      <Register
        helpOnly
        entry={from === 'comparison' ? 'comparison' : 'direct'}
      />
    );
  if (route === 'buy_current')
    return (
      <Register
        entry={from === 'comparison' ? 'comparison' : 'direct'}
        next={next === 'checks' || next === 'help' ? next : undefined}
      />
    );
  if (route === 'rent_to_buy' || route === 'new_build')
    return <RenterJourney key={route} start={route} />;
  if (route === 'current')
    return (
      <article className="article renter-start">
        <Link className="back" href="/renter">
          ← All routes
        </Link>
        <h1>Buy the home I rent</h1>
        <p>
          Your landlord will only hear from us if you ask us to contact them.
        </p>
        <Choice href="/renter/estimate" title="See what buying could cost">
          Compare rent, upfront cash and monthly ownership costs privately. No
          sign-up needed.
        </Choice>
        <Choice
          href="/renter?route=buy_current"
          title="I’d consider buying this home"
        >
          Save your interest with your postcode and timing, even if you’re happy
          renting for now.
        </Choice>
        <p>
          <Link href="/renter?route=buy_current&next=checks">
            Keep me informed about this home
          </Link>{' '}
          · <Link href="/renter?route=help">Get help</Link>
        </p>
        <p>
          Already registered?{' '}
          <Link href="/manage">Manage a private check or ask for help</Link>.
        </p>
      </article>
    );
  return (
    <article className="article renter-start">
      <h1>
        What if you could own <span>the home you already rent?</span>
      </h1>
      <p>
        Explore the costs privately or tell us what you’re looking for. It’s
        free throughout the pilot.
      </p>
      <h2>Which route to owning a home would you like to explore?</h2>
      {routes.map(([key, title, description]) => (
        <Choice key={key} href={'/renter?route=' + key} title={title}>
          {description}
        </Choice>
      ))}
      <details>
        <summary>I’m not sure yet. Help me understand my options.</summary>
        <h3>Stay in your home</h3>
        <p>
          If you like your flat, you can compare costs now. A sale needs a
          willing owner. You decide whether to involve them.
        </p>
        <h3>Rent first</h3>
        <p>
          You might rent here or move somewhere else and discuss buying after an
          agreed period. Each owner sets the timing and how the price would be
          decided. A sale depends on those terms.
        </p>
        <h3>Look for a new build</h3>
        <p>
          If you’d like a newly built home, tell us where and when you’d move.
          For now we’re gathering interest.
        </p>
        <Link href="/renter/estimate">Try a private cost comparison</Link>
      </details>
      <Link className="back" href="/manage">
        Return to my saved interests
      </Link>
    </article>
  );
}
