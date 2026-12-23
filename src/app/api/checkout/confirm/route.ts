import { type NextRequest, NextResponse } from 'next/server';
import { fulfillCheckout } from '@/lib/fulfillment';

/**
 * Called by the booking-success page after Stripe redirects back.
 * Verifies the payment and records/sends the voucher (idempotent).
 */
export async function GET(request: NextRequest) {
  // Deploy previews can inherit production credentials; never use them for payments.
  if (process.env.TMF_NETLIFY_BUILD_CONTEXT && process.env.TMF_NETLIFY_BUILD_CONTEXT !== 'production') {
    return NextResponse.json({ error: 'payments_disabled_in_preview' }, { status: 503 });
  }
  const sessionId = request.nextUrl.searchParams.get('session_id');
  if (!sessionId) {
    return NextResponse.json({ error: 'missing_session_id' }, { status: 400 });
  }

  const result = await fulfillCheckout(sessionId);
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
