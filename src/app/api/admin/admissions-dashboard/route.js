import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { isAdminRequest } from '@/lib/adminAuth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const dbPath = path.join(process.cwd(), 'src', 'data', 'db.json');

function authorized(req) {
  try {
    const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    return isAdminRequest(req, db.security?.password);
  } catch {
    return false;
  }
}

function makeSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || url.startsWith('your_')) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function GET(req) {
  if (!authorized(req)) {
    return NextResponse.json({ error: 'Admin authentication required.' }, { status: 401 });
  }

  const supabase = makeSupabase();
  if (!supabase) {
    return NextResponse.json({
      error: 'Supabase is not configured. Admissions and payment records are not loaded from local JSON.',
      code: 'SUPABASE_NOT_CONFIGURED',
    }, { status: 503 });
  }

  try {
    const [applicationsResult, transactionsResult] = await Promise.all([
      supabase
        .from('admission_applications')
        .select('id, checkout_request_id, payment_reference, applicant_name, email, phone, course, id_number, admission_amount, payment_date, payment_phone, status, email_status, created_at')
        .order('created_at', { ascending: false })
        .limit(1000),
      supabase
        .from('mpesa_transactions')
        .select('checkout_request_id, merchant_request_id, status, message, payment_reference, payment_date, payment_phone, phone, amount, result_code, initiated_at, updated_at')
        .order('updated_at', { ascending: false })
        .limit(1000),
    ]);

    if (applicationsResult.error) throw new Error(`Could not read admission applications: ${applicationsResult.error.message}`);
    if (transactionsResult.error) throw new Error(`Could not read M-PESA transactions: ${transactionsResult.error.message}`);

    const applications = applicationsResult.data || [];
    const transactions = transactionsResult.data || [];
    const transactionByCheckout = new Map(transactions.map(row => [row.checkout_request_id, row]));
    const enrichedApplications = applications.map(app => {
      const transaction = transactionByCheckout.get(app.checkout_request_id);
      return {
        ...app,
        transaction_status: transaction?.status || 'not_found',
        transaction_message: transaction?.message || '',
        transaction_amount: transaction?.amount ?? app.admission_amount,
        transaction_updated_at: transaction?.updated_at || null,
      };
    });

    const successful = transactions.filter(row => row.status === 'success');
    const pending = transactions.filter(row => ['pending', 'confirming_receipt'].includes(row.status));
    const reviewRequired = transactions.filter(row => row.status === 'review_required');
    const failed = transactions.filter(row => row.status === 'failed');
    const today = new Date().toISOString().slice(0, 10);
    const applicationsToday = applications.filter(row => String(row.created_at || '').slice(0, 10) === today).length;
    const collectionsToday = successful
      .filter(row => String(row.payment_date || row.updated_at || '').slice(0, 10) === today)
      .reduce((sum, row) => sum + Number(row.amount || 0), 0);
    const totalCollected = successful.reduce((sum, row) => sum + Number(row.amount || 0), 0);

    return NextResponse.json({
      source: 'supabase',
      generatedAt: new Date().toISOString(),
      summary: {
        totalApplications: applications.length,
        applicationsToday,
        totalTransactions: transactions.length,
        successfulPayments: successful.length,
        pendingPayments: pending.length,
        reviewRequiredPayments: reviewRequired.length,
        failedPayments: failed.length,
        totalCollected,
        collectionsToday,
      },
      applications: enrichedApplications,
      transactions: transactions.map(row => ({
        ...row,
        applicant_name: applications.find(app => app.checkout_request_id === row.checkout_request_id)?.applicant_name || '',
        course: applications.find(app => app.checkout_request_id === row.checkout_request_id)?.course || '',
      })),
    }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error) {
    console.error('[Admin Admissions Dashboard] Supabase query failed:', error.message);
    return NextResponse.json({
      error: error.message || 'Could not load admissions and payment records from Supabase.',
      code: 'SUPABASE_QUERY_FAILED',
    }, { status: 503 });
  }
}
