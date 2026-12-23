import { createHash, randomBytes } from 'node:crypto';
import type { Lead, Voucher } from './store';

export type EmailState = 'accepted' | 'pending' | 'not_requested' | 'unknown';
type Target = 'customer' | 'business';
type Collection = 'voucher-sessions' | 'vouchers' | 'leads' | 'voucher-email-attempts' | 'voucher-email-receipts';
type Receipt = { providerId: string; acceptedAt: string };
type Attempt = { startedAt: string };
type PaidVoucher = {
  id: string;
  payment_status: string;
  amount_total?: number | null;
  currency?: string | null;
  customer_email?: string | null;
  customer_details?: { email?: string | null } | null;
  payment_intent?: string | object | null;
  metadata?: Record<string, string> | null;
};
type Dependencies = {
  read<T>(collection: Collection, key: string): Promise<T | null>;
  create<T>(collection: Collection, key: string, value: T): Promise<boolean>;
  legacy(sessionId: string): Promise<Voucher[]>;
  send(voucher: Voucher, target: Target, idempotencyKey: string): Promise<{ providerId: string } | null>;
  now(): Date;
  randomCode(): string;
};

export type VoucherOutcome = {
  status: 'paid' | 'unpaid' | 'error';
  voucher?: Voucher;
  type?: string;
  alreadyFulfilled?: boolean;
  customerEmailStatus?: EmailState;
  needsRetry?: boolean;
  error?: string;
};

export function makeVoucherDependencies(
  persistence: Pick<Dependencies, 'read' | 'create' | 'legacy'>,
  send: Dependencies['send']
): Dependencies {
  return {
    ...persistence, send, now: () => new Date(),
    randomCode: () => randomBytes(12).toString('hex').toUpperCase(),
  };
}

function makeVoucher(session: PaidVoucher, deps: Dependencies): Voucher {
  const metadata = session.metadata || {};
  const amount = (session.amount_total || 0) / 100;
  const gift = metadata.type === 'gift-voucher';
  const code = gift ? `GIFT${amount}-${deps.randomCode()}` : `AFTTEA-${deps.randomCode()}`;
  const customerEmail = session.customer_email || session.customer_details?.email || undefined;
  const common = {
    code, amount, status: 'unredeemed' as const, createdAt: deps.now().toISOString(),
    sessionId: session.id,
    paymentRef: typeof session.payment_intent === 'string' ? session.payment_intent : undefined,
  };
  return gift ? {
    ...common, type: 'gift-voucher',
    purchaserName: metadata.purchaserName || undefined,
    purchaserEmail: metadata.purchaserEmail || customerEmail,
    recipientName: metadata.recipientName || undefined,
    recipientEmail: metadata.recipientEmail || undefined,
    giftMessage: metadata.giftMessage || undefined,
  } : {
    ...common, type: 'afternoon-tea',
    purchaserName: metadata.customerName || undefined,
    purchaserEmail: metadata.customerEmail || customerEmail,
    quantity: Number(metadata.quantity) || 1,
    addProsecco: metadata.addProsecco === 'true',
    specialRequests: metadata.specialRequests || undefined,
  };
}

function buildLead(v: Voucher, id: string): Lead {
  const gift = v.type === 'gift-voucher';
  return {
    id: `voucher_${id}`,
    fullName: v.purchaserName || (gift ? 'Gift Voucher Customer' : 'Afternoon Tea Customer'),
    email: v.purchaserEmail || (gift ? v.recipientEmail : undefined) || 'unknown@unknown',
    eventType: gift ? 'Gift Voucher' : 'Afternoon Tea',
    message: gift
      ? `Bought a GBP ${v.amount.toFixed(2)} gift voucher for ${v.recipientName || 'someone'}. Code: ${v.code}`
      : `Afternoon tea for ${v.quantity}${v.addProsecco ? ' with Prosecco' : ''}. Code: ${v.code}`,
    source: gift ? 'gift-voucher-purchase' : 'afternoon-tea-purchase',
    status: 'new',
    createdAt: v.createdAt,
  };
}

