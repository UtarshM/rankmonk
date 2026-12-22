import type { Metadata } from 'next';

const TITLE = 'Social Media Scheduler';
const DESCRIPTION =
  'Plan and schedule Facebook and Instagram posts. Write and design posts in Rank Monk, then schedule them from Rank Monk or in Meta Business Suite.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/social-scheduler' },
  openGraph: {
    type: 'website',
    siteName: 'Rank Monk',
    url: '/social-scheduler',
    title: `${TITLE} | Rank Monk`,
    description: DESCRIPTION,
    images: [{ url: '/assets/rank-monk-logo-horizontal.png', alt: 'Rank Monk' }]
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | Rank Monk`,
    description: DESCRIPTION,
    images: ['/assets/rank-monk-logo-horizontal.png']
  }
};

export default function SocialSchedulerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
