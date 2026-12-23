import { type NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { getStripe } from '@/lib/stripe';
import { fulfillCheckout } from '@/lib/fulfillment';

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';

export async function POST(request: NextRequest) {
  // Deploy previews can inherit production credentials; never use them for payments.
  if (process.env.TMF_NETLIFY_BUILD_CONTEXT && process.env.TMF_NETLIFY_BUILD_CONTEXT !== 'production') {
    return NextResponse.json({ error: 'payments_disabled_in_preview' }, { status: 503 });
  }
  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json({ error: 'stripe_not_configured' }, { status: 503 });
  }

  const body = await request.text();
  const signature = request.headers.get('stripe-signature');

  if (!signature || !webhookSecret) {
    return NextResponse.json({ error: 'No signature' }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (err) {
    console.error('Webhook signature verification failed:', err);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  switch (event.type) {
    case 'checkout.session.async_payment_succeeded':
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      const result = await fulfillCheckout(session.id);
      if (result.status === 'error' || result.status === 'not_configured' || result.needsRetry) {
        console.error('Checkout requires fulfilment retry/reconciliation');
        return NextResponse.json({ error: 'fulfilment_pending' }, { status: 503 });
      }
      console.log('Checkout handled:', result.status);
      break;
    }
    case 'payment_intent.payment_failed': {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      console.log('❌ Payment failed:', paymentIntent.id);
      break;
    }
    default:
      console.log(`Unhandled event type: ${event.type}`);
  }

  return NextResponse.json({ received: true });
}
