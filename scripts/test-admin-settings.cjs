const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const backend = path.resolve(__dirname, '../../lakoh-sport-backend');
const ts = require(path.join(backend, 'node_modules/typescript'));
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);
class PrismaError extends Error { constructor(code) { super(code); this.code = code; } }
let write, mode = '', hashCalls = 0;
const admin = { id: 1, name: 'Admin', email: 'admin@example.com', role: 'ADMIN', passwordHash: 'old-hash', createdAt: new Date() };
const db = { admin: {
  findUnique: async ({select}) => mode === 'missing' ? null : select ? Object.fromEntries(Object.keys(select).map(k => [k, admin[k]])) : admin,
  update: async query => { write = query; if (mode === 'duplicate') throw new PrismaError('P2002'); return { id: 1, ...query.data }; },
  updateMany: async query => { write = query; return { count: mode === 'race' ? 0 : 1 }; },
} };
const auth = () => {};
const permission = () => {};
const original = Module._load;
Module._load = function(name, parent, main) {
  if (name === '../config/prisma') return { __esModule: true, default: db };
  if (name === '../generated/prisma/client') return { Prisma: { PrismaClientKnownRequestError: PrismaError } };
  if (name === '../middleware/admin-auth') return { authenticateAdmin: auth };
  if (name === '../middleware/authorizeAdmin') return { authorizeAdmin: (...roles) => { assert.deepEqual(roles, ['ADMIN']); return permission; } };
  if (name === 'bcrypt') return { compare: async value => value === 'correct-password', hash: async () => { hashCalls++; return 'new-hash'; } };
  return original.call(this, name, parent, main);
};
const source = process.env.SETTINGS_ROUTE_SOURCE || path.join(backend, 'src/routes/admin-settings.routes.ts');
const { adminSettingsRouter: router, connectionStatus } = require(source);
let checks = 0;
function check(fn) { fn(); checks++; }
async function call(method, route, body) {
  const handler = router.stack.find(x => x.route?.path === route && x.route.methods[method]).route.stack.at(-1).handle;
  const res = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await handler({ adminId: 1, body }, res); return res;
}
(async () => {
  check(() => assert.equal(router.stack[0].handle, auth));
  check(() => assert.equal(router.stack[1].handle, permission));
  let result = await call('get', '/');
  check(() => assert.equal(result.code, 200));
  check(() => assert.equal(result.body.data.profile.passwordHash, undefined));
  process.env.STRIPE_SECRET_KEY = 'sk_test_doNotExpose'; process.env.SMTP_PASSWORD = 'do-not-expose'; delete process.env.STRIPE_WEBHOOK_SECRET;
  check(() => assert.equal(connectionStatus().stripe.testMode, true)); check(() => assert.equal(connectionStatus().stripe.webhookConfigured, false));
  check(() => assert.equal(connectionStatus().email.passwordConfigured, true));
  check(() => assert.equal(/do-not-expose|doNotExpose/.test(JSON.stringify(connectionStatus())), false));
  const profile = { name: 'Updated', email: 'new@example.com' };
  result = await call('patch', '/profile', profile);
  check(() => assert.equal(result.code, 400));
  result = await call('patch', '/profile', { ...profile, currentPassword: 'correct-password', role: 'ADMIN' });
  check(() => assert.equal(result.code, 400));
  result = await call('patch', '/profile', { ...profile, currentPassword: 'correct-password' });
  check(() => assert.equal(result.code, 200));
  check(() => assert.equal(write.data.currentPassword, undefined));
  mode = 'duplicate'; result = await call('patch', '/profile', { ...profile, currentPassword: 'correct-password' });
  check(() => assert.equal(result.code, 409)); mode = '';
  const password = { currentPassword: 'correct-password', newPassword: 'New-password1' };
  result = await call('post', '/password', { ...password, currentPassword: 'wrong' });
  check(() => assert.equal(result.code, 400));
  check(() => assert.equal(hashCalls, 0));
  result = await call('post', '/password', { ...password, newPassword: 'short' });
  check(() => assert.equal(result.code, 400));
  result = await call('post', '/password', { ...password, newPassword: '😀'.repeat(30) });
  check(() => assert.equal(result.code, 400));
  result = await call('post', '/password', { ...password, newPassword: 'correct-password' });
  check(() => assert.equal(result.code, 400));
  result = await call('post', '/password', password);
  check(() => assert.equal(result.code, 200));
  check(() => assert.equal(write.where.passwordHash, 'old-hash'));
  check(() => assert.equal(write.data.passwordHash, 'new-hash'));
  mode = 'race'; result = await call('post', '/password', password);
  check(() => assert.equal(result.code, 409));
  mode = 'missing'; result = await call('get', '/');
  check(() => assert.equal(result.code, 404));
  console.log(`${checks} settings endpoint checks passed.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
