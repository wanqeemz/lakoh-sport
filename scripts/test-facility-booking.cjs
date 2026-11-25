const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const backend = process.env.BOOKING_BACKEND || path.resolve(__dirname, '../../lakoh-sport-backend');
const ts = require(path.join(backend, 'node_modules/typescript'));
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);
const util = require(path.join(backend,'src/utils/booking.ts'));
let checks = 0;
function check(fn) { fn(); checks++; }
const now = new Date('2026-11-13T00:00:00Z');
check(() => assert.equal(util.bookingDay('2026-11-14').toISOString(), '2026-11-13T16:00:00.000Z'));
check(() => assert.throws(() => util.bookingDay('2026-02-30')));
check(() => assert.throws(() => util.bookingDay('invalid')));
let win = util.bookingWindow('2026-11-14', 22, 2, { opensAt: 8, closesAt: 24 }, now);
check(() => assert.equal(win.endsAt.toISOString(), '2026-11-14T16:00:00.000Z'));
check(() => assert.equal(win.slots.length, 2));
check(() => assert.throws(() => util.bookingWindow('2026-11-14', 23, 2, { opensAt: 8, closesAt: 24 }, now)));
check(() => assert.throws(() => util.bookingWindow('2026-11-12', 9, 1, { opensAt: 8, closesAt: 24 }, now)));
check(() => assert.throws(() => util.bookingWindow('2027-11-12', 9, 1, { opensAt: 8, closesAt: 24 }, now)));
const input = { facilityId: 1, date: '2026-11-14', startHour: 9, hours: 2 };
check(() => assert.equal(util.bookingSchema.safeParse({ ...input, total: 1 }).success, false));
check(() => assert.equal(util.bookingSchema.safeParse({ ...input, hours: 5 }).success, false));
const facility = { id: 1, name: 'Pitch', description: '', location: 'Test', hourlyRate: { mul: hours => (hours * 100).toFixed(2) }, opensAt: 8, closesAt: 24, isActive: true };
check(() => assert.equal(util.facilitySchema.safeParse({ name: 'Pitch', description: '', location: 'Test', hourlyRate: 12.345, opensAt: 8, closesAt: 24, isActive: true }).success, false));
let conflict = false, cancelled = false, updated, created, expired = false, missing = false;
const current = { id: 1, facilityId: 1, customerId: 2, status: 'PENDING', paymentStatus: 'UNPAID', total: '200.00', startsAt: new Date(Date.now()+86400000), endsAt: new Date(Date.now()+90000000), expiresAt: new Date(Date.now()+900000), stripeSessionId: null, paymentUrl: null };
const db = { $queryRaw: async () => [], facility: { findUnique: async () => facility }, closure: { findMany: async () => [] },
  facilityBookingSlot: { count: async () => conflict ? 1 : 0, deleteMany: async () => { cancelled = true; } },
  facilityBooking: {
    updateMany: async () => { expired = true; },
    create: async query => { created = query.data; return { id: 1, ...query.data }; },
    findFirst: async query => missing || query.where.customerId !== 2 ? null : { ...current, customer: { name: 'Customer', email: 'test@example.com' } },
    findUnique: async () => missing ? null : current,
    findUniqueOrThrow: async () => current,
    update: async query => { updated = query.data; Object.assign(current, query.data); return current; },
  },
};
db.$transaction = async fn => typeof fn === 'function' ? fn(db) : Promise.all(fn);
const auth = () => {};
const original = Module._load;
Module._load = function(name, parent, main) {
  if(name === '../config/prisma') return { __esModule: true, default: db };
  if(name === '../middleware/auth') return { authenticate: auth };
  if(name === '../middleware/admin-auth') return { authenticateAdmin: auth };
  if(name === '../middleware/authorizeAdmin') return { authorizeAdmin: (...roles) => { assert.deepEqual(roles,['ADMIN']); return auth; } };
  return original.call(this,name,parent,main);
};
const routes = require(path.join(backend,'src/routes/facilities.routes.ts'));
const payments = require(path.join(backend,'src/routes/facility-payments.routes.ts')).facilityPaymentsRouter;
async function call(router, method, route, req) {
  const layer = router.stack.find(item => item.route?.path === route && item.route.methods[method]);
  const res = { code:200, status(n) { this.code=n; return this; }, json(body) { this.body=body; return this; }, send(body) {this.body=body;return this;} };
  await layer.route.stack.at(-1).handle({ params:{id:'1'},customerId:2,...req },res); return res;
}
(async()=>{
  const tomorrow=new Date(Date.now()+86400000+8*3600000).toISOString().slice(0,10);
  let res=await call(routes.facilityBookingsRouter,'post','/',{body:{...input,date:tomorrow}});
  check(()=>assert.equal(res.code,201)); check(()=>assert.equal(created.total,'200.00')); check(()=>assert.equal(created.slots.create.length,2)); check(()=>assert.equal(expired,true));
  conflict=true;res=await call(routes.facilityBookingsRouter,'post','/',{body:{...input,date:tomorrow}});check(()=>assert.equal(res.code,409));conflict=false;
  missing=true;res=await call(routes.facilityBookingsRouter,'patch','/:id/cancel',{});check(()=>assert.equal(res.code,404));missing=false;
  cancelled=false;res=await call(routes.facilityBookingsRouter,'patch','/:id/cancel',{});check(()=>assert.equal(res.code,200));check(()=>assert.equal(cancelled,true));
  current.status='CONFIRMED';current.paymentStatus='PAID';res=await call(routes.facilityBookingsRouter,'patch','/:id/cancel',{});check(()=>assert.equal(res.code,409));
  current.status='PENDING';current.paymentStatus='UNPAID';
  // --- Stripe payments (fake Stripe API) ---
  process.env.STRIPE_SECRET_KEY='sk_test_unit'; process.env.FRONTEND_URL='http://localhost:3000'; process.env.STRIPE_PAYMENT_METHODS='card,grabpay';
  let stripeSession=null, createCalls=0, getCalls=0;
  const session=(over={})=>({id:'cs_test_1',url:'https://checkout.stripe.com/c/pay/cs_test_1',status:'open',payment_status:'unpaid',amount_total:20000,currency:'myr',metadata:{kind:'booking',id:'1',reference:'R'},payment_intent:null,...over});
  global.fetch=async(url,options)=>{
    const u=String(url);
    if(options.method==='POST'&&u.endsWith('/v1/checkout/sessions')){
      createCalls++;const body=options.body;
      assert.equal(body.get('line_items[0][price_data][unit_amount]'),'20000');assert.equal(body.get('line_items[0][price_data][currency]'),'myr');
      assert.equal(body.get('payment_method_types[0]'),'card');assert.equal(body.get('payment_method_types[1]'),'grabpay');
      assert.equal(body.get('metadata[kind]'),'booking');assert.equal(body.get('metadata[id]'),'1');
      assert.ok(Number(body.get('expires_at'))>=Math.floor(Date.now()/1000)+30*60);
      stripeSession=session({id:'cs_test_'+createCalls,url:'https://checkout.stripe.com/c/pay/cs_test_'+createCalls});
      return {ok:true,json:async()=>stripeSession};
    }
    if(options.method==='GET'){getCalls++;return {ok:true,json:async()=>stripeSession};}
    if(u.endsWith('/expire'))return {ok:true,json:async()=>({})};
    throw new Error('unexpected Stripe call '+u);
  };
  const start='/facility-bookings/:id/payments/stripe', verify='/facility-bookings/:id/payments/stripe/verify';
  res=await call(payments,'post',start,{});check(()=>assert.equal(res.code,200));check(()=>assert.equal(createCalls,1));check(()=>assert.equal(current.stripeSessionId,'cs_test_1'));check(()=>assert.equal(res.body.data.paymentUrl,'https://checkout.stripe.com/c/pay/cs_test_1'));
  res=await call(payments,'post',start,{});check(()=>assert.equal(res.code,200));check(()=>assert.equal(createCalls,1));
  stripeSession.status='expired';res=await call(payments,'post',start,{});check(()=>assert.equal(res.code,200));check(()=>assert.equal(createCalls,2));check(()=>assert.equal(current.stripeSessionId,'cs_test_2'));
  missing=true;res=await call(payments,'post',start,{});check(()=>assert.equal(res.code,404));missing=false;
  current.expiresAt=new Date(Date.now()-1000);res=await call(payments,'post',start,{});check(()=>assert.equal(res.code,409));
  current.expiresAt=new Date(Date.now()+900000);
  // Wrong amount, wrong booking or not paid: never recorded.
  Object.assign(stripeSession,{status:'complete',payment_status:'paid',amount_total:1});res=await call(payments,'post',verify,{});check(()=>assert.equal(res.code,200));check(()=>assert.equal(current.paymentStatus,'UNPAID'));
  Object.assign(stripeSession,{amount_total:20000,metadata:{kind:'booking',id:'99'}});res=await call(payments,'post',verify,{});check(()=>assert.equal(current.paymentStatus,'UNPAID'));
  Object.assign(stripeSession,{metadata:{kind:'booking',id:'1'},payment_status:'unpaid'});res=await call(payments,'post',verify,{});check(()=>assert.equal(current.paymentStatus,'UNPAID'));
  Object.assign(stripeSession,{payment_status:'paid',payment_intent:{id:'pi_1',payment_method:{type:'grabpay'}}});
  res=await call(payments,'post',verify,{});check(()=>assert.equal(res.code,200));check(()=>assert.equal(current.paymentStatus,'PAID'));check(()=>assert.equal(current.status,'CONFIRMED'));check(()=>assert.equal(current.paymentMethod,'grabpay'));
  const callsBefore=getCalls;await call(payments,'post',verify,{});check(()=>assert.equal(getCalls,callsBefore));
  res=await call(payments,'post',start,{});check(()=>assert.equal(res.code,409));
  // Paid after the hold ran out and someone else took the time: money recorded, booking not confirmed.
  current.status='EXPIRED';current.paymentStatus='UNPAID';current.expiresAt=new Date(Date.now()-1000);conflict=true;
  await call(payments,'post',verify,{});check(()=>assert.equal(current.paymentStatus,'PAID'));check(()=>assert.equal(current.status,'EXPIRED'));conflict=false;
  res=await call(routes.adminFacilitiesRouter,'patch','/facility-bookings/:id',{body:{action:'RECORD_REFUND'}});check(()=>assert.equal(res.code,200));check(()=>assert.equal(current.paymentStatus,'REFUNDED'));
  await call(payments,'post',verify,{});check(()=>assert.equal(current.paymentStatus,'REFUNDED'));
  // Webhook signature
  const stripeUtil=require(path.join(backend,'src/utils/stripe.ts'));
  const {createHmac}=require('node:crypto');
  const raw=Buffer.from('{"type":"checkout.session.completed"}');const t=Math.floor(Date.now()/1000);
  const sig=createHmac('sha256','whsec_test').update(t+'.').update(raw).digest('hex');
  check(()=>assert.equal(stripeUtil.verifyWebhookSignature(raw,'t='+t+',v1='+sig,'whsec_test'),true));
  check(()=>assert.equal(stripeUtil.verifyWebhookSignature(Buffer.from('{}'),'t='+t+',v1='+sig,'whsec_test'),false));
  check(()=>assert.equal(stripeUtil.verifyWebhookSignature(raw,'t='+(t-1000)+',v1='+createHmac('sha256','whsec_test').update((t-1000)+'.').update(raw).digest('hex'),'whsec_test'),false));
  check(()=>assert.equal(stripeUtil.amountInSen('12.5'),1250));
  console.log(`${checks} facility booking checks passed.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
