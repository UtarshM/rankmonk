import { NextResponse } from 'next/server';
import { badRequest, errorResponse, rateLimit, readJson, requireUser } from '@/lib/guards';
import { isFreeCoupon, normalizeCoupon, razorpayApi, razorpayKeys } from '@/lib/payments';
import { PLAN_CONFIG, type PlanTier } from '@/types';

export async function POST(req: Request) {
  try {
    const guard = await requireUser();
    if (guard.response) return guard.response;
    const { email } = guard.user;

    const limited = rateLimit(`order:${email}`, 10, 60_000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid request');
    const plan = typeof body.plan === 'string' ? body.plan : 'grow';
    if (!Object.hasOwn(PLAN_CONFIG, plan)) return badRequest('Unknown plan');
    const tier = plan as PlanTier;
    const planInfo = PLAN_CONFIG[tier];

    const coupon = normalizeCoupon(body.couponCode);
    if (coupon) {
      if (!isFreeCoupon(coupon)) return badRequest('Invalid coupon code.');
      // Free activation is checked again (and applied) by /api/checkout/verify
      return NextResponse.json({
        success: true,
        isFree: true,
        data: { amount: 0, amountINR: 0, currency: 'INR', plan: tier, couponCode: coupon }
      });
    }

    const keys = razorpayKeys();
    if (!keys) {
      return NextResponse.json(
        { success: false, error: 'Payments are not set up yet. Please contact us to activate your plan.' },
        { status: 503 }
      );
    }

    const amountINR = planInfo.priceMonthly;
    const order = await razorpayApi<{ id: string }>('/orders', keys, {
      method: 'POST',
      body: JSON.stringify({
        amount: amountINR * 100,
        currency: 'INR',
        receipt: `rcpt_${tier}_${Date.now()}`,
        notes: { plan_id: tier, plan_name: planInfo.name, user_email: email }
      })
    });

    return NextResponse.json({
      success: true,
      data: {
        orderId: order.id,
        amount: amountINR * 100,
        amountINR,
        currency: 'INR',
        keyId: keys.keyId,
        plan: tier,
        email
      }
    });
  } catch (err) {
    return errorResponse(err, 'Could not start checkout. Please try again.');
  }
}
