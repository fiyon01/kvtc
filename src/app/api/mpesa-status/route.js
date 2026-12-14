export const runtime = 'nodejs';

import { getTransactionStatus, setTransactionStatus } from '@/lib/mpesaStore';
import { rateLimit } from '@/lib/rateLimit';
import {
  createMpesaPassword,
  darajaRequest,
  getDarajaToken,
  mpesaTimestamp,
  readDarajaResponse,
} from '@/lib/mpesaDaraja';

function isPendingResponse(data) {
  const text = `${data?.errorMessage || ''} ${data?.ResponseDescription || ''} ${data?.ResultDesc || ''}`.toLowerCase();
  return (
    text.includes('being processed') ||
    text.includes('processing') ||
    text.includes('pending') ||
    data?.errorCode === '500.001.1001'
  );
}

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const checkoutId = searchParams.get('CheckoutRequestID');

  if (!checkoutId) {
    return Response.json({ status: "error", message: "Missing CheckoutRequestID" }, { status: 400 });
  }

  let stored;
  try {
    stored = await getTransactionStatus(checkoutId);
  } catch (error) {
    console.error('[M-PESA Status] Persistent store unavailable:', error.message);
    return Response.json({ status: 'service_error', message: 'Payment verification is temporarily unavailable. Please contact the institution; do not pay again.' }, { status: 503 });
  }
  if (stored.status === 'failed' || stored.status === 'review_required') {
    return Response.json(stored);
  }

  if (stored.status === 'success') {
    if (stored.paymentReference) {
      return Response.json(stored);
    }

    return Response.json({
      ...stored,
      status: 'confirming_receipt',
      message: 'Payment completed. Waiting for the M-PESA receipt number.',
    });
  }

  // A receipt means the callback has already arrived. Never spend another
  // Daraja query (or risk a duplicate charge) while its amount is reconciled.
  if (stored.paymentReference) {
    return Response.json({
      ...stored,
      status: 'review_required',
      message: 'M-PESA receipt received. KVTC is reconciling this payment; do not pay again.',
    });
  }

  const shortcode = process.env.MPESA_SHORTCODE;
  const passkey = process.env.MPESA_PASSKEY;
  if (!shortcode || !passkey || !process.env.MPESA_CONSUMER_KEY || !process.env.MPESA_CONSUMER_SECRET) {
    return Response.json(stored.status === 'unknown'
      ? { status: 'pending', message: 'Waiting for M-PESA confirmation' }
      : stored
    );
  }

  // Daraja documents a strict burst ceiling. Keep this process-level guard
  // as a second line of defence; the browser also backs off between polls.
  const queryBudget = rateLimit('mpesa-stk-query-global', { limit: 3, windowMs: 10_000 });
  if (!queryBudget.allowed) {
    return Response.json({
      ...stored,
      status: 'pending',
      message: 'Safaricom is processing verification requests. We will retry shortly.',
      retryAfterSeconds: Math.max(20, queryBudget.retryAfter || 20),
    });
  }

  try {
    const { token, base } = await getDarajaToken();
    const timestamp = mpesaTimestamp();
    const response = await darajaRequest(`${base}/mpesa/stkpushquery/v1/query`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: createMpesaPassword(shortcode, passkey, timestamp),
        Timestamp: timestamp,
        CheckoutRequestID: checkoutId,
      }),
    });
    const data = await readDarajaResponse(response);

    const faultText = String(data?.fault?.faultstring || data?.errorMessage || '');
    const spikeArrest = /spike arrest|ratelimit|rate limit/i.test(faultText)
      || data?.fault?.detail?.errorcode === 'policies.ratelimit.SpikeArrestViolation';
    if (spikeArrest || (!response.ok && !isPendingResponse(data))) {
      console.warn('[M-PESA Status] Daraja query failed; preserving pending state:', {
        httpStatus: response.status,
        fault: data?.fault?.detail?.errorcode || null,
        spikeArrest,
      });
      return Response.json({
        ...stored,
        status: 'pending',
        message: spikeArrest
          ? 'Safaricom is rate-limiting verification requests. We will retry more slowly.'
          : 'Waiting for M-PESA confirmation. Do not make another payment.',
        retryAfterSeconds: spikeArrest ? 30 : 20,
      });
    }

    if (isPendingResponse(data)) {
      return Response.json({
        ...stored,
        status: 'pending',
        message: 'Waiting for the customer to complete the M-PESA prompt',
        retryAfterSeconds: 20,
      });
    }

    if (String(data.ResultCode) === '0') {
      const success = {
        checkoutRequestId: checkoutId,
        paymentReference: stored.paymentReference || '',
        paymentDate: stored.paymentDate || new Date().toISOString(),
        paymentPhone: stored.phone || '',
        amount: stored.amount,
        queryConfirmedAt: new Date().toISOString(),
      };
      await setTransactionStatus(checkoutId, 'confirming_receipt', 'Payment completed. Waiting for the M-PESA callback receipt.', success);
      return Response.json({
        ...success,
        status: 'confirming_receipt',
        message: 'Payment completed. Waiting for the M-PESA receipt number.',
      });
    }

    if (data.ResultCode !== undefined) {
      // SENIOR FIX: Only permanently mark as failed in DB if it's explicitly cancelled (1032) or other fatal errors.
      // If it's a timeout (1037), we return failed to the frontend, but we don't pollute the DB. 
      // This allows a late-arriving webhook to cleanly overwrite the DB state to 'success'.
      const isTimeout = String(data.ResultCode) === '1037';
      if (!isTimeout) {
        await setTransactionStatus(checkoutId, 'failed', data.ResultDesc || 'Payment was not completed', {
          resultCode: data.ResultCode,
        });
      }
      
      return Response.json({
        status: 'failed',
        message: data.ResultDesc || 'Payment was not completed',
        isTimeout
      });
    }

    return Response.json({
      ...stored,
      status: 'pending',
      message: 'Waiting for M-PESA confirmation',
      retryAfterSeconds: 20,
    });
  } catch (error) {
    console.error('[M-PESA Status] Query error:', error);

    if (error.code === 'MPESA_AUTH_FAILED' || error.code === 'MPESA_NOT_CONFIGURED') {
      console.warn('[M-PESA Status] Auth error, falling back to pending:', error.message);
      return Response.json({
        ...stored,
        status: 'pending',
        message: 'Waiting for M-PESA confirmation',
      });
    }

    return Response.json({
      ...stored,
      status: 'pending',
      message: 'Waiting for M-PESA confirmation',
    });
  }
}
