import type { Metadata } from 'next';

const TITLE = 'Terms of Service';
const DESCRIPTION = 'The terms that govern your access to and use of the Rank Monk platform, subscriptions, and services.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: '/terms',
  },
  openGraph: {
    type: 'website',
    siteName: 'Rank Monk',
    url: '/terms',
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

export default function TermsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
