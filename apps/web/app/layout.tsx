import type { Metadata } from 'next';
import localFont from 'next/font/local';
import Link from 'next/link';
import './site.css';

const outfit = localFont({
  src: [
    { path: '../fonts/outfit-300.woff2', weight: '300' },
    { path: '../fonts/outfit-400.woff2', weight: '400' },
    { path: '../fonts/outfit-600.woff2', weight: '600' }
  ], variable: '--heading'
});
const inter = localFont({
  src: [
    { path: '../fonts/inter-400.woff2', weight: '400' },
    { path: '../fonts/inter-500.woff2', weight: '500' },
    { path: '../fonts/inter-600.woff2', weight: '600' }
  ], variable: '--body'
});
const mono = localFont({ src: '../fonts/ibm-plex-mono-400.woff2', variable: '--mono' });

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'Stay & Own', template: '%s | Stay & Own' },
  robots: { index: false, follow: false }
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-GB" className={`${outfit.variable} ${inter.variable} ${mono.variable}`}>
    <body><a className="skip" href="#main">Skip to content</a>
      <header><div className="wrap top">
        <Link href="/" className="wordmark">Stay <span>&amp; Own</span></Link>
        <span className="location">London pilot</span>
      </div></header>
      <main id="main" tabIndex={-1} className="wrap">{children}</main>
      <footer><nav className="wrap" aria-label="Footer">
        <Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link>
        <Link href="/how-we-earn">How we earn</Link><Link href="/contact">Contact</Link>
      </nav></footer>
    </body>
  </html>;
}
