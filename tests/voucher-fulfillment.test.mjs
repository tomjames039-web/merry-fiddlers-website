import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fulfillPaidVoucher, makeVoucherDependencies } from '../src/lib/voucher-fulfillment.ts';

function session(kind = 'gift-voucher', id = 'cs_test_1') {
  return {
    id, payment_status: 'paid', amount_total: 3500, currency: 'gbp',
    customer_email: 'buyer@example.invalid', payment_intent: 'pi_fake',
    metadata: kind === 'gift-voucher'
      ? { type: kind, purchaserName: 'Fixture Buyer', recipientName: 'Fixture Recipient', recipientEmail: 'recipient@example.invalid' }
      : { type: kind, customerName: 'Fixture Guest', quantity: '2', addProsecco: 'false' }
  };
}

function fixture() {
  const db = new Map(), emailProvider = new Map(), calls = [];
  const f = { fail: null, time: new Date('2026-12-23T12:00:00Z'), db, emailProvider, calls };
  const key = (collection, id) => collection + '/' + id;
  const persistence = {
    async read(collection, id) {
      await Promise.resolve();
      return db.get(key(collection, id)) ?? null;
    },
    async create(collection, id, value) {
      await Promise.resolve();
      if (f.fail === collection) {
        f.fail = null;
        throw new Error('simulated crash');
      }
      if (db.has(key(collection, id))) return false;
      db.set(key(collection, id), structuredClone(value));
      return true;
    },
    async legacy(id) {
      await Promise.resolve();
      return [...db.entries()].filter(([k, v]) => k.startsWith('vouchers/') && v.sessionId === id).map(([,v]) => v);
    }
  };
  const send = async (voucher, target, idempotencyKey) => {
    calls.push({ voucher, target, idempotencyKey });
    if (f.fail === target) { f.fail = null; return null; }
    await Promise.resolve();
    if (!emailProvider.has(idempotencyKey)) emailProvider.set(idempotencyKey, { voucher, target, providerId: `email-${emailProvider.size}` });
    return { providerId: emailProvider.get(idempotencyKey).providerId };
  };
  f.deps = makeVoucherDependencies(persistence, send);
  f.deps.now = () => f.time;
  f.count = collection => [...db.keys()].filter(k => k.startsWith(collection+'/')).length;
  return f;
}

for (const kind of ['gift-voucher', 'afternoon-tea']) {
  test(kind + ' – simultaneous webhook and return plus repeat', async () => {
    const f = fixture(), s = session(kind);
    const results = await Promise.all(Array.from({length:20}, () => fulfillPaidVoucher(s, f.deps)));
    assert.equal(new Set(results.map(r=>r.voucher.code)).size,1);
    assert.equal(f.count('voucher-sessions'),1);
    assert.equal(f.count('vouchers'),1);
    assert.equal(f.count('leads'),1);
    assert.equal(f.emailProvider.size,2);
    assert.equal(f.count('voucher-email-receipts'),2);
    assert.ok(results.every(r=>r.status==='paid'));
    const calls = f.calls.length;
    await fulfillPaidVoucher(s, f.deps);
    assert.equal(f.calls.length, calls);
    assert.equal(results[0].voucher.amount,35);
    if(kind==='afternoon-tea') assert.equal(results[0].voucher.quantity,2);
  });

  test(kind + ' – failed email retries same code only, other target not repeated', async () => {
    const f = fixture(), s = session(kind);
    f.fail='customer';
    const first=await fulfillPaidVoucher(s,f.deps);
    assert.equal(first.customerEmailStatus,'pending');
    assert.equal(first.needsRetry,true);
    const second=await fulfillPaidVoucher(s,f.deps);
    assert.equal(second.voucher.code,first.voucher.code);
    assert.equal(second.customerEmailStatus,'accepted');
    assert.equal(second.needsRetry,false);
    assert.equal(f.calls.filter(x=>x.target==='business').length,1);
    assert.equal(f.emailProvider.size,2);
  });

  test(kind + ' – crash after canonical claim recovers without a second voucher', async () => {
    const f=fixture(), s=session(kind);
    f.fail='vouchers';
    await assert.rejects(fulfillPaidVoucher(s,f.deps));
    assert.equal(f.count('voucher-sessions'),1);
    const claim=[...f.db.values()].find(x=>x.sessionId===s.id);
    const r=await fulfillPaidVoucher(s,f.deps);
    assert.equal(r.voucher.code,claim.code);
    assert.equal(f.count('vouchers'),1);
    assert.equal(f.emailProvider.size,2);
  });

  test(kind + ' – accepted email with receipt write failure recovers using same key', async () => {
    const f=fixture(), s=session(kind);
    f.fail='voucher-email-receipts';
    const a=await fulfillPaidVoucher(s,f.deps);
    assert.equal(a.customerEmailStatus,'pending');
    assert.equal(f.emailProvider.size,2);
    assert.equal(f.count('voucher-email-receipts'),1);
    const b=await fulfillPaidVoucher(s,f.deps);
    assert.equal(b.customerEmailStatus,'accepted');
    assert.equal(a.voucher.code,b.voucher.code);
    assert.equal(f.emailProvider.size,2);
    assert.equal(f.count('voucher-email-receipts'),2);
  });
}