// Resend keeps idempotency keys for 24 hours. A crash after provider
// acceptance but before receipt storage is ambiguous; never blindly resend
// after the window. Keep the attempt record and require staff reconciliation.
const SAFE_RETRY_MS = 23 * 60 * 60 * 1000;

async function deliver(deps: Dependencies, v: Voucher, id: string, target: Target): Promise<EmailState> {
  if (target === 'customer' && !(v.purchaserEmail || (v.type === 'gift-voucher' && v.recipientEmail))) {
    return 'not_requested';
  }
  const key = `${id}-${target}`;
  if (await deps.read<Receipt>('voucher-email-receipts', key)) return 'accepted';
  await deps.create<Attempt>('voucher-email-attempts', key, { startedAt: deps.now().toISOString() });
  const attempt = await deps.read<Attempt>('voucher-email-attempts', key);
  if (!attempt) throw new Error('email_attempt_missing');
  const age = deps.now().getTime() - Date.parse(attempt.startedAt);
  if (!Number.isFinite(age) || age < 0 || age >= SAFE_RETRY_MS) {
    console.error('Voucher email needs manual reconciliation', key);
    return 'unknown';
  }
  try {
    // Concurrent callers and retries must use the same provider key and payload.
    const accepted = await deps.send(v, target, `voucher/${key}`);
    if (accepted?.providerId) {
      await deps.create<Receipt>('voucher-email-receipts', key, {
        providerId: accepted.providerId, acceptedAt: deps.now().toISOString(),
      });
    }
  } catch {
    // Paid entitlement is retained even if sending throws; webhook can retry.
  }
  return await deps.read<Receipt>('voucher-email-receipts', key) ? 'accepted' : 'pending';
}

export async function fulfillPaidVoucher(session: PaidVoucher, deps: Dependencies): Promise<VoucherOutcome> {
  if (session.payment_status !== 'paid') return { status: 'unpaid' };
  const kind = session.metadata?.type;
  if (!session.id || (kind !== 'gift-voucher' && kind !== 'afternoon-tea') ||
      !session.amount_total || session.amount_total <= 0 || session.currency !== 'gbp') {
    return { status: 'error', error: 'invalid_voucher_session' };
  }
  const id = createHash('sha256').update(session.id).digest('hex');
  let v = await deps.read<Voucher>('voucher-sessions', id);
  const previouslyClaimed = !!v;
  if (!v) {
    // Protect pre-migration sales without attempting to choose a code from
    // duplicates or re-send legacy emails with unknown delivery status.
    const old = await deps.legacy(session.id);
    v = await deps.read<Voucher>('voucher-sessions', id);
    if (!v && old.length > 1) return { status: 'error', error: 'legacy_duplicate_requires_review' };
    if (!v && old.length === 1) return {
      status: 'paid', voucher: old[0], type: old[0].type, alreadyFulfilled: true,
      customerEmailStatus: 'unknown'
    };
    if (!v) {
      const candidate = makeVoucher(session, deps);
      await deps.create('voucher-sessions', id, candidate);
      v = await deps.read<Voucher>('voucher-sessions', id);
      if (!v) throw new Error('voucher_claim_missing');
    }
  }
  if (v.sessionId !== session.id || v.type !== kind) return { status: 'error', error: 'voucher_claim_conflict' };

  // Create-only indexes preserve redeemed status and any lead edits.
  await deps.create('vouchers', v.code, v);
  const existing = await deps.read<Voucher>('vouchers', v.code);
  if (!existing || existing.sessionId !== v.sessionId) return { status: 'error', error: 'voucher_code_conflict' };
  const lead = buildLead(v, id);
  await deps.create('leads', lead.id, lead);

  // Sequential to stay within Resend rate limits. Each target has its own receipt.
  const customer = await deliver(deps, v, id, 'customer');
  const business = await deliver(deps, v, id, 'business');
  return {
    status: 'paid', voucher: existing, type: v.type, alreadyFulfilled: previouslyClaimed,
    customerEmailStatus: customer,
    needsRetry: customer === 'pending' || customer === 'unknown' || business !== 'accepted',
  };
}
