import Link from 'next/link';

export default function Home() {
  return <>
    <section className="hero">
      <h1>Would you buy the home you rent? <span>Would you sell to the person living there?</span></h1>
      <p>Renters can register interest in buying their current home, renting with a possible route to purchase, or buying a new build. Landlords can tell us where they would consider a sale and on what terms.</p>
      <div className="doors">
        <Link href="/renter">I&apos;m a renter <span aria-hidden="true">→</span></Link>
        <Link href="/landlord">I&apos;m a landlord <span aria-hidden="true">→</span></Link>
      </div>
    </section>
    <section className="explain">
      <h2>How it works</h2>
      <dl>
        <div><dt>Choose what interests you</dt><dd>Renters choose what they would consider. Landlords describe one home at a time.</dd></div>
        <div><dt>Keep control of your details</dt><dd>Your landlord will only hear from us if you ask us to contact them.</dd></div>
        <div><dt>Decide in your own time</dt><dd>Registering does not commit you to selling. You can change or withdraw your answers at any time.</dd></div>
      </dl>
    </section>
  </>;
}
