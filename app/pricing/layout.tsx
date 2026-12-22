import type { Metadata } from 'next';

const TITLE = 'Plans & Pricing';
const DESCRIPTION = 'Simple Rank Monk plans for autonomous organic growth. Compare Starter, Growth, and Scale tiers and pick the pace that fits your brand.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: '/pricing',
  },
  openGraph: {
    type: 'website',
    siteName: 'Rank Monk',
    url: '/pricing',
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

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
