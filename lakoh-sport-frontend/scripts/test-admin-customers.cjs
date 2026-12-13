const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const backend = path.resolve(__dirname, '../../lakoh-sport-backend');
const ts = require(path.join(backend, 'node_modules/typescript'));
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);
let queries = [], write, mode = '', authenticated = false;
class PrismaError extends Error { constructor(code) { super(code); this.code = code; } }
const customer = { id: 1, name: 'Customer', email: 'test@example.com', phone: null, createdAt: new Date(), updatedAt: new Date() };
const db = {
  customer: {
    count: async query => { queries.push(query); return 1; },
    findMany: async query => { queries.push(query); return [{ ...customer, _count: { orders: 2 } }]; },
    findUnique: async query => { queries.push(query); return mode === 'missing' ? null : customer; },
    update: async query => { write = query; if (mode) throw new PrismaError(mode); return { ...customer, ...query.data }; },
  },
  order: { count: async () => 2, findMany: async query => { queries.push(query); return []; }, aggregate: async query => { queries.push(query); return { _sum: { total: null } }; } },
  $transaction: async operations => Promise.all(operations),
};
const auth = () => { authenticated = true; };
const original = Module._load;
Module._load = function(name, parent, main) {
  if (name === '../config/prisma') return { __esModule: true, default: db };
  if (name === '../generated/prisma/client') return { Prisma: { PrismaClientKnownRequestError: PrismaError } };
  if (name === '../middleware/admin-auth') return { authenticateAdmin: auth };
  return original.call(this, name, parent, main);
};
const source = process.env.CUSTOMER_ROUTE_SOURCE || path.join(backend, 'src/routes/admin-customers.routes.ts');
const router = require(source).adminCustomersRouter;
let checks = 0;
function check(fn) { fn(); checks++; }
async function call(method, route, req = {}) {
  const handler = router.stack.find(layer => layer.route?.path === route && layer.route.methods[method]).route.stack.at(-1).handle;
  const res = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await handler({ params: {}, query: {}, ...req }, res); return res;
}
(async () => {
  check(() => assert.equal(router.stack[0].handle, auth));
  let result = await call('get', '/', { query: { page: '0' } });
  check(() => assert.equal(result.code, 400));
  result = await call('get', '/', { query: { pageSize: '101' } });
  check(() => assert.equal(result.code, 400));
  result = await call('get', '/', { query: { page: '2', search: 'Test' } });
  check(() => assert.equal(result.code, 200));
  check(() => assert.equal(result.body.pagination.total, 1));
  const list = queries.find(query => query.select?._count);
  check(() => assert.equal(list.skip, 10));
  check(() => assert.equal(list.where.OR[1].email.contains, 'Test'));
  check(() => assert.equal(list.select.passwordHash, undefined));
  result = await call('get', '/:id', { params: { id: '-1' } });
  check(() => assert.equal(result.code, 400));
  mode = 'missing';
  result = await call('get', '/:id', { params: { id: '1' } });
  check(() => assert.equal(result.code, 404));
  mode = '';
  result = await call('get', '/:id', { params: { id: '1' }, query: { page: '1' } });
  check(() => assert.equal(result.body.data.paidTotal, '0'));
  check(() => assert.equal(result.body.data.orderCount, 2));
  check(() => assert.equal(queries.find(query => query._sum).where.paymentStatus, 'PAID'));
  for (const body of [{ name: '', email: 'invalid', phone: null }, { name: 'Test', email: 'a@example.com', phone: null, passwordHash: 'unsafe' }, { name: 'Test', email: 'a@example.com', phone: 'letters' }]) {
    result = await call('patch', '/:id', { params: { id: '1' }, body }); check(() => assert.equal(result.code, 400));
  }
  const body = { name: ' Updated ', email: 'TEST@example.com', phone: '' };
  result = await call('patch', '/:id', { params: { id: '1' }, body });
  check(() => assert.equal(result.code, 200));
  check(() => assert.equal(write.data.name, 'Updated'));
  check(() => assert.equal(write.data.email, 'test@example.com'));
  check(() => assert.equal(write.data.phone, null));
  mode = 'P2002'; result = await call('patch', '/:id', { params: { id: '1' }, body });
  check(() => assert.equal(result.code, 409));
  mode = 'P2025'; result = await call('patch', '/:id', { params: { id: '1' }, body });
  check(() => assert.equal(result.code, 404));
  check(() => assert.equal(authenticated, false)); // Handlers tested directly; middleware mounting verified above.
  console.log(`${checks} customer endpoint checks passed.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
