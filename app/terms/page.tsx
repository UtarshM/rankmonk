/*
 * LEGAL REVIEW REQUIRED BEFORE LAUNCH.
 * These Terms of Service are a good-faith draft based on how the product currently works.
 * They are NOT legal advice. A qualified lawyer must review them (governing law, liability caps,
 * refund/cancellation policy, consumer-protection and Razorpay merchant requirements) and fill in
 * every [bracketed placeholder] before this page goes live.
 */
import React from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/ui/Navbar';
import { Footer } from '@/components/ui/Footer';

type Section = { title: string; body: React.ReactNode };

const sections: Section[] = [
  {
    title: '1. Agreement to These Terms',
    body: (
      <p>
        These Terms of Service (&quot;Terms&quot;) are an agreement between you and [Company legal name], having its
        registered office at [Registered address] (&quot;Rank Monk&quot;, &quot;we&quot;, &quot;us&quot;). By creating an
        account or using the Rank Monk website or platform (the &quot;Service&quot;), you agree to these Terms and our{' '}
        <Link href="/privacy" className="underline">Privacy Policy</Link>. If you use the Service on behalf of an
        organisation, you confirm you are authorised to bind that organisation.
      </p>
    ),
  },
  {
    title: '2. Eligibility and Accounts',
    body: (
      <p>
        You must be at least 18 years old and able to form a binding contract. You agree to provide accurate account
        information, keep your password confidential, and notify us promptly of any unauthorised use. You are
        responsible for all activity under your account.
      </p>
    ),
  },
  {
    title: '3. The Service',
    body: (
      <p>
        Rank Monk crawls websites you connect, analyses search and AI-answer visibility, generates content using AI
        models, and can publish to channels you connect. Features may change over time. We may modify, suspend, or
        discontinue any part of the Service, and will give reasonable notice of material changes where practical.
      </p>
    ),
  },
  {
    title: '4. Your Websites and Connected Accounts',
    body: (
      <>
        <p>
          You may only connect websites, domains, and social or third-party accounts that you own or are authorised to
          manage. By connecting them, you authorise us to crawl, analyse, and (where you enable it) publish content to
          them on your behalf.
        </p>
        <p>
          Your use of connected platforms (such as Meta or Google) is also subject to those platforms&apos; own terms.
          You can revoke access at any time by disconnecting the integration.
        </p>
      </>
    ),
  },
  {
    title: '5. Subscriptions, Billing, and Payments',
    body: (
      <>
        <p>
          Paid plans, prices, and billing periods are shown on our <Link href="/pricing" className="underline">pricing page</Link>{' '}
          and at checkout. Payments are processed by Razorpay, and you agree to Razorpay&apos;s applicable terms. Prices
          are exclusive of applicable taxes (such as GST) unless stated otherwise.
        </p>
        <p>
          Subscriptions run for the billing period you select. You may cancel at any time; cancellation stops future
          renewals and takes effect at the end of the current paid period unless stated otherwise. Refunds are handled
          according to our refund policy: [Refund and cancellation policy — to be confirmed].
        </p>
        <p>
          If a payment fails or is reversed, we may suspend or downgrade your access until the outstanding amount is paid.
        </p>
      </>
    ),
  },
  {
    title: '6. Acceptable Use',
    body: (
      <>
        <p>You agree not to use the Service to:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Create or publish content that is illegal, defamatory, infringing, deceptive, hateful, or abusive.</li>
          <li>Crawl, analyse, or publish to websites or accounts you are not authorised to use.</li>
          <li>Engage in spam, search-engine manipulation that violates search engine guidelines, or impersonation.</li>
          <li>Interfere with, overload, reverse-engineer, or attempt to gain unauthorised access to the Service.</li>
          <li>Resell or provide the Service to third parties except as permitted by your plan.</li>
        </ul>
      </>
    ),
  },
  {
    title: '7. AI-Generated Content',
    body: (
      <p>
        The Service uses AI models (including models accessed through AWS Bedrock) to generate content. AI output can
        be inaccurate, incomplete, or similar to content generated for others. You are responsible for reviewing,
        editing, and approving content before it is published, and for ensuring it complies with applicable laws and
        platform policies. We do not guarantee any particular search ranking, traffic, citation, or business outcome.
      </p>
    ),
  },
  {
    title: '8. Intellectual Property',
    body: (
      <>
        <p>
          <strong>Your content.</strong> You retain ownership of your website content and of content generated for you
          through the Service, subject to payment of applicable fees. You grant us a limited licence to host, process,
          and display your content solely to provide the Service.
        </p>
        <p>
          <strong>Our platform.</strong> The Service, including its software, design, and branding, is owned by Rank Monk
          and its licensors. These Terms do not grant you any rights to our trademarks or software beyond using the
          Service as permitted.
        </p>
      </>
    ),
  },
  {
    title: '9. Third-Party Services',
    body: (
      <p>
        The Service relies on and integrates with third-party services (such as Razorpay, AWS, Meta, and Google). We are
        not responsible for the availability or conduct of third-party services, and their terms govern your use of them.
      </p>
    ),
  },
  {
    title: '10. Disclaimers',
    body: (
      <p>
        The Service is provided &quot;as is&quot; and &quot;as available&quot;. To the fullest extent permitted by law, we
        disclaim all warranties, express or implied, including merchantability, fitness for a particular purpose, and
        non-infringement. We do not warrant that the Service will be uninterrupted or error-free.
      </p>
    ),
  },
  {
    title: '11. Limitation of Liability',
    body: (
      <p>
        To the fullest extent permitted by law, Rank Monk will not be liable for any indirect, incidental, special,
        consequential, or punitive damages, or for loss of profits, revenue, data, or goodwill. Our total liability for
        any claim relating to the Service is limited to the amount you paid us in the [3/6/12] months before the claim arose.
      </p>
    ),
  },
  {
    title: '12. Indemnity',
    body: (
      <p>
        You agree to indemnify and hold Rank Monk harmless from claims, losses, and expenses arising from your content,
        your connected websites and accounts, or your breach of these Terms or applicable law.
      </p>
    ),
  },
  {
    title: '13. Suspension and Termination',
    body: (
      <p>
        You may stop using the Service and close your account at any time. We may suspend or terminate your access if you
        breach these Terms, fail to pay, or if required by law. On termination, your right to use the Service ends, and we
        handle your data as described in our Privacy Policy.
      </p>
    ),
  },
  {
    title: '14. Governing Law and Disputes',
    body: (
      <p>
        These Terms are governed by the laws of [India]. Courts at [City, State] will have exclusive jurisdiction over
        any disputes, subject to any mandatory rights you have under applicable consumer law.
      </p>
    ),
  },
  {
    title: '15. Changes to These Terms',
    body: (
      <p>
        We may update these Terms from time to time. If changes are material, we will notify you by email or in the app
        before they take effect. Continuing to use the Service after changes take effect means you accept the updated Terms.
      </p>
    ),
  },
  {
    title: '16. Contact',
    body: (
      <p>
        [Company legal name]<br />
        [Registered address]<br />
        Email: <a href="mailto:founder@rankmonk.in" className="underline">founder@rankmonk.in</a>
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#f8f3ec] text-[#2b1b12] flex flex-col font-sans">
      <Navbar />

      <main className="flex-1 py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 bg-[#fffcf7] border border-[#e4d6c6] rounded-2xl p-8 shadow-card">
          <h1 className="font-editorial text-3xl font-bold mb-4">Terms of Service</h1>
          <p className="text-xs text-[#6f5a4c] mb-6">Last updated: [Date]</p>

          <div className="space-y-4 text-sm text-[#2b1b12] leading-relaxed">
            <p>Please read these Terms carefully before using Rank Monk.</p>
            {sections.map((s) => (
              <section key={s.title} className="space-y-2">
                <h2 className="font-bold text-base pt-3">{s.title}</h2>
                {s.body}
              </section>
            ))}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
