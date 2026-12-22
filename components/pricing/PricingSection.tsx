import React from 'react';
import { PlanTable } from '@/components/pricing/PlanTable';

export function PricingSection() {
  return (
    <section className="section" id="pricing-section">
      <div className="container">
        <div className="section-header">
          <span className="eyebrow">Predictable Pricing</span>
          <h2>Pick your pace. Three simple plans.</h2>
          <p className="lead" style={{ margin: '0 auto' }}>
            Humanized articles, social posts, SEO audits and AI visibility tracking on one 6-month plan.
          </p>
        </div>

        <PlanTable />

        <div style={{ textAlign: 'center', marginTop: '36px' }}>
          <p style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
            Need enterprise custom domain limits or agency multi-seats?{' '}
            <a href="https://calendly.com/utkarshmakwana31/demo-for-rankmonk" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ink)', fontWeight: 700, textDecoration: 'underline' }}>
              Book an Executive Demo →
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
