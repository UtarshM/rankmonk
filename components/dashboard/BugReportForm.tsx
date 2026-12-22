'use client';

import React, { useState } from 'react';

const SUPPORT_EMAIL = 'founder@rankmonk.in';

const fieldClass =
  'w-full px-3 py-2.5 text-sm bg-[#f8f3ec] border border-[#e4d6c6] rounded-xl text-[#2b1b12] focus:outline-none focus:border-[#c5a059] focus:ring-2 focus:ring-[#c5a059]/30';

export function BugReportForm({ email, domain }: { email?: string; domain?: string }) {
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('sending');
    try {
      const res = await fetch('/api/bug-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, details, email, domain })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setTitle('');
      setDetails('');
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-[#fffcf7] border border-[#e4d6c6] rounded-2xl p-6 shadow-card space-y-4"
    >
      <div>
        <h3 className="font-editorial text-lg font-bold text-[#2b1b12]">Report a Bug</h3>
        <p className="text-xs text-[#6f5a4c]">
          Tell us what went wrong. We include your account email, domain and browser version.
        </p>
      </div>

      <div className="space-y-1">
        <label htmlFor="bug-title" className="text-xs font-bold text-[#2b1b12]">What went wrong?</label>
        <input
          id="bug-title"
          required
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={fieldClass}
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="bug-details" className="text-xs font-bold text-[#2b1b12]">
          What were you doing, and what did you expect?
        </label>
        <textarea
          id="bug-details"
          required
          rows={4}
          maxLength={4000}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          className={fieldClass}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={status === 'sending'}
          className="px-5 py-2.5 bg-[#2b1b12] hover:bg-[#3b2519] text-[#fffcf7] rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
        >
          {status === 'sending' ? 'Sending...' : 'Send report'}
        </button>
        <p role="status" className="m-0 text-xs font-semibold">
          {status === 'sent' && <span className="text-[#4c6640]">Thanks, your report was saved.</span>}
          {status === 'error' && (
            <span className="text-red-700">
              Your report was not saved. Try again, or email{' '}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="underline">{SUPPORT_EMAIL}</a>.
            </span>
          )}
        </p>
      </div>
    </form>
  );
}
