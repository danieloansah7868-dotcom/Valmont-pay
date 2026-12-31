import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const html = fs.readFileSync('dashboard.html', 'utf8');
const segment = html.slice(html.indexOf('    const SUCCESS_STATUSES'), html.indexOf('    // Plain-English gloss'));
const elements = Object.fromEntries(['ledgerSearch','ledgerStatus','ledgerMerchant','ledgerFrom','ledgerTo'].map(id => [id, { value: '' }]));
const ctx = vm.createContext({ document: { getElementById: id => elements[id] }, transactions: [
  {reference:'OLD', merchant:'Gadgets', customer:'one@example.com', status:'ABANDONED', timestamp:'2026-01-01T12:00:00Z'},
  {reference:'NEW', merchant:'Electricals', customer:'two@example.com', status:'SUCCESS', timestamp:'2026-01-03T12:00:00Z'},
  {reference:'MIDDLE', merchant:'Gadgets', customer:'three@example.com', status:'FAILED', timestamp:'2026-01-02T12:00:00Z'},
  {reference:'UNKNOWN', merchant:'Gadgets', status:'PENDING', timestamp:null}
], console });
vm.runInContext(segment, ctx);
const refs = () => Array.from(ctx.filteredLedger(), x => x.t.reference);
assert.deepEqual(refs(), ['NEW','MIDDLE','OLD','UNKNOWN']);
assert.match(ctx.statusClassFor('SUCCESS'), /emerald/);
assert.match(ctx.statusClassFor('PENDING_MOMO'), /blue/);
assert.match(ctx.statusClassFor('ABANDONED'), /orange/);
assert.match(ctx.statusClassFor('FAILED'), /red/);
elements.ledgerMerchant.value = 'Gadgets'; elements.ledgerStatus.value = 'failed';
assert.deepEqual(refs(), ['MIDDLE']);
assert.equal(ctx.filteredLedger()[0].index, 2, 'Paystack action uses original row index');
elements.ledgerStatus.value = ''; elements.ledgerFrom.value = ctx.localDateKey('2026-01-02T12:00:00Z'); elements.ledgerTo.value = elements.ledgerFrom.value;
assert.deepEqual(refs(), ['MIDDLE']);
elements.ledgerFrom.value = ''; elements.ledgerTo.value = ''; elements.ledgerSearch.value = 'one@example';
assert.deepEqual(refs(), ['OLD']);
assert.equal(ctx.escapeHtml('<img onerror="x">'), '&lt;img onerror=&quot;x&quot;&gt;');
const store = require('../lib/transaction-store');
assert.equal(store.toDashboardTransaction({created_at:'2026-01-01', paid_at:'2026-01-03'}).timestamp, '2026-01-01', 'sort by creation, not settlement');
console.log('PASS - dashboard status colors, newest-first sorting, search, filters and stable action mapping');
