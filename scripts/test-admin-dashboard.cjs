const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const backend = path.resolve(__dirname, '../../lakoh-sport-backend');
const ts = require(path.join(backend, 'node_modules/typescript'));
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);
let aggregates = [], orderQueries = [], empty = false, fail = false;
const db = {
  product: { count: async () => empty ? 0 : 4 },
  jerseyTemplate: { count: async () => empty ? 0 : 2 },
  productVariant: { count: async () => empty ? 0 : 1, findMany: async () => empty ? [] : [{ id: 1, productId: 2, size: 'M', stock: 3, product: { name: 'Jersey' } }] },
  customer: { count: async () => empty ? 0 : 3 },
  orderItem: { aggregate: async () => ({ _sum: { quantity: empty ? null : 7 } }) },
  order: {
    count: async query => { orderQueries.push(query); return empty ? 0 : 5; },
    aggregate: async query => { aggregates.push(query); return { _sum: { total: empty ? null : { toString: () => '123.45' } }, _count: empty ? 0 : 2 }; },
    groupBy: async () => empty ? [] : [{ status: 'PENDING', _count: { _all: 5 } }],
    findMany: async query => { orderQueries.push(query); return []; },
  },
};
db.$transaction = async fn => { if (fail) throw new Error('database unavailable'); return fn(db); };
const auth = () => {};
const orig = Module._load;
Module._load = function(name, parent, main) {
  if (name === '../config/prisma') return { __esModule: true, default: db };
  if (name === '../middleware/admin-auth') return { authenticateAdmin: auth };
  return orig.call(this, name, parent, main);
};
const source = process.env.DASHBOARD_ROUTE_SOURCE || path.join(backend, 'src/routes/admin-dashboard.routes.ts');
const { adminDashboardRouter: router, dashboardMonths } = require(source);
let checks = 0;
function check(fn) { fn(); checks++; }
async function call(role) {
  const res = { code: 200, status(n) { this.code = n; return this; }, json(body) { this.body = body; return this; } };
  await router.stack.find(x => x.route).route.stack[0].handle({ adminRole: role }, res);
  return res;
}
(async () => {
  check(() => assert.equal(router.stack[0].handle, auth));
  const months = dashboardMonths(new Date('2026-12-31T16:00:00Z'));
  check(() => assert.equal(months.length, 6));
  check(() => assert.equal(months[5].start.toISOString(), '2026-12-31T16:00:00.000Z'));
  check(() => assert.equal(months[5].end.toISOString(), '2027-01-31T16:00:00.000Z'));
  check(() => assert.equal(months[0].start.toISOString(), '2026-07-31T16:00:00.000Z'));
  check(() => assert.equal(dashboardMonths(new Date('2026-12-31T15:59:59Z'))[5].start.toISOString(), '2026-11-30T16:00:00.000Z'));
  let result = await call('SALES_ADMIN');
  check(() => assert.equal(result.code, 200));
  check(() => assert.equal(result.body.data.metrics, undefined));
  check(() => assert.equal(result.body.data.recentOrders, undefined));
  check(() => assert.equal(orderQueries.length, 0));
  check(() => assert.equal(aggregates.length, 0));
  result = await call('ADMIN');
  check(() => assert.equal(result.body.data.metrics.revenue, '123.45'));
  check(() => assert.equal(result.body.data.inventory.lowStock[0].stock, 3));
  check(() => assert.equal(result.body.data.revenueTrend.length, 6));
  check(() => assert.equal(aggregates.every(q => q.where.paymentStatus === 'PAID'), true));
  check(() => assert.equal(orderQueries.some(q => q?.where?.status?.not === 'CANCELLED'), true));
  check(() => assert.equal(result.body.data.statusCounts[0].count, 5));
  check(() => assert.equal(orderQueries.find(q => q?.take).take, 6));
  empty = true;
  result = await call('ADMIN');
  check(() => assert.equal(result.body.data.metrics.revenue, '0'));
  check(() => assert.equal(result.body.data.revenueTrend.every(item => item.total === '0'), true));
  check(() => assert.equal(result.body.data.inventory.products, 0));
  result = await call('unknown');
  check(() => assert.equal(result.code, 403));
  fail = true; result = await call('ADMIN');
  check(() => assert.equal(result.code, 500));
  check(() => assert.equal(JSON.stringify(result.body).includes('database unavailable'), false));
  console.log(`${checks} dashboard checks passed.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
