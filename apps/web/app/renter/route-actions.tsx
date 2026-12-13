'use client';
import Link from 'next/link';
import { useState } from 'react';
import { shortLabels, type Route } from '@stay-own/shared/renter';

export function RouteActions({
  first,
  routes,
  managed = false,
}: {
  managed?: boolean;
  first: Route;
  routes: Route[];
}) {
  const [choice, setChoice] = useState<Route>(first);
  return (
    <section aria-label="Your next action">
      {routes.length > 1 && (
        <label className="entry">
          Explore a selected route
          <select
            value={choice}
            onChange={(e) => setChoice(e.target.value as Route)}
          >
            {[first, ...routes.filter((r) => r !== first)].map((r) => (
              <option key={r} value={r}>
                {shortLabels[r]}
              </option>
            ))}
          </select>
        </label>
      )}
      {choice === 'buy_current' ? (
        <>
          <h2>Buying the home you rent</h2>
          <p>
            <Link
              href={managed ? '/renter/estimate#managed' : '/renter/estimate'}
            >
              Estimate the cost of owning my home
            </Link>
          </p>
          <p>
            You can also{' '}
            <Link href="/manage">
              manage your private address check or ask for help
            </Link>
            , or share the neutral{' '}
            <Link href="/landlord">landlord registration link</Link> yourself.
          </p>
        </>
      ) : (
        <>
          <h2>
            {choice === 'new_build'
              ? 'Your new-build interest'
              : 'Renting with a possible future purchase'}
          </h2>
          <p>
            No home is available for this yet. You can manage your preferences
            and simulated updates on your dashboard.
          </p>
          {choice === 'rent_to_buy' && (
            <p>
              A specific proposal needs a willing owner, a home and proposed
              terms. If your interest includes your current home, you can
              request a private address check in your preferences.
            </p>
          )}
        </>
      )}
    </section>
  );
}
