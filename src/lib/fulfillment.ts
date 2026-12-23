import { getStripe } from './stripe';
import {
  type Voucher,
  type Lead,
  saveLead,
  readVoucherRecord,
  createVoucherRecord,
  findLegacyVouchersBySession,
  markBookingPaid,
  getTicketEvent,
} from './store';
import type { TicketBooking } from './tickets';
import {
  sendGiftVoucherEmail,
  sendAfternoonTeaVoucherEmail,
  sendBusinessNotificationEmail,
  sendEventTicketEmail,
} from './email';

import { fulfillPaidVoucher, makeVoucherDependencies, type EmailState } from './voucher-fulfillment';

export interface FulfillResult {
  status: 'paid' | 'unpaid' | 'not_configured' | 'error';
  voucher?: Voucher;
  booking?: TicketBooking;
  alreadyFulfilled?: boolean;
  type?: string;
  error?: string;
  customerEmailStatus?: EmailState;
  needsRetry?: boolean;
}

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || 'https://themerryfiddlers.co.uk';

/**
 * Verifies a Stripe Checkout session is paid, then records the voucher,
 * sends the customer voucher email + a business notification, and stores a
 * lead. Safe to call multiple times for the same session (idempotent).
 */
export async function fulfillCheckout(sessionId: string): Promise<FulfillResult> {
  const stripe = getStripe();
  if (!stripe) return { status: 'not_configured' };

  let session: Awaited<ReturnType<typeof stripe.checkout.sessions.retrieve>>;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch {
    return { status: 'error', error: 'session_not_found' };
  }

  if (session.payment_status !== 'paid') {
    return { status: 'unpaid' };
  }

  const md = (session.metadata || {}) as Record<string, string>;
  const now = new Date().toISOString();
  const amountTotal = (session.amount_total ?? 0) / 100;
  const paymentRef =
    typeof session.payment_intent === 'string' ? session.payment_intent : undefined;

  if (md.type === 'gift-voucher' || md.type === 'afternoon-tea') {
    try {
      return await fulfillPaidVoucher(session, makeVoucherDependencies({
        read: readVoucherRecord,
        create: createVoucherRecord,
        legacy: findLegacyVouchersBySession,
      }, sendVoucherNotification));
    } catch {
      console.error('Paid voucher fulfilment needs retry');
      return { status: 'error', error: 'voucher_fulfilment_retry' };
    }
  }

  if (md.type === 'event-ticket') {
    const ref = md.bookingRef;
    if (!ref) return { status: 'error', error: 'missing_booking_ref' };

    const result = await markBookingPaid(ref, {
      amount: amountTotal,
      paymentRef,
      sessionId,
    });
    if (!result) {
      console.error('event-ticket: booking not found for ref', ref);
      return { status: 'error', error: 'booking_not_found' };
    }

    const { booking, alreadyPaid } = result;

    // Only fire the side-effects on the first paid transition (idempotent).
    if (!alreadyPaid) {
      const event = await getTicketEvent(booking.eventId);

      await sendEventTicketEmail({ event, booking, siteUrl: SITE_URL }).catch(
        (e) => console.error('event ticket email error', e)
      );

      await sendBusinessNotificationEmail({
        subject: `New Ticket Booking - ${event.name} (${booking.quantity} ${booking.quantity === 1 ? 'ticket' : 'tickets'}) - ${booking.ref}`,
        heading: `Ticket Booking · ${event.name}`,
        replyTo: booking.purchaserEmail,
        rows: [
          { label: 'Reference', value: booking.ref },
          { label: 'Tickets', value: String(booking.quantity) },
          { label: 'Amount', value: `GBP ${booking.amount.toFixed(2)}` },
          {
            label: 'Lead booker',
            value: `${booking.purchaserName} (${booking.purchaserEmail}, ${booking.purchaserPhone})`,
          },
          { label: 'Attendees', value: booking.attendees.join(', ') || '-' },
          { label: 'Preferred area', value: booking.viewingAreaLabel },
          { label: 'Accessibility', value: booking.accessibilityNote || '-' },
          { label: 'Booking notes', value: booking.bookingNotes || '-' },
        ],
      }).catch((e) => console.error('business notify error', e));

      await saveLead(
        buildLead({
          source: 'event-ticket-purchase',
          fullName: booking.purchaserName || 'Ticket Customer',
          email: booking.purchaserEmail || 'unknown@unknown',
          eventType: event.name,
          message: `Booked ${booking.quantity} ticket(s) for ${event.name}. Ref: ${booking.ref}. Area: ${booking.viewingAreaLabel}.`,
          now,
        })
      );
    }

    return { status: 'paid', booking, type: 'event-ticket' };
  }

  return { status: 'error', error: 'unknown_type' };
}


// Both notifications use a stable key and the canonical voucher payload.
// No fallback sender for idempotent sends: changing the payload on an ambiguous
// error could defeat deduplication. Provider acceptance is not inbox delivery.
async function sendVoucherNotification(v: Voucher, target: 'customer' | 'business', idempotencyKey: string) {
  const gift = v.type === 'gift-voucher';
  const to = gift ? v.recipientEmail || v.purchaserEmail : v.purchaserEmail;
  const result = target === 'customer' ? (
    !to ? null : gift ? await sendGiftVoucherEmail({
      recipientName: v.recipientName || 'Friend', recipientEmail: to,
      purchaserName: v.purchaserName || 'A friend', voucherAmount: v.amount,
      giftMessage: v.giftMessage, voucherCode: v.code, idempotencyKey,
    }) : await sendAfternoonTeaVoucherEmail({
      customerName: v.purchaserName || 'Guest', customerEmail: to,
      quantity: String(v.quantity), addProsecco: String(v.addProsecco),
      specialRequests: v.specialRequests, voucherCode: v.code, idempotencyKey,
    })
  ) : await sendBusinessNotificationEmail({
    subject: gift ? `New Gift Voucher Sold - GBP ${v.amount.toFixed(2)}` : `New Afternoon Tea Voucher Sold - GBP ${v.amount.toFixed(2)}`,
    heading: gift ? 'Gift Voucher Purchased' : 'Afternoon Tea Purchased',
    replyTo: v.purchaserEmail, idempotencyKey,
    rows: [
      { label: gift ? 'Amount' : 'Total Paid', value: `GBP ${v.amount.toFixed(2)}` },
      { label: 'Voucher Code', value: v.code },
      ...(gift ? [
        { label: 'Purchaser', value: `${v.purchaserName || '-'} (${v.purchaserEmail || '-'})` },
        { label: 'Recipient', value: `${v.recipientName || '-'} (${v.recipientEmail || 'download/print'})` },
        { label: 'Message', value: v.giftMessage || '-' },
      ] : [
        { label: 'Guests', value: String(v.quantity) },
        { label: 'Prosecco', value: v.addProsecco ? 'Yes' : 'No' },
        { label: 'Customer', value: `${v.purchaserName || '-'} (${v.purchaserEmail || '-'})` },
        { label: 'Requests', value: v.specialRequests || '-' },
      ]),
    ],
  });
  if (!result?.success) return null;
  const data = result.data as { id?: string } | null;
  return data?.id ? { providerId: data.id } : null;
}

function buildLead(args: {
  source: string;
  fullName: string;
  email: string;
  eventType: string;
  message: string;
  now: string;
}): Lead {
  return {
    id: `lead_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    fullName: args.fullName,
    email: args.email,
    eventType: args.eventType,
    message: args.message,
    source: args.source,
    status: 'new',
    createdAt: args.now,
  };
}
