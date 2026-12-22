import type { Metadata } from 'next';

const TITLE = 'Features — Autonomous SEO, AEO & GEO Engine';
const DESCRIPTION = 'Explore Rank Monk features: autonomous site crawling, brand DNA extraction, AI-written authoritative content, self-healing technical SEO, and AI answer-engine citation tracking.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: '/features',
  },
  openGraph: {
    type: 'website',
    siteName: 'Rank Monk',
    url: '/features',
    title: `${TITLE} | Rank Monk`,
    description: DESCRIPTION,
    images: [{ url: '/assets/rank-monk-logo-horizontal.png', alt: 'Rank Monk' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Rank Monk`,
    description: DESCRIPTION,
    images: ['/assets/rank-monk-logo-horizontal.png'],
  },
};

export default function FeaturesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
