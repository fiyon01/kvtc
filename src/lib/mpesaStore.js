import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = supabaseUrl && serviceRoleKey && !supabaseUrl.startsWith('your_')
  ? createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

const localTransactions = globalThis.__kvtcMpesaTransactions || new Map();
globalThis.__kvtcMpesaTransactions = localTransactions;

export function isMpesaStoreConfigured() {
  return Boolean(supabase);
}

export function getMpesaSupabase() {
  return supabase;
}

function fromRow(row) {
  if (!row) return null;
  return {
    checkoutRequestId: row.checkout_request_id,
    merchantRequestId: row.merchant_request_id || '',
    status: row.status,
    message: row.message || '',
    paymentReference: row.payment_reference || '',
    paymentDate: row.payment_date || '',
    paymentPhone: row.payment_phone || '',
    phone: row.phone || '',
    amount: row.amount,
    resultCode: row.result_code,
    initiatedAt: row.initiated_at,
    updatedAt: row.updated_at,
    idempotencyKey: row.idempotency_key || '',
  };
}

export async function getTransactionStatus(checkoutId) {
  if (!checkoutId) return { status: 'unknown', message: 'Missing checkout request ID' };

  if (supabase) {
    const { data, error } = await supabase
      .from('mpesa_transactions')
      .select('*')
      .eq('checkout_request_id', checkoutId)
      .maybeSingle();
    if (error) throw new Error(`Unable to read payment status: ${error.message}`);
    return fromRow(data) || {
      status: 'unknown',
      message: 'Waiting for M-PESA confirmation',
    };
  }

  if (process.env.NODE_ENV === 'production' && process.env.MPESA_CONSUMER_KEY) {
    throw new Error('Persistent M-PESA storage is not configured. Set Supabase URL and service-role key.');
  }

  return localTransactions.get(checkoutId) || {
    status: 'unknown',
    message: 'Waiting for M-PESA confirmation',
  };
}

export async function findTransactionByIdempotencyKey(key) {
  if (!key) return null;
  if (supabase) {
    const { data, error } = await supabase
      .from('mpesa_transactions')
      .select('*')
      .eq('idempotency_key', key)
      .maybeSingle();
    if (error) throw new Error(`Unable to check payment attempt: ${error.message}`);
    return fromRow(data);
  }
  for (const transaction of localTransactions.values()) {
    if (transaction.idempotencyKey === key) return transaction;
  }
  return null;
}

export async function setTransactionStatus(checkoutId, status, message, details = {}) {
  if (!checkoutId) throw new Error('CheckoutRequestID is required');

  const previous = await getTransactionStatus(checkoutId);
  // Safaricom can call back before the STK route finishes saving its response.
  // Never let a later "pending" write downgrade a confirmed callback.
  const priority = { unknown: 0, pending: 1, failed: 2, confirming_receipt: 3, review_required: 4, success: 5 };
  const keepPreviousStatus = (priority[previous.status] ?? 0) > (priority[status] ?? 0);
  const nonEmptyDetails = Object.fromEntries(
    Object.entries(details).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );
  const merged = {
    ...previous,
    ...nonEmptyDetails,
    checkoutRequestId: checkoutId,
    status: keepPreviousStatus ? previous.status : status,
    message: keepPreviousStatus ? previous.message : message,
    updatedAt: new Date().toISOString(),
  };

  if (supabase) {
    const row = {
      checkout_request_id: checkoutId,
      merchant_request_id: merged.merchantRequestId || null,
      status: merged.status,
      message: merged.message || null,
      payment_reference: merged.paymentReference || null,
      payment_date: merged.paymentDate || null,
      payment_phone: merged.paymentPhone || null,
      phone: merged.phone || null,
      amount: merged.amount ?? null,
      result_code: merged.resultCode === undefined ? null : String(merged.resultCode),
      initiated_at: merged.initiatedAt || null,
      idempotency_key: merged.idempotencyKey || null,
      updated_at: merged.updatedAt,
    };
    const { error } = await supabase
      .from('mpesa_transactions')
      .upsert(row, { onConflict: 'checkout_request_id' });
    if (error) throw new Error(`Unable to save payment status: ${error.message}`);
  } else {
    if (process.env.NODE_ENV === 'production' && process.env.MPESA_CONSUMER_KEY) {
      throw new Error('Persistent M-PESA storage is not configured.');
    }
    localTransactions.set(checkoutId, merged);
  }

  return merged;
}
