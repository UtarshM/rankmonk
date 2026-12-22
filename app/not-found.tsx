import type { Metadata } from 'next';
import Link from 'next/link';
import { Navbar } from '@/components/ui/Navbar';
import { Footer } from '@/components/ui/Footer';

export const metadata: Metadata = {
  title: 'Page Not Found',
  description: 'The page you are looking for does not exist or has moved.',
  alternates: { canonical: null },
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#f8f3ec] text-[#2b1b12] flex flex-col font-sans">
      <Navbar />

      <main className="flex-1 flex items-center justify-center py-20 px-4">
        <div className="max-w-xl w-full text-center bg-[#fffcf7] border border-[#e4d6c6] rounded-2xl p-10 shadow-card">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-[#8a5b13] mb-3">Error 404</p>
          <h1 className="font-editorial text-4xl sm:text-5xl font-bold tracking-tight text-[#2b1b12] mb-4">
            This path leads nowhere
          </h1>
          <p className="text-sm text-[#6f5a4c] leading-relaxed mb-8">
            The page you were looking for doesn&apos;t exist or has moved. Let&apos;s get you back on the path.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 bg-[#2b1b12] hover:bg-[#3b2519] text-[#fffcf7] px-5 py-3 rounded-xl text-sm font-semibold shadow-sm transition-all"
            >
              <span>Back to Home</span>
              <span>→</span>
            </Link>
            <Link
              href="/contact"
              className="inline-flex items-center justify-center px-5 py-3 rounded-xl border border-[#e4d6c6] hover:bg-[#f8f3ec] text-[#2b1b12] text-sm font-semibold transition-all"
            >
              Contact Us
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
