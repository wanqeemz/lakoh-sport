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
const current = { id: 1, facilityId: 1, customerId: 2, status: 'PENDING', paymentStatus: 'UNPAID', total: '200.00', startsAt: new Date(Date.now()+86400000), endsAt: new Date(Date.now()+90000000), expiresAt: new Date(Date.now()+900000), billplzBillId: 'bill', paymentUrl: null };
const db = { $queryRaw: async () => [], facility: { findUnique: async () => facility },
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
const realBillplz = require(path.join(backend, 'src/utils/billplz.ts'));
Module._load = function(name, parent, main) {
  if(name === '../config/prisma') return { __esModule: true, default: db };
  if(name === '../middleware/auth') return { authenticate: auth };
  if(name === '../middleware/admin-auth') return { authenticateAdmin: auth };
  if(name === '../middleware/authorizeAdmin') return { authorizeAdmin: (...roles) => { assert.deepEqual(roles,['ADMIN']); return auth; } };
  if(name === '../utils/billplz') return { ...realBillplz, billplzConfig: () => ({ origin:'https://www.billplz-sandbox.com', apiKey:'test', signatureKey:'key', collectionId:'collection', backendUrl:'https://backend.example.net', frontendUrl:'http://localhost:3000' }) };
  return original.call(this,name,parent,main);
};
const routes = require(path.join(backend,'src/routes/facilities.routes.ts'));
const payments = require(path.join(backend,'src/routes/facility-payments.routes.ts')).facilityPaymentsRouter;
async function call(router, method, route, req) {
  const layer = router.stack.find(item => item.route?.path === route && item.route.methods[method]);
  const res = { code:200, status(n) { this.code=n; return this; }, json(body) { this.body=body; return this; }, send(body) {this.body=body;return this;} };
  await layer.route.stack.at(-1).handle({ params:{id:'1'},customerId:2,...req },res); return res;
}
const {createHmac}=require('node:crypto');
function signed(values) { const source=Object.entries(values).map(([key,value])=>key+value).sort((a,b)=>a.toLowerCase()<b.toLowerCase()?-1:1).join('|'); return {...values,x_signature:createHmac('sha256','key').update(source).digest('hex')}; }
(async()=>{
  const tomorrow=new Date(Date.now()+86400000+8*3600000).toISOString().slice(0,10);
  let res=await call(routes.facilityBookingsRouter,'post','/',{body:{...input,date:tomorrow}});
  check(()=>assert.equal(res.code,201)); check(()=>assert.equal(created.total,'200.00')); check(()=>assert.equal(created.slots.create.length,2)); check(()=>assert.equal(expired,true));
  conflict=true;res=await call(routes.facilityBookingsRouter,'post','/',{body:{...input,date:tomorrow}});check(()=>assert.equal(res.code,409));conflict=false;
  missing=true;res=await call(routes.facilityBookingsRouter,'patch','/:id/cancel',{});check(()=>assert.equal(res.code,404));missing=false;
  cancelled=false;res=await call(routes.facilityBookingsRouter,'patch','/:id/cancel',{});check(()=>assert.equal(res.code,200));check(()=>assert.equal(cancelled,true));
  current.status='CONFIRMED';current.paymentStatus='PAID';res=await call(routes.facilityBookingsRouter,'patch','/:id/cancel',{});check(()=>assert.equal(res.code,409));
  current.status='PENDING';current.paymentStatus='UNPAID';
  let billCalls=0;
  global.fetch=async (url, options)=>{ billCalls++; assert.equal(options.body.get('amount'),'20000'); return {ok:true,json:async()=>({id:'bill',url:'https://www.billplz-sandbox.com/bills/bill'})}; };
  res=await call(payments,'post','/facility-bookings/:id/payments/billplz',{});check(()=>assert.equal(res.code,200));
  res=await call(payments,'post','/facility-bookings/:id/payments/billplz',{});check(()=>assert.equal(res.code,200));check(()=>assert.equal(billCalls,1));
  missing=true;res=await call(payments,'post','/facility-bookings/:id/payments/billplz',{});check(()=>assert.equal(res.code,404));missing=false;
  current.expiresAt=new Date(Date.now()-1000);res=await call(payments,'post','/facility-bookings/:id/payments/billplz',{});check(()=>assert.equal(res.code,409));
  current.expiresAt=new Date(Date.now()+900000);
  const body={id:'bill',collection_id:'collection',amount:'20000',paid_amount:'20000',paid:'true'};
  res=await call(payments,'post','/facility-payments/billplz/callback',{body:{...signed(body),paid_amount:'1'}});check(()=>assert.equal(res.code,400));
  res=await call(payments,'post','/facility-payments/billplz/callback',{body:signed({...body,amount:'1'})});check(()=>assert.equal(res.code,400));
  res=await call(payments,'post','/facility-payments/billplz/callback',{body:signed(body)});check(()=>assert.equal(res.code,200));check(()=>assert.equal(current.status,'CONFIRMED'));check(()=>assert.equal(current.paymentStatus,'PAID'));
  updated=null;await call(payments,'post','/facility-payments/billplz/callback',{body:signed(body)});check(()=>assert.equal(updated,null));
  current.status='PENDING';current.paymentStatus='UNPAID';current.expiresAt=new Date(Date.now()-1000);cancelled=false;
  await call(payments,'post','/facility-payments/billplz/callback',{body:signed(body)});check(()=>assert.equal(current.status,'EXPIRED'));check(()=>assert.equal(current.paymentStatus,'PAID'));check(()=>assert.equal(cancelled,true));
  res=await call(routes.adminFacilitiesRouter,'patch','/facility-bookings/:id',{body:{action:'RECORD_REFUND'}});check(()=>assert.equal(res.code,200));check(()=>assert.equal(current.paymentStatus,'REFUNDED'));
  await call(payments,'post','/facility-payments/billplz/callback',{body:signed(body)});check(()=>assert.equal(current.paymentStatus,'REFUNDED'));
  current.status='PENDING';current.paymentStatus='UNPAID';current.expiresAt=new Date(Date.now()+900000);
  let verifiedBill={id:'bill',collection_id:'collection',amount:20000,paid_amount:20000,paid:true,state:'paid'};
  let verificationCalls=0;
  global.fetch=async()=>{verificationCalls++;return {ok:true,json:async()=>verifiedBill};};
  missing=true;res=await call(payments,'post','/facility-bookings/:id/payments/billplz/verify',{});check(()=>assert.equal(res.code,404));check(()=>assert.equal(verificationCalls,0));missing=false;
  verifiedBill.amount=1;res=await call(payments,'post','/facility-bookings/:id/payments/billplz/verify',{});check(()=>assert.equal(res.code,400));check(()=>assert.equal(current.paymentStatus,'UNPAID'));
  verifiedBill.amount=20000;verifiedBill.paid=false;verifiedBill.state='due';res=await call(payments,'post','/facility-bookings/:id/payments/billplz/verify',{});check(()=>assert.equal(res.code,200));check(()=>assert.equal(current.paymentStatus,'UNPAID'));
  verifiedBill.paid=true;verifiedBill.state='paid';res=await call(payments,'post','/facility-bookings/:id/payments/billplz/verify',{});check(()=>assert.equal(res.code,200));check(()=>assert.equal(current.paymentStatus,'PAID'));check(()=>assert.equal(current.status,'CONFIRMED'));
  const callsBefore=verificationCalls;await call(payments,'post','/facility-bookings/:id/payments/billplz/verify',{});check(()=>assert.equal(verificationCalls,callsBefore));
  current.status='EXPIRED';current.paymentStatus='UNPAID';current.expiresAt=new Date(Date.now()-1000);
  await call(payments,'post','/facility-bookings/:id/payments/billplz/verify',{});check(()=>assert.equal(current.paymentStatus,'PAID'));check(()=>assert.equal(current.status,'EXPIRED'));
  console.log(`${checks} facility booking checks passed.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
