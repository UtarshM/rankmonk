import type { Metadata } from 'next';

const TITLE = 'Free E-E-A-T Analyzer — Audit Your Website';
const DESCRIPTION = 'Run a free E-E-A-T audit of your website. Grade Experience, Expertise, Authoritativeness, and Trustworthiness signals and get a generative search readiness roadmap.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: '/eeat-analyzer',
  },
  openGraph: {
    type: 'website',
    siteName: 'Rank Monk',
    url: '/eeat-analyzer',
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

export default function EeatAnalyzerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
