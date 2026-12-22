import type { Metadata } from 'next';

const TITLE = 'Rank Monk vs SEO Agencies';
const DESCRIPTION = 'See how Rank Monk’s autonomous growth engine compares with traditional SEO agencies and tools on cost, speed, content output, and AI search visibility.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: '/comparison',
  },
  openGraph: {
    type: 'website',
    siteName: 'Rank Monk',
    url: '/comparison',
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

export default function ComparisonLayout({ children }: { children: React.ReactNode }) {
  return children;
}
