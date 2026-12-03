import { notFound } from 'next/navigation';
import Policy from '@/views/Policy';
import { policies } from '@/data/policies';

export const dynamicParams = false;
export const generateStaticParams = () => policies.map(p => ({ slug: p.slug }));

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const p = policies.find(x => x.slug === slug);
  return { title: p ? `${p.title} · SKR Sivabhagya` : 'SKR Sivabhagya' };
}

export default async function PolicyRoute({ params }) {
  const { slug } = await params;
  if (!policies.some(p => p.slug === slug)) notFound();
  return <Policy slug={slug} />;
}
