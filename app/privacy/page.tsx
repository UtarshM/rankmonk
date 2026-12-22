/*
 * LEGAL REVIEW REQUIRED BEFORE LAUNCH.
 * This Privacy Policy is a good-faith draft written from how the product currently works
 * (account data, crawled website data, Razorpay, AWS Bedrock, Meta tokens, session cookie).
 * It is NOT legal advice. A qualified lawyer must review and adapt it (e.g. India DPDP Act 2023,
 * IT Act / SPDI Rules, GDPR/CCPA if you serve those users) and fill in every [bracketed placeholder]
 * before this page goes live.
 */
import React from 'react';
import { Navbar } from '@/components/ui/Navbar';
import { Footer } from '@/components/ui/Footer';

type Section = { title: string; body: React.ReactNode };

const sections: Section[] = [
  {
    title: '1. Who We Are',
    body: (
      <p>
        Rank Monk is operated by [Company legal name], having its registered office at [Registered address]
        (&quot;Rank Monk&quot;, &quot;we&quot;, &quot;us&quot;, or &quot;our&quot;). We are the data fiduciary / controller
        for the personal data described in this policy. You can reach us about privacy matters at{' '}
        <a href="mailto:founder@rankmonk.in" className="underline">founder@rankmonk.in</a>.
      </p>
    ),
  },
  {
    title: '2. Information We Collect',
    body: (
      <>
        <p><strong>Account information.</strong> When you sign up we collect your name, email address, phone number (if provided), and a password, which we store only in hashed form.</p>
        <p><strong>Website data.</strong> When you connect a domain, our crawler visits the public pages of that website and collects publicly available content such as page text, meta tags, headings, links, images, structured data, and brand elements (logos, colours, tone). We use this to build your brand profile, audits, and content.</p>
        <p><strong>Billing information.</strong> Payments are processed by Razorpay. We receive transaction details such as plan, amount, payment status, and order/payment identifiers. We do not receive or store your full card, UPI, or bank account details.</p>
        <p><strong>Connected account data.</strong> If you connect a social account (for example Meta / Facebook / Instagram) or another integration, we receive and store the access tokens and basic profile/page information needed to publish or read content on your behalf, limited to the permissions you grant.</p>
        <p><strong>Content you create.</strong> Articles, prompts, settings, and other material you create or upload in the platform.</p>
        <p><strong>Usage and technical data.</strong> Log data such as IP address, browser type, device information, pages visited, and timestamps, used for security, debugging, and service improvement.</p>
      </>
    ),
  },
  {
    title: '3. How We Use Your Information',
    body: (
      <ul className="list-disc pl-5 space-y-1">
        <li>To create and manage your account and authenticate you.</li>
        <li>To provide the service: crawling and auditing your site, generating content, tracking search and AI-answer visibility, and publishing to channels you connect.</li>
        <li>To process payments, issue invoices, and manage subscriptions.</li>
        <li>To communicate with you about your account, service updates, security notices, and support requests.</li>
        <li>To detect, prevent, and investigate fraud, abuse, and security incidents.</li>
        <li>To comply with legal obligations and enforce our Terms of Service.</li>
      </ul>
    ),
  },
  {
    title: '4. AI Processing',
    body: (
      <>
        <p>
          Rank Monk uses third-party AI models, including models provided through Amazon Web Services (AWS) Bedrock,
          to analyse website content and generate text and images. Relevant website data, prompts, and brand
          information are sent to these models to produce outputs for you.
        </p>
        <p>
          We do not use your data or generated content to train third-party public foundation models. Under AWS
          Bedrock&apos;s terms, inputs and outputs are not used to train the underlying models. AI-generated output
          may be inaccurate, and you are responsible for reviewing it before publishing.
        </p>
      </>
    ),
  },
  {
    title: '5. How We Share Information',
    body: (
      <>
        <p>We do not sell your personal data. We share it only with:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><strong>Service providers</strong> that process data on our behalf, such as cloud hosting and infrastructure providers, AWS (AI processing), Razorpay (payments), and email/communication providers.</li>
          <li><strong>Platforms you connect</strong>, such as Meta or Google, when you instruct us to publish or retrieve data.</li>
          <li><strong>Authorities or other parties</strong> where required by law, court order, or to protect the rights, property, or safety of Rank Monk, our users, or others.</li>
          <li><strong>A successor entity</strong> in connection with a merger, acquisition, or sale of assets, subject to this policy.</li>
        </ul>
        <p>Some of these providers may process data outside India. Where they do, we take reasonable steps to ensure appropriate safeguards.</p>
      </>
    ),
  },
  {
    title: '6. Cookies and Local Storage',
    body: (
      <p>
        We use a strictly necessary, HTTP-only session cookie (<code>rankmonk_session</code>) to keep you signed in
        securely. We also store some preferences and session details in your browser&apos;s local storage so the
        app works smoothly. We do not currently use third-party advertising cookies. If we add analytics or
        marketing cookies in the future, we will update this policy and, where required, ask for your consent.
      </p>
    ),
  },
  {
    title: '7. Data Retention',
    body: (
      <p>
        We keep account data for as long as your account is active. Crawled website data and generated content are
        kept while you use the service so we can show history and trends. If you close your account, we delete or
        anonymise your personal data within [X] days, except where we must retain certain records (for example
        payment and tax records) to meet legal obligations. Connected account tokens are deleted when you disconnect
        the integration or close your account.
      </p>
    ),
  },
  {
    title: '8. Security',
    body: (
      <p>
        We use reasonable technical and organisational measures to protect your data, including encrypted
        connections (HTTPS), hashed passwords, signed session cookies, and access controls. No method of
        transmission or storage is completely secure, and we cannot guarantee absolute security.
      </p>
    ),
  },
  {
    title: '9. Your Rights',
    body: (
      <>
        <p>Depending on where you live, you may have the right to:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Access the personal data we hold about you and obtain a copy.</li>
          <li>Correct inaccurate or incomplete data.</li>
          <li>Request deletion of your data.</li>
          <li>Withdraw consent where processing is based on consent (for example, disconnecting a social account).</li>
          <li>Nominate another person to exercise your rights in the event of death or incapacity, where applicable.</li>
          <li>Raise a grievance with us, and if unresolved, with the relevant data protection authority.</li>
        </ul>
        <p>To exercise any of these rights, email us at the address below. We may need to verify your identity first.</p>
      </>
    ),
  },
  {
    title: '10. Children',
    body: (
      <p>
        Rank Monk is a business service and is not intended for anyone under 18. We do not knowingly collect personal
        data from children. If you believe a child has provided us with data, please contact us and we will delete it.
      </p>
    ),
  },
  {
    title: '11. Changes to This Policy',
    body: (
      <p>
        We may update this policy from time to time. If we make material changes, we will notify you by email or in
        the app before the changes take effect. The &quot;Last updated&quot; date above shows when it was last revised.
      </p>
    ),
  },
  {
    title: '12. Contact and Grievance Officer',
    body: (
      <p>
        [Company legal name]<br />
        [Registered address]<br />
        Grievance Officer: [Name of Grievance Officer]<br />
        Email: <a href="mailto:founder@rankmonk.in" className="underline">founder@rankmonk.in</a>
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#f8f3ec] text-[#2b1b12] flex flex-col font-sans">
      <Navbar />

      <main className="flex-1 py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 bg-[#fffcf7] border border-[#e4d6c6] rounded-2xl p-8 shadow-card">
          <h1 className="font-editorial text-3xl font-bold mb-4">Privacy Policy</h1>
          <p className="text-xs text-[#6f5a4c] mb-6">Last updated: [Date]</p>

          <div className="space-y-4 text-sm text-[#2b1b12] leading-relaxed">
            <p>
              This Privacy Policy explains how Rank Monk collects, uses, shares, and protects your information when you
              use our website and autonomous search growth platform. By using Rank Monk, you agree to the practices
              described here.
            </p>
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
