import type { Metadata } from 'next';

const TITLE = 'Dashboard';
const DESCRIPTION = 'Your Rank Monk growth console.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: '/dashboard',
  },
  openGraph: {
    type: 'website',
    siteName: 'Rank Monk',
    url: '/dashboard',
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
  robots: {
    index: false,
    follow: false,
  },
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
