/** Merge durable payment intents into the admin ledger without treating a link
 * as a payment. Verified transaction rows always take precedence. */
const { getSupabaseClient } = require('./supabase');

async function mergeDashboardLinks(transactions, client = getSupabaseClient()) {
  if (!client) return { transactions, warning: 'Payment links could not be loaded.' };
  try {
    const { data, error } = await client.from('payment_links')
      .select('reference,amount,email,tenant_key,merchant_display_name,created_at')
      .order('created_at', { ascending: false });
    if (error) throw error;
    const byReference = new Map();
    for (const row of data || []) {
      if (!row.reference) continue;
      byReference.set(row.reference, {
        reference: row.reference,
        merchant: row.merchant_display_name || row.tenant_key || 'Valmont-Pay',
        tenant_key: row.tenant_key || '',
        customer: row.email || 'unknown@customer',
        amount: Number(row.amount) || 0,
        channel: 'Not confirmed',
        status: 'PENDING',
        timestamp: row.created_at,
        has_link: true,
        link_only: true
      });
    }
    for (const transaction of transactions) {
      const link = byReference.get(transaction.reference);
      byReference.set(transaction.reference, { ...link, ...transaction,
        timestamp: transaction.timestamp || (link && link.timestamp) || null,
        link_only: false });
    }
    return { transactions: [...byReference.values()].sort((a, b) =>
      String(b.timestamp || '').localeCompare(String(a.timestamp || ''))), warning: null };
  } catch (error) {
    console.error('[DASHBOARD-LINKS] Could not load payment links:', error.message || error);
    return { transactions, warning: 'Payment links could not be loaded; the ledger may be incomplete.' };
  }
}

module.exports = { mergeDashboardLinks };
