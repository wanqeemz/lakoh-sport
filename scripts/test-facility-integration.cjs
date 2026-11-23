// Uses disposable test records in the local development database and cleans them up.
const path = require('node:path');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const backend = path.resolve(__dirname, '../../lakoh-sport-backend');
process.env.TS_NODE_PROJECT = path.join(backend, 'tsconfig.json');
require(path.join(backend, 'node_modules/dotenv')).config({ path: path.join(backend, '.env'), quiet: true });
require(path.join(backend, 'node_modules/ts-node/register'));
const prisma = require(path.join(backend, 'src/config/prisma.ts')).default;
const { generateToken, generateAdminToken } = require(path.join(backend, 'src/utils/jwt.ts'));
const base = 'http://localhost:5000/api';
let adminId, customerId, otherId, facilityId;
let checks = 0;
function check(fn) { fn(); checks++; }
async function request(url, token, method='GET', body) {
  const response = await fetch(base+url, { method, headers: { 'Content-Type':'application/json', ...(token ? { Authorization:`Bearer ${token}` } : {}) }, ...(body ? { body:JSON.stringify(body) } : {}) });
  return { status:response.status, body:await response.json() };
}
(async()=>{
 try {
  const unique=randomUUID();
  const admin=await prisma.admin.create({data:{name:'Disposable booking test',email:`booking-admin-${unique}@example.invalid`,passwordHash:'disabled-test-login',role:'ADMIN'}});adminId=admin.id;
  const customer=await prisma.customer.create({data:{name:'Disposable booking test',email:`booking-${unique}@example.invalid`,passwordHash:'disabled-test-login'}});customerId=customer.id;
  const other=await prisma.customer.create({data:{name:'Disposable ownership test',email:`booking-other-${unique}@example.invalid`,passwordHash:'disabled-test-login'}});otherId=other.id;
  const adminToken=generateAdminToken({adminId}), token=generateToken({customerId}), otherToken=generateToken({customerId:otherId});
  let result=await request('/admin/facilities');check(()=>assert.equal(result.status,401));
  const input={name:`Disposable Pitch ${unique}`,description:'Integration test only',location:'Test location',hourlyRate:120.50,opensAt:8,closesAt:24,isActive:true};
  result=await request('/admin/facilities',adminToken,'POST',input);check(()=>assert.equal(result.status,201));facilityId=result.body.data.id;
  result=await request('/facilities');check(()=>assert.equal(result.body.data.some(f=>f.id===facilityId),true));
  const date=new Date(Date.now()+2*86400000+8*3600000).toISOString().slice(0,10);
  const bookingInput={facilityId,date,startHour:18,hours:2,notes:'Integration fixture'};
  const attempts=await Promise.all([request('/facility-bookings',token,'POST',bookingInput),request('/facility-bookings',token,'POST',bookingInput)]);
  check(()=>assert.deepEqual(attempts.map(r=>r.status).sort(),[201,409]));
  let booking=attempts.find(r=>r.status===201).body.data;
  check(()=>assert.equal(Number(booking.total),241));check(()=>assert.equal(booking.status,'PENDING'));
  result=await request(`/facilities/${facilityId}/availability?date=${date}`);check(()=>assert.equal(result.body.data.slots.find(s=>s.hour===18).available,false));
  result=await request(`/facility-bookings/${booking.id}/cancel`,otherToken,'PATCH');check(()=>assert.equal(result.status,404));
  result=await request(`/facility-bookings/${booking.id}/cancel`,token,'PATCH');check(()=>assert.equal(result.status,200));
  result=await request('/facility-bookings',token,'POST',bookingInput);check(()=>assert.equal(result.status,201));booking=result.body.data;
  result=await request(`/admin/facilities/${facilityId}`,adminToken,'PATCH',{...input,hourlyRate:150});check(()=>assert.equal(result.status,200));
  const priceSnapshot = await prisma.facilityBooking.findUniqueOrThrow({where:{id:booking.id}});
  check(()=>assert.equal(Number(priceSnapshot.total),241));
  await prisma.facilityBooking.update({where:{id:booking.id},data:{expiresAt:new Date(Date.now()-1000)}});
  result=await request(`/facilities/${facilityId}/availability?date=${date}`);check(()=>assert.equal(result.body.data.slots.find(s=>s.hour===18).available,true));
  result=await request('/facility-bookings',token,'POST',bookingInput);check(()=>assert.equal(result.status,201));check(()=>assert.equal(Number(result.body.data.total),300));
  const expiredBooking = await prisma.facilityBooking.findUniqueOrThrow({where:{id:booking.id}});
  check(()=>assert.equal(expiredBooking.status,'EXPIRED'));
  result=await request('/admin/facility-bookings?status=PENDING',adminToken);check(()=>assert.equal(result.status,200));
  result=await request('/facility-bookings',otherToken);check(()=>assert.equal(result.body.data.some(b=>b.facilityId===facilityId),false));
  result=await request(`/admin/facilities/${facilityId}`,adminToken,'PATCH',{...input,isActive:false});check(()=>assert.equal(result.status,200));
  result=await request('/facility-bookings',token,'POST',{...bookingInput,startHour:12});check(()=>assert.equal(result.status,409));
  console.log(`${checks} live facility booking integration checks passed.`);
 } finally {
  if(facilityId) { await prisma.facilityBooking.deleteMany({where:{facilityId}});await prisma.facility.delete({where:{id:facilityId}}); }
  if(customerId)await prisma.customer.delete({where:{id:customerId}});
  if(otherId)await prisma.customer.delete({where:{id:otherId}});
  if(adminId)await prisma.admin.delete({where:{id:adminId}});
  await prisma.$disconnect();
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
