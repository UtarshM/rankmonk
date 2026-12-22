'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { storeUser } from '@/lib/clientSession';
import { BACKLINK_OUTREACH_LABEL, PLAN_CONFIG, PLAN_MONTHS, formatINR, type PlanLimits, type PlanTier } from '@/types';

interface PlanTableProps {
  /** Runs after a plan is activated. Defaults to opening the dashboard. */
  onSuccess?: () => void;
}

const TIERS = Object.keys(PLAN_CONFIG) as PlanTier[];

interface Cell {
  value: string;
  note?: string;
  muted?: boolean;
}

const ROWS: { label: string; note?: string; benefit: string; cell: (p: PlanLimits) => Cell }[] = [
  {
    label: 'Humanized articles',
    note: `over ${PLAN_MONTHS} months`,
    benefit: 'More articles, faster growth in visibility',
    cell: (p) => ({ value: String(p.articles), note: p.articleFocus })
  },
  {
    label: 'AI image generation',
    note: `over ${PLAN_MONTHS} months`,
    benefit: 'On-brand visuals for articles and social posts',
    cell: (p) => ({ value: String(p.images) })
  },
  {
    label: 'Social media scheduler',
    note: 'Instagram, Facebook · via Meta Business Suite',
    benefit: 'Plan posts ahead and stay active',
    cell: () => ({ value: '✓' })
  },
  {
    label: 'AI engines tracked',
    benefit: 'More engines, more answers you show up in',
    cell: (p) => ({ value: String(p.engines), note: p.engineNames })
  },
  {
    label: 'Prompts tracked / month',
    benefit: 'More prompts, wider coverage of what buyers ask',
    cell: (p) => ({ value: String(p.promptsPerMonth) })
  },
  {
    label: 'Content on cited domains',
    note: 'Quora, Reddit, Medium',
    benefit: 'Mentions on the sites AI already quotes',
    cell: (p) => (p.citedDomainContent ? { value: '✓' } : { value: 'Analysis only', muted: true })
  },
  {
    label: 'Website audit + fixes',
    note: 'AEO + SEO',
    benefit: 'Clears what blocks crawlers from reading you',
    cell: (p) =>
      p.websiteAudit
        ? { value: p.websiteAudit }
        : { value: 'Not included', note: 'focus on publishing content', muted: true }
  },
  {
    label: 'Backlink outreach',
    note: 'Not live yet',
    benefit: 'Higher authority, everything ranks and gets cited faster',
    cell: () => ({ value: BACKLINK_OUTREACH_LABEL, muted: true })
  },
  {
    label: 'Visibility reporting',
    benefit: 'See what is moving sooner, and act on it',
    cell: (p) => ({ value: p.reporting })
  }
];

function CellValue({ cell }: { cell: Cell }) {
  return (
    <>
      <span className={cell.muted ? 'text-[#6f5a4c]' : 'font-bold text-[#2b1b12]'}>
        {cell.value === '✓' ? (
          <>
            <span aria-hidden="true" className="text-[#5d7a4f] text-base">✓</span>
            <span className="sr-only">Included</span>
          </>
        ) : (
          cell.value
        )}
      </span>
      {cell.note && <span className="block text-xs text-[#6f5a4c]">{cell.note}</span>}
    </>
  );
}

