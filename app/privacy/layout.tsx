import type { Metadata } from 'next';

const TITLE = 'Privacy Policy';
const DESCRIPTION = 'How Rank Monk collects, uses, stores, and protects your personal data and website data.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: '/privacy',
  },
  openGraph: {
    type: 'website',
    siteName: 'Rank Monk',
    url: '/privacy',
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

export default function PrivacyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
