import { NextResponse } from 'next/server';
import { publicUser, updateAccount } from '@/lib/accounts';
import { badRequest, errorResponse, rateLimit, readJson, requireUser } from '@/lib/guards';
import { isFreeCoupon, normalizeCoupon, razorpayApi, razorpayKeys, validPaymentSignature } from '@/lib/payments';
import { PLAN_CONFIG, type PlanTier } from '@/types';

/**
 * Activates a plan only after proof of payment:
 *  - paid: Razorpay's checkout signature must match, and the order fetched from Razorpay must be
 *    paid, for the expected amount, and created for this account and plan (see create-order notes);
 *  - free: the coupon must be in FREE_COUPON_CODES.
 */
export async function POST(req: Request) {
  try {
    const guard = await requireUser();
    if (guard.response) return guard.response;
    const user = guard.user;

    const limited = rateLimit(`verify:${user.email}`, 10, 60_000);
    if (limited) return limited;

    const body = await readJson(req);
    if (!body) return badRequest('Invalid request');
    const { plan } = body;
    if (typeof plan !== 'string' || !Object.hasOwn(PLAN_CONFIG, plan)) return badRequest('Unknown plan');
    const tier = plan as PlanTier;

    let changes: { paid: true; plan: PlanTier; payment_id: string; coupon_used: string | null };

    const coupon = normalizeCoupon(body.couponCode);
    if (coupon) {
      if (!isFreeCoupon(coupon)) return badRequest('Invalid coupon code.');
      changes = { paid: true, plan: tier, payment_id: `coupon_${coupon}`, coupon_used: coupon };
    } else {
      const keys = razorpayKeys();
      if (!keys) return NextResponse.json({ success: false, error: 'Payments are not set up yet.' }, { status: 503 });

      const orderId = String(body.razorpay_order_id || '');
      const paymentId = String(body.razorpay_payment_id || '');
      const signature = String(body.razorpay_signature || '');
      if (!orderId || !paymentId || !signature) return badRequest('Missing payment details');
      if (!validPaymentSignature(orderId, paymentId, signature, keys.keySecret)) {
        return badRequest('Payment could not be verified');
      }

      const order = await razorpayApi<{ status: string; amount: number; amount_paid: number; notes?: Record<string, string> }>(
        `/orders/${encodeURIComponent(orderId)}`,
        keys
      );
      const payment = await razorpayApi<{ status: string; amount: number; order_id: string }>(
        `/payments/${encodeURIComponent(paymentId)}`,
        keys
      );
      const expectedPaise = PLAN_CONFIG[tier].priceMonthly * 100;
      // The order turns "paid" once captured; right after checkout the payment may still be "authorized"
      const paymentOk = payment.order_id === orderId && ['captured', 'authorized'].includes(payment.status) && payment.amount >= expectedPaise;
      const orderOk = order.status === 'paid' && order.amount_paid >= expectedPaise;
      if (
        !(paymentOk || orderOk) ||
        order.amount < expectedPaise ||
        order.notes?.plan_id !== tier ||
        (order.notes?.user_email || '').toLowerCase() !== user.email
      ) {
        return badRequest('Payment could not be verified');
      }
      changes = { paid: true, plan: tier, payment_id: paymentId.slice(0, 100), coupon_used: null };
    }

    await updateAccount(user.email, changes);
    return NextResponse.json({ success: true, user: publicUser({ ...user, ...changes }) });
  } catch (err) {
    return errorResponse(err, 'Your plan could not be activated. Please contact support.');
  }
}
