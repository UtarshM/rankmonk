import type { Metadata } from 'next';
import './globals.css';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://rankmonk.in';
const DEFAULT_TITLE = 'Rank Monk — The Zen OS for Autonomous Organic Growth & AEO';
const DEFAULT_DESCRIPTION =
  'Autonomous organic growth engine that crawls your site, extracts your brand DNA, writes authoritative content, and secures citations on Google, ChatGPT, and Perplexity.';
const OG_IMAGE = '/assets/rank-monk-logo-horizontal.png';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: '%s | Rank Monk',
  },
  description: DEFAULT_DESCRIPTION,
  applicationName: 'Rank Monk',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    siteName: 'Rank Monk',
    url: '/',
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [{ url: OG_IMAGE, alt: 'Rank Monk' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [OG_IMAGE],
  },
  icons: {
    icon: '/assets/favicon.png',
    apple: '/assets/rank-monk-icon.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-theme="light" className="scroll-smooth" data-scroll-behavior="smooth">
      <body className="antialiased min-h-screen">
        {children}
      </body>
    </html>
  );
}
