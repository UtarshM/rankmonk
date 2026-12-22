import Link from 'next/link';
import { Navbar } from '@/components/ui/Navbar';
import { Footer } from '@/components/ui/Footer';

// Meta Business Suite's Planner (content calendar). Meta asks the user to sign in if needed.
const META_BUSINESS_SUITE_URL = 'https://business.facebook.com/latest/content_calendar';

const STEPS = [
  {
    icon: '✍️',
    title: 'Create your post in Rank Monk',
    body: 'Write captions and design branded images in Social Media and Media Studio, using your brand colours and voice.'
  },
  {
    icon: '🗓️',
    title: 'Schedule in Meta Business Suite',
    body: 'Copy the caption, download the image, then paste them into Meta Business Suite and pick a date and time.'
  },
  {
    icon: '📈',
    title: 'Review in Meta Business Suite',
    body: 'See every scheduled and published post, edit timings and check results in the Meta Business Suite calendar.'
  }
];

export default function SocialSchedulerPage() {
  return (
    <div className="min-h-screen bg-[#f8f3ec] text-[#2b1b12] flex flex-col font-sans">
      <Navbar />

      <main className="flex-1 py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#c5a059] mb-3">Facebook &amp; Instagram</p>
            <h1 className="font-editorial text-4xl sm:text-5xl font-bold tracking-tight text-[#2b1b12] mb-4">
              Social Media Scheduler
            </h1>
            <p className="text-sm text-[#6f5a4c] leading-relaxed">
              Plan your posts ahead of time. Create them in Rank Monk, then schedule and manage them alongside the rest of your
              Facebook and Instagram content in Meta Business Suite.
            </p>
          </div>

          <div className="bg-[#fffcf7] border-2 border-[#c5a059] rounded-2xl p-8 shadow-editorial text-center mb-12">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#fdfaf2] border border-[#c5a059]/30 flex items-center justify-center text-xl mb-4">
              📅
            </div>
            <h2 className="font-editorial text-2xl font-bold text-[#2b1b12] mb-2">Open Meta Business Suite</h2>
            <p className="text-xs text-[#6f5a4c] leading-relaxed max-w-md mx-auto mb-6">
              Go to the Planner in Meta Business Suite to schedule posts for your Facebook Page and Instagram account. It opens in
              a new tab; sign in with the Facebook account that manages your Page.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <a
                href={META_BUSINESS_SUITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-6 py-3.5 bg-[#2b1b12] hover:bg-[#3b2519] text-[#fffcf7] rounded-xl text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 transition-all"
              >
                <span>Go to Meta Business Suite</span>
                <span aria-hidden="true">↗</span>
                <span className="sr-only">(opens in a new tab)</span>
              </a>
              <Link
                href="/dashboard"
                className="px-6 py-3.5 bg-[#f1e8dc] hover:bg-[#e9dccb] text-[#2b1b12] border border-[#e4d6c6] rounded-xl text-sm font-semibold inline-flex items-center justify-center transition-all"
              >
                Create a post in Rank Monk
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {STEPS.map((step, i) => (
              <div key={step.title} className="bg-[#fffcf7] border border-[#e4d6c6] rounded-2xl p-6 shadow-card">
                <div className="flex items-center gap-3 mb-3">
                  <span className="w-9 h-9 rounded-xl bg-[#f1e8dc] border border-[#e4d6c6] flex items-center justify-center text-lg">
                    {step.icon}
                  </span>
                  <span className="text-[11px] font-semibold text-[#c5a059]">Step {i + 1}</span>
                </div>
                <h3 className="font-editorial text-lg font-bold text-[#2b1b12] mb-2">{step.title}</h3>
                <p className="text-xs text-[#6f5a4c] leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
