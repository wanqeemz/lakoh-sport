// Integration test: creates and removes only its own local development fixtures.
const path = require('node:path');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const backend = path.resolve(__dirname, '../../lakoh-sport-backend');
process.env.TS_NODE_PROJECT = path.join(backend, 'tsconfig.json');
require(path.join(backend,'node_modules/dotenv')).config({path:path.join(backend,'.env'),quiet:true});
require(path.join(backend,'node_modules/ts-node/register'));
const prisma = require(path.join(backend,'src/config/prisma.ts')).default;
const {generateToken} = require(path.join(backend,'src/utils/jwt.ts'));
const bcrypt = require(path.join(backend,'node_modules/bcrypt'));
let fixtureId, otherId, checks=0;
const check=fn=>{fn();checks++;};
async function request(path, token, method='GET', body) {
  const response=await fetch(`http://localhost:5000/api/customers${path}`,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});
  return {status:response.status,body:await response.json()};
}
(async()=>{try{
  const uid=randomUUID(),old='Original-test-password',next='Updated-test-password';
  const user=await prisma.customer.create({data:{name:'Profile test',email:`profile-${uid}@example.invalid`,passwordHash:await bcrypt.hash(old,12)}});fixtureId=user.id;
  const other=await prisma.customer.create({data:{name:'Other profile test',email:`profile-other-${uid}@example.invalid`,passwordHash:'disabled-test-login'}});otherId=other.id;
  const token=generateToken({customerId:fixtureId});
  let r=await request('/me',null,'PATCH',{name:'Changed'});check(()=>assert.equal(r.status,401));
  r=await request('/me',token);check(()=>assert.equal(r.status,200));check(()=>assert.equal(r.body.data.passwordHash,undefined));
  r=await request('/me',token,'PATCH',{name:'Changed',customerId:otherId});check(()=>assert.equal(r.status,400));
  r=await request('/me',token,'PATCH',{name:' '});check(()=>assert.equal(r.status,400));
  r=await request('/me',token,'PATCH',{name:' Updated Name '});check(()=>assert.equal(r.status,200));check(()=>assert.equal(r.body.data.name,'Updated Name'));
  const otherAfter=await prisma.customer.findUniqueOrThrow({where:{id:otherId}});check(()=>assert.equal(otherAfter.name,'Other profile test'));
  r=await request('/me/password',token,'POST',{currentPassword:'incorrect',newPassword:next});check(()=>assert.equal(r.status,400));
  r=await request('/me/password',token,'POST',{currentPassword:old,newPassword:'short'});check(()=>assert.equal(r.status,400));
  r=await request('/me/password',token,'POST',{currentPassword:old,newPassword:old});check(()=>assert.equal(r.status,400));
  r=await request('/me/password',token,'POST',{currentPassword:old,newPassword:'😀'.repeat(30)});check(()=>assert.equal(r.status,400));
  r=await request('/me/password',token,'POST',{currentPassword:old,newPassword:next});check(()=>assert.equal(r.status,200));
  const updated=await prisma.customer.findUniqueOrThrow({where:{id:fixtureId}});
  check(()=>assert.notEqual(updated.passwordHash,next));
  const matches=await bcrypt.compare(next,updated.passwordHash);check(()=>assert.equal(matches,true));
  r=await request('/login',null,'POST',{email:user.email,password:old});check(()=>assert.equal(r.status,401));
  r=await request('/login',null,'POST',{email:user.email,password:next});check(()=>assert.equal(r.status,200));
  console.log(`${checks} live customer profile checks passed.`);
}finally{
  if(fixtureId)await prisma.customer.delete({where:{id:fixtureId}});
  if(otherId)await prisma.customer.delete({where:{id:otherId}});
  await prisma.$disconnect();
}})().catch(error=>{console.error(error);process.exitCode=1;});
