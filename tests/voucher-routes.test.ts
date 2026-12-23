import { beforeEach, expect, mock, test } from 'bun:test';
import { NextRequest } from 'next/server';
let session: any;
let sessions = new Map<string, any>();
let emails = new Map<string, string>();
let attempts: string[] = [];
let failTarget: string | null = null;
let eventBooking: any;
let paid = false;
let ticketDeliveries = 0;

mock.module('../src/lib/stripe', () => ({
  getStripe: () => ({
    checkout: { sessions: { retrieve: async (_id: string) => session } },
    webhooks: { constructEvent: () => ({type: 'checkout.session.completed',data:{object:session}}) },
  })
}));
mock.module('../src/lib/store', () => ({
  readVoucherRecord: async (collection: string, key: string) => sessions.get(collection+'/'+key) ?? null,
  createVoucherRecord: async (collection: string,key: string,value: any) => {
    const k=collection+'/'+key;
    if(sessions.has(k))return false;
    sessions.set(k,structuredClone(value));return true;
  },
  findLegacyVouchersBySession: async () => [],
  saveLead: async () => {},
  markBookingPaid: async () => {const alreadyPaid=paid;paid=true;return {booking:eventBooking,alreadyPaid};},
  getTicketEvent: async () => ({name:'Test Event'}),
}));
async function accept(target: string, details: any) {
  attempts.push(target);
  if (failTarget===target){failTarget=null;return {success:false};}
  if(!emails.has(details.idempotencyKey))emails.set(details.idempotencyKey,'provider-'+emails.size);
  return {success:true,data:{id:emails.get(details.idempotencyKey)}};
}
mock.module('../src/lib/email',()=>({
  sendGiftVoucherEmail:(d:any)=>accept('customer',d),
  sendAfternoonTeaVoucherEmail:(d:any)=>accept('customer',d),
  sendBusinessNotificationEmail:(d:any)=>accept('business',d),
  sendEventTicketEmail:async()=>{ticketDeliveries++;return {success:true}},
}));

process.env.STRIPE_WEBHOOK_SECRET='fixture-only';
const {POST}=await import('../src/app/api/webhook/route');
const {GET}=await import('../src/app/api/checkout/confirm/route');

function hook(){return new NextRequest('https://example.invalid/api/webhook',{method:'POST',headers:{'stripe-signature':'fixture'},body:'fixture'})}
function confirm(){return new NextRequest('https://example.invalid/api/checkout/confirm?session_id='+session.id)}
beforeEach(()=>{
  sessions=new Map();emails=new Map();attempts=[];failTarget=null;paid=false;ticketDeliveries=0;
  session={id:'cs_fixture',payment_status:'paid',amount_total:3500,currency:'gbp',customer_email:'buyer@example.invalid',metadata:{type:'gift-voucher'}};
});
for (const type of ['gift-voucher','afternoon-tea']) {
  test(type+' actual route handlers share one paid entitlement',async()=>{
    session.metadata={type,quantity:'2'};
    const [web,returnResponse]=await Promise.all([POST(hook()),GET(confirm())]);
    expect(web.status).toBe(200);
    const body=await returnResponse.json();
    expect(body.status).toBe('paid');
    const repeat=await GET(confirm());
    expect((await repeat.json()).voucher.code).toBe(body.voucher.code);
    expect(emails.size).toBe(2);
    expect([...sessions.keys()].filter(k=>k.startsWith('vouchers/')).length).toBe(1);
    expect([...sessions.keys()].filter(k=>k.startsWith('leads/')).length).toBe(1);
    expect(returnResponse.headers.get('cache-control')).toBe('no-store');
  });
}
test('webhook requests retry after provider failure and does not issue another voucher',async()=>{
  failTarget='customer';
  expect((await POST(hook())).status).toBe(503);
  const first=[...sessions.values()].find(v=>v.type==='gift-voucher');
  expect(first).toBeTruthy();
  expect((await POST(hook())).status).toBe(200);
  const result=await (await GET(confirm())).json();
  expect(result.voucher.code).toBe(first.code);
  expect(result.customerEmailStatus).toBe('accepted');
  expect(attempts.filter(t=>t==='business').length).toBe(1);
  expect(emails.size).toBe(2);
});
test('unpaid checkout does not issue anything',async()=>{
  session.payment_status='unpaid';
  expect((await POST(hook())).status).toBe(200);
  expect((await (await GET(confirm())).json()).status).toBe('unpaid');
  expect(sessions.size).toBe(0);expect(emails.size).toBe(0);
});
test('existing event ticket branch still confirms and only emails first paid transition',async()=>{
  session.metadata={type:'event-ticket',bookingRef:'TESTREF'};
  eventBooking={ref:'TESTREF',eventId:'fixture',quantity:1,amount:35,purchaserName:'Fixture',purchaserEmail:'buyer@example.invalid',attendees:['Fixture'],viewingAreaLabel:'Fixture',token:'fixture'};
  expect((await POST(hook())).status).toBe(200);
  const body=await (await GET(confirm())).json();
  expect(body.status).toBe('paid');expect(body.booking.ref).toBe('TESTREF');
  expect(ticketDeliveries).toBe(1);expect(attempts.filter(t=>t==='business').length).toBe(1);
  expect(sessions.size).toBe(0);
});

test('preview blocks paid routes before contacting providers or persistence', async()=>{
  process.env.TMF_NETLIFY_BUILD_CONTEXT='deploy-preview';
  try {
    expect((await POST(hook())).status).toBe(503);
    expect((await GET(confirm())).status).toBe(503);
    expect(sessions.size).toBe(0);
    expect(emails.size).toBe(0);
  } finally { delete process.env.TMF_NETLIFY_BUILD_CONTEXT; }
});
