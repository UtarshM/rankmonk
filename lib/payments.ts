import { createHmac, timingSafeEqual } from 'crypto';

/** Razorpay keys, or null when payments are not configured. Never falls back to a built-in key. */
export function razorpayKeys() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  return keyId && keySecret ? { keyId, keySecret } : null;
}

/**
 * 100%-off codes, set as a comma-separated list in FREE_COUPON_CODES (empty by default).
 * Kept out of the source so they can be changed or turned off without a deploy.
 */
export function isFreeCoupon(code: unknown): boolean {
  if (typeof code !== 'string' || !code.trim()) return false;
  const allowed = (process.env.FREE_COUPON_CODES || '')
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
  return allowed.includes(code.trim().toUpperCase());
}

export const normalizeCoupon = (code: unknown) => (typeof code === 'string' ? code.trim().toUpperCase().slice(0, 40) : '');

/** Razorpay's checkout signature: HMAC-SHA256 of "order_id|payment_id" with the key secret. */
export function validPaymentSignature(orderId: string, paymentId: string, signature: string, keySecret: string) {
  const expected = createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  const given = Buffer.from(String(signature), 'utf8');
  const want = Buffer.from(expected, 'utf8');
  return given.length === want.length && timingSafeEqual(given, want);
}

export async function razorpayApi<T = any>(path: string, keys: { keyId: string; keySecret: string }, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${keys.keyId}:${keys.keySecret}`).toString('base64'),
      'Content-Type': 'application/json',
      ...(init.headers || {})
    },
    signal: AbortSignal.timeout(10000)
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.description || `Razorpay request failed (${res.status})`);
  return json as T;
}
