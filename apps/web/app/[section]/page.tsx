import Link from 'next/link';
import { notFound } from 'next/navigation';
import { sections } from '../content';

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(sections).map(section => ({ section }));
}

type Props = { params: Promise<{ section: string }> };

async function readPage({ params }: Props) {
  const { section } = await params;
  if (!Object.hasOwn(sections, section)) notFound();
  return sections[section as keyof typeof sections];
}
export async function generateMetadata(props: Props) {
  return { title: (await readPage(props)).title };
}
export default async function InformationPage(props: Props) {
  const page = await readPage(props);
  return <article className="article">
    {'draft' in page && <p className="status">Draft for review</p>}
    <h1>{page.title}</h1>
    {page.paragraphs.map(text => <p key={text}>{text}</p>)}
    <Link className="back" href="/">Back to home</Link>
  </article>;
}
