import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
for (const name of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_ANON_KEY']) delete process.env[name];
process.env.PAYSTACK_SECRET_KEY = 'sk_test_gateway';
const accessStore = require('../lib/access-code-store.js');
const linkStore = require('../lib/payment-link-store.js');
const handler = (await import('../api/initialize-payment.js')).default;
const { access_code } = accessStore.createAccessCode({ reference: 'VP-RETRY', amount: 50, merchant_display_name: 'Valmont-Pay' });
const request = { method: 'POST', body: { access_code, reference: 'SPOOFED', amount: 1, email: 'buyer@example.org' }, headers: {} };
const response = () => ({ status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
let verifyStatus = 'success', calls = [];
globalThis.fetch = async (url, options) => {
  calls.push({ url: String(url), options });
  if (String(url).includes('/initialize')) return { json: async () => ({ status: false, message: 'Duplicate Transaction Reference' }) };
  if (verifyStatus === 'network') throw new Error('offline');
  return { json: async () => ({ status: true, data: { reference: 'VP-RETRY', status: verifyStatus } }) };
};
for (const [status, expected] of [['success', 'PAYMENT_ALREADY_COMPLETED'], ['failed', 'REFERENCE_ALREADY_USED'], ['pending', 'REFERENCE_ALREADY_USED'], ['network', 'REFERENCE_ALREADY_USED']]) {
  verifyStatus = status; calls = [];
  const res = response(); await handler(request, res);
  assert.equal(res.code, 409);
  assert.equal(res.body.code, expected);
  assert.equal(calls.length, 2);
  assert.equal(JSON.parse(calls[0].options.body).reference, 'VP-RETRY');
}
const saved = await linkStore.saveGatewayCheckout({ accessCode: access_code, reference: 'VP-RETRY', gatewayAccessCode: 'paystack-code', authorizationUrl: 'https://checkout.paystack.com/example' });
assert.equal(saved.ok, true);
assert.equal((await linkStore.resolvePaymentLink(access_code)).payment.paystack_access_code, 'paystack-code');
assert.equal((await linkStore.saveGatewayCheckout({ accessCode: access_code, reference: 'wrong', gatewayAccessCode: 'other' })).ok, false);
assert.equal((await linkStore.resolvePaymentLink(access_code)).payment.paystack_access_code, 'paystack-code');
const updates = [];
const db = { from: () => ({ update(values) { updates.push(values); return { eq() { return this; }, async select() { return {data: [{ reference: 'VP-RETRY' }], error: null}; } }; } }) };
const durable = await linkStore.saveGatewayCheckout({ accessCode: access_code, reference: 'VP-RETRY', gatewayAccessCode: 'paystack-code', client: db });
assert.equal(durable.durable, true);
assert.deepEqual(Object.keys(updates[0]).sort(), ['paystack_access_code', 'paystack_authorization_url']);
console.log('PASS - duplicate references fail safely, completed payments are verified, and checkout can be saved');