export function PlanTable({ onSuccess }: PlanTableProps) {
  const router = useRouter();
  const [loadingTier, setLoadingTier] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [isDiscountActive, setIsDiscountActive] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [showCouponInput, setShowCouponInput] = useState(false);

  useEffect(() => {
    try {
      const rawUser = localStorage.getItem('rankmonk_user') || localStorage.getItem('rankmonk_active_user_v3');
      if (rawUser) {
        setUser(JSON.parse(rawUser));
      }
    } catch (e) {}

    // Load Razorpay checkout script if not present
    if (!document.getElementById('razorpay-checkout-script')) {
      const script = document.createElement('script');
      script.id = 'razorpay-checkout-script';
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  const handleApplyCoupon = (manualCode?: string) => {
    const code = (manualCode || couponInput).trim().toUpperCase();
    if (!code) {
      setCouponError('Please enter a coupon code.');
      return;
    }

    // Don't show a discount until the server has accepted the code (checked when a plan is chosen)
    setAppliedCoupon(code);
    setIsDiscountActive(false);
    setCouponError('');
    setCouponInput(code);
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon('');
    setIsDiscountActive(false);
    setCouponInput('');
    setCouponError('');
  };

  const finish = () => {
    if (onSuccess) onSuccess();
    else router.push('/dashboard');
  };

  /** Records the plan on the signed-in account */
  const activatePlan = async (tier: PlanTier, proof: Record<string, string>) => {
    const res = await fetch('/api/checkout/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: tier, ...proof })
    });
    const json = await res.json();
    if (!res.ok || !json.success) throw new Error(json.error || 'Your plan could not be activated.');
    storeUser(json.user);
    setUser(json.user);
  };

  const handleSelectPlan = async (tier: PlanTier) => {
    setLoadingTier(tier);

    try {
      const res = await fetch('/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: tier,
          couponCode: appliedCoupon
        })
      });

      if (res.status === 401) {
        // The plan is attached to an account, so sign in before paying
        router.push(user ? '/login' : '/signup');
        return;
      }

      const json = await res.json();
      if (!res.ok || !json.success) {
        if (appliedCoupon && res.status === 400) {
          handleRemoveCoupon();
          setCouponError(json.error || 'Invalid coupon code.');
          return;
        }
        throw new Error(json.error || 'Failed to initialize payment order');
      }

      const orderData = json.data;

      // Handle 100% Free Activation (Bypass Razorpay for ₹0 orders)
      if (json.isFree) {
        await activatePlan(tier, { couponCode: appliedCoupon });

        alert(`🎉 100% Discount Applied!\n\nYour account has been upgraded to ${PLAN_CONFIG[tier].name} Plan for ₹0.`);
        finish();
        return;
      }

      // Handle Razorpay Checkout
      if (typeof window !== 'undefined' && (window as any).Razorpay) {
        const options = {
          key: orderData.keyId,
          amount: orderData.amount,
          currency: 'INR',
          name: 'Rank Monk',
          description: `${PLAN_CONFIG[tier].name} Plan (Monthly, 6-month plan)`,
          image: '/assets/rank-monk-icon.png',
          order_id: orderData.orderId,
          handler: async function (response: any) {
            const paymentId = response.razorpay_payment_id;
            try {
              await activatePlan(tier, {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature
              });
              alert(`✓ Payment Successful (${formatINR(orderData.amountINR)})!\n\nYour account has been upgraded to ${PLAN_CONFIG[tier].name} Plan.`);
              finish();
            } catch (err) {
              alert(`Your payment went through, but the plan was not activated. Email founder@rankmonk.in with payment ID ${paymentId}.`);
            }
          },
          prefill: {
            name: user ? user.name : '',
            email: user ? user.email : '',
            contact: user ? user.phone : ''
          },
          theme: {
            color: '#c5a059'
          }
        };

        const rzp = new (window as any).Razorpay(options);
        rzp.open();
      } else {
        throw new Error('The payment window could not load. Turn off any ad blocker, refresh and try again.');
      }
    } catch (err) {
      alert((err as Error).message || 'Checkout failed');
    } finally {
      setLoadingTier(null);
    }
  };

  const renderPlanHeader = (tier: PlanTier) => {
    const plan = PLAN_CONFIG[tier];
    const featured = tier === 'scale';
    return (
      <div
        className={`relative h-full rounded-t-2xl px-4 pt-6 pb-5 text-center ${
          featured ? 'bg-[#3b2519] text-[#fbf6ef]' : 'bg-[#f1e8dc] text-[#2b1b12]'
        }`}
      >
        {featured && (
          <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#c5a059] px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest text-[#1b120c]">
            Best value
          </span>
        )}
        <div className="text-base font-bold">{plan.name}</div>
        <div className="my-1 font-editorial text-3xl font-bold">
          {isDiscountActive && (
            <s className="mr-2 text-sm font-normal opacity-70">{formatINR(plan.priceMonthly)}</s>
          )}
          {formatINR(isDiscountActive ? 0 : plan.priceMonthly)}
        </div>
        <div className={`text-xs font-normal ${featured ? 'text-[#d7c4b2]' : 'text-[#6f5a4c]'}`}>
          per month · {PLAN_MONTHS}-month plan
        </div>
      </div>
    );
  };

  const renderChooseButton = (tier: PlanTier) => (
    <button
      type="button"
      onClick={() => handleSelectPlan(tier)}
      disabled={loadingTier !== null}
      style={{ border: `1px solid ${tier === 'scale' ? '#c5a059' : '#2b1b12'}` }}
      className={`w-full rounded-xl px-3 py-3 text-sm font-bold transition-colors cursor-pointer disabled:opacity-60 ${
        tier === 'scale'
          ? 'bg-[#c5a059] text-[#1b120c] hover:bg-[#b38e47]'
          : 'text-[#2b1b12] hover:bg-[#f1e8dc]'
      }`}
    >
      {loadingTier === tier
        ? 'Preparing checkout...'
        : `${isDiscountActive ? 'Unlock' : 'Choose'} ${PLAN_CONFIG[tier].name}`}
    </button>
  );

  return (
    <div>
      <div style={{ maxWidth: '420px', margin: '0 auto 28px' }}>
        {appliedCoupon ? (
          <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: '14px', padding: '12px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: 'var(--shadow)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '1.1rem' }}>🏷️</span>
              <div>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink)' }}>
                  Coupon <strong style={{ color: 'var(--success)' }}>{appliedCoupon}</strong> entered
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                  Choose a plan to apply it. Valid codes unlock the plan with no payment.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRemoveCoupon}
              style={{ fontSize: '0.8rem', color: 'var(--muted)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline', fontWeight: 600 }}
            >
              Remove
            </button>
          </div>
        ) : showCouponInput ? (
          <div style={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: '14px', padding: '12px 16px', boxShadow: 'var(--shadow)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="text"
                placeholder="Enter promo code"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                style={{ flex: 1, padding: '9px 12px', background: 'var(--bg-alt)', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '0.84rem', color: 'var(--ink)', textTransform: 'uppercase', fontWeight: 700, outline: 'none' }}
              />
              <button
                type="button"
                onClick={() => handleApplyCoupon()}
                className="btn btn-primary btn-sm"
                style={{ padding: '9px 16px', fontSize: '0.82rem', fontWeight: 700 }}
              >
                Apply
              </button>
              <button
                type="button"
                onClick={() => { setShowCouponInput(false); setCouponError(''); }}
                style={{ background: 'none', border: 'none', color: 'var(--muted)', fontSize: '0.85rem', cursor: 'pointer', padding: '4px' }}
                title="Close"
              >
                ✕
              </button>
            </div>

            {couponError && (
              <div style={{ color: '#dc2626', fontSize: '0.78rem', marginTop: '8px', fontWeight: 600 }}>
                {couponError}
              </div>
            )}
          </div>
        ) : (
          <div style={{ textAlign: 'center' }}>
            <button
              type="button"
              onClick={() => setShowCouponInput(true)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--muted)',
                fontSize: '0.84rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                textDecoration: 'underline'
              }}
            >
              <span>Have a promo code?</span>
            </button>
          </div>
        )}
      </div>

      {/* Desktop: side-by-side comparison */}
      <table className="hidden md:table w-full table-fixed border-separate border-spacing-x-1 border-spacing-y-0 text-sm">
        <caption className="sr-only">Rank Monk plans compared</caption>
        <thead>
          <tr>
            <td className="w-[28%]" />
            {TIERS.map((tier) => (
              <th key={tier} scope="col" className="p-0 align-bottom">
                {renderPlanHeader(tier)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="border-b border-[#e4d6c6] py-3 pr-3 text-left font-normal">
                <span className="block font-bold text-[#2b1b12]">{row.label}</span>
                {row.note && <span className="block text-xs text-[#6f5a4c]">{row.note}</span>}
                <span className="block text-xs font-semibold text-[#805a16]">{row.benefit}</span>
              </th>
              {TIERS.map((tier) => (
                <td
                  key={tier}
                  className={`border-b border-[#e4d6c6] px-3 py-3 text-center align-middle ${
                    tier === 'scale' ? 'bg-[#f8f0e2]' : ''
                  }`}
                >
                  <CellValue cell={row.cell(PLAN_CONFIG[tier])} />
                </td>
              ))}
            </tr>
          ))}
          <tr>
            <td />
            {TIERS.map((tier) => (
              <td key={tier} className={`px-3 py-4 ${tier === 'scale' ? 'bg-[#f8f0e2]' : ''}`}>
                {renderChooseButton(tier)}
              </td>
            ))}
          </tr>
        </tbody>
      </table>

      {/* Mobile: one card per plan */}
      <div className="space-y-8 pt-3 md:hidden">
        {TIERS.map((tier) => (
          <section
            key={tier}
            aria-label={`${PLAN_CONFIG[tier].name} plan`}
            className="rounded-2xl border border-[#e4d6c6] bg-[#fffcf7]"
          >
            {renderPlanHeader(tier)}
            <dl className="px-4 text-sm">
              {ROWS.map((row) => (
                <div key={row.label} className="flex justify-between gap-4 border-b border-[#e4d6c6] py-3">
                  <dt className="font-semibold text-[#2b1b12]">
                    {row.label}
                    {row.note && <span className="block text-xs font-normal text-[#6f5a4c]">{row.note}</span>}
                  </dt>
                  <dd className="m-0 max-w-[50%] text-right">
                    <CellValue cell={row.cell(PLAN_CONFIG[tier])} />
                  </dd>
                </div>
              ))}
            </dl>
            <div className="p-4">{renderChooseButton(tier)}</div>
          </section>
        ))}
      </div>

      <p className="mt-6 rounded-2xl border-l-4 border-[#c5a059] bg-[#3b2519] px-5 py-4 text-sm text-[#d7c4b2]">
        <strong className="text-[#fbf6ef]">Every month you wait, AI keeps recommending someone else.</strong>{' '}
        Every plan includes the full Rank Monk engine. We win only when you win.
      </p>
    </div>
  );
}
