import Link from 'next/link';
import { notFound } from 'next/navigation';
import { proof, timings } from '@stay-own/shared/renter';
import { labels, type Terms, type OfferRoute } from '@stay-own/shared/landlord';
import { signedPost } from '../../../lib/check-public-form';
export const dynamic = 'force-dynamic';
function Details({ t }: { t: Terms }) {
  if (t.route === 'sell')
    return (
      <p>
        Sale window: {timings[t.window]}. {t.indicativePrice!==undefined && <>Indicative sale price: £{t.indicativePrice.toLocaleString('en-GB')}. </>}
        {t.sitting &&
          ' Would consider the sitting tenant as buyer: ' + t.sitting + '.'}
      </p>
    );
  if (t.route === 'sell_to_tenant') {
    const c = t.concession;
    if (c.stance !== 'offer')
      return (
        <p>
          {c.stance === 'open_to_discuss'
            ? 'Open to discussing a concession.'
            : 'Would seek the intended price.'}
          {c.stance==='intended_price' && c.indicativePrice!==undefined && <> Indicative price: £{c.indicativePrice.toLocaleString('en-GB')}.</>}
          {c.stance==='intended_price' && c.window && <> Sale window: {timings[c.window]}.</>}
        </p>
      );
    return (
      <p>
        Proposed concession:{' '}
        {c.unit === 'amount' ? '£' + c.value : c.value + '%'} against{' '}
        {c.basis === 'asking_price'
          ? 'an asking price'
          : 'an independent valuation'}{' '}
        of £{c.figure}. By {c.until}, the tenant would need to{' '}
        {
          {
            express_interest: 'express interest',
            agree_price: 'agree a price',
            complete_purchase: 'complete the purchase',
          }[c.action]
        }
        .
      </p>
    );
  }
  return (
    <>
      <p>
        {t.sale === 'decides_later'
          ? 'Landlord willing to discuss a future sale'
          : 'The landlord intends to sell if the proposed terms are met.'}
      </p>
      <p>
        A {t.tenant} tenant could ask to buy after {t.months} months. Time
        already lived here {t.prior === 'yes' ? 'counts' : 'does not count'}.
        Proposed time to decide: {t.decisionMonths} months.
      </p>
      <p>
        Price:{' '}
        {
          {
            agreed_now: 'agreed now',
            to_discuss: 'to discuss',
            valuation_at_time: 'valuation at the time',
          }[t.price]
        }
        . If the tenant does not buy:{' '}
        {t.after === 'discuss' ? 'discuss the next step' : 'continue renting'}.
      </p>
    </>
  );
}
export default async function Page({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!proof.safeParse(token).success || process.env.RENTER_PREVIEW !== 'true')
    notFound();
  const res = await signedPost(
    '/v1/invite',
    JSON.stringify({ proof: token, nonce: crypto.randomUUID() })
  );
  if (res.status === 404) notFound();
  if (!res.ok) throw Error('Invitation unavailable');
  const data = (await res.json()) as {
    type: string;
    street: string;
    district: string;
    routes: { route: OfferRoute; terms: Terms | null }[];
  };
  return (
    <article className="article">
      <h1>Private invitation</h1>
      <p>
        The person who shared this link says they would consider the following
        for this home. This is not a formal offer. You don&apos;t have to reply,
        and they won&apos;t be told whether you opened this page or registered.
      </p>
      <h2>
        {data.type} · {data.street}, {data.district}
      </h2>
      <p>We have not yet verified ownership of this property.</p>
      {data.routes.map((o) => (
        <section key={o.route}>
          <h3>{labels[o.route]}</h3>
          {o.terms ? (
            <Details t={o.terms} />
          ) : (
            <p>Terms have yet to be added.</p>
          )}
        </section>
      ))}
      <Link href="/renter" rel="noreferrer">
        Register your own interest
      </Link>
    </article>
  );
}