test('unpaid and invalid currency do not write or send',async()=>{
  const f=fixture(), s=session();
  assert.equal((await fulfillPaidVoucher({...s,payment_status:'unpaid'},f.deps)).status,'unpaid');
  assert.equal((await fulfillPaidVoucher({...s,currency:'usd'},f.deps)).status,'error');
  assert.equal(f.db.size,0);assert.equal(f.calls.length,0);
});

test('ambiguous expired email retry requires reconciliation, never resends',async()=>{
  const f=fixture(), s=session();
  f.fail='voucher-email-receipts';
  const a=await fulfillPaidVoucher(s,f.deps);
  const len=f.calls.length;
  f.time=new Date('2026-12-24T12:00:00Z');
  const r=await fulfillPaidVoucher(s,f.deps);
  assert.equal(r.customerEmailStatus,'unknown');assert.equal(r.needsRetry,true);
  assert.equal(f.calls.length,len);assert.equal(r.voucher.code,a.voucher.code);
});

test('repeat never overwrites redeemed voucher or contacted lead',async()=>{
  const f=fixture(),s=session();
  const a=await fulfillPaidVoucher(s,f.deps);
  const v=f.db.get('vouchers/'+a.voucher.code);
  v.status='redeemed';v.redeemedAt='historical';
  const lead=[...f.db.keys()].find(k=>k.startsWith('leads/'));
  f.db.get(lead).status='contacted';
  const b=await fulfillPaidVoucher(s,f.deps);
  assert.equal(b.voucher.status,'redeemed');
  assert.equal(f.db.get(lead).status,'contacted');
});

test('legacy single returned without resend; duplicate refused for review',async()=>{
  const f=fixture(),s=session();
  const prior={code:'old',sessionId:s.id,type:'gift-voucher',status:'redeemed',amount:35,createdAt:'old'};
  f.db.set('vouchers/old',prior);
  const r=await fulfillPaidVoucher(s,f.deps);
  assert.equal(r.voucher.code,'old');assert.equal(r.customerEmailStatus,'unknown');assert.equal(f.calls.length,0);
  f.db.set('vouchers/other',{...prior,code:'other'});
  const conflict=await fulfillPaidVoucher(s,f.deps);
  assert.equal(conflict.error,'legacy_duplicate_requires_review');
  assert.equal(f.count('vouchers'),2);
  assert.equal(f.calls.length,0);
});

test('separate paid sessions produce different codes and leads', async()=>{
  const f=fixture();
  const [a,b]=await Promise.all([fulfillPaidVoucher(session('gift-voucher','cs_1'),f.deps),fulfillPaidVoucher(session('gift-voucher','cs_2'),f.deps)]);
  assert.notEqual(a.voucher.code,b.voucher.code);
  assert.equal(f.count('vouchers'),2);assert.equal(f.count('leads'),2);assert.equal(f.emailProvider.size,4);
});

test('voucher without recipient address does not claim customer email sent',async()=>{
  const f=fixture(),s=session('afternoon-tea');
  delete s.customer_email;
  const result=await fulfillPaidVoucher(s,f.deps);
  assert.equal(result.customerEmailStatus,'not_requested');assert.equal(f.emailProvider.size,1);
});
