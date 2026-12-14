export const runtime = 'nodejs';

import crypto from 'node:crypto';
import { getTransactionStatus, setTransactionStatus } from '@/lib/mpesaStore';

function validCallbackToken(req) {
  const passkey = process.env.MPESA_PASSKEY;
  if (!passkey) return false;
  const supplied = new URL(req.url).searchParams.get('token') || '';
  const expected = crypto.createHmac('sha256', passkey).update('kvtc-mpesa-callback').digest('hex');
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function parseTransactionDate(value) {
  const raw = String(value || '');
  if (!/^\d{14}$/.test(raw)) return new Date().toISOString();
  const year = Number(raw.slice(0, 4));
  const month = Number(raw.slice(4, 6)) - 1;
  const day = Number(raw.slice(6, 8));
  const hour = Number(raw.slice(8, 10));
  const minute = Number(raw.slice(10, 12));
  const second = Number(raw.slice(12, 14));
  return new Date(Date.UTC(year, month, day, hour - 3, minute, second)).toISOString();
}

export async function GET() {
  return Response.json({
    ok: true,
    service: 'kvtc-mpesa-callback',
    accepts: 'POST',
  });
}

export async function POST(req) {
  try {
    const requestUrl = new URL(req.url);
    console.info('[M-PESA Callback] Request received:', {
      method: 'POST',
      pathname: requestUrl.pathname,
      hasToken: requestUrl.searchParams.has('token'),
      contentType: req.headers.get('content-type') || '',
      receivedAt: new Date().toISOString(),
    });

    if (!validCallbackToken(req)) {
      console.warn('[M-PESA Callback] Rejected callback: invalid or missing token.', {
        passkeyConfigured: Boolean(process.env.MPESA_PASSKEY),
        tokenProvided: requestUrl.searchParams.has('token'),
      });
      return Response.json({ message: 'Unauthorized callback' }, { status: 401 });
    }
    const body = await req.json();
    const { Body } = body;

    if (!Body || !Body.stkCallback) {
      return Response.json({ message: "Invalid callback payload" }, { status: 400 });
    }

    const {
      CheckoutRequestID,
      MerchantRequestID,
      ResultCode,
      ResultDesc,
      CallbackMetadata,
    } = Body.stkCallback;

    if (!CheckoutRequestID) {
      return Response.json({ message: 'Missing CheckoutRequestID' }, { status: 400 });
    }

    const metadata = Object.fromEntries(
      (CallbackMetadata?.Item || [])
        .filter((item) => item?.Name)
        .map((item) => [item.Name, item.Value])
    );

    if (String(ResultCode) === '0') {
      const receipt = String(metadata.MpesaReceiptNumber || '').trim().toUpperCase();
      const amount = Number(metadata.Amount);
      const hasValidReceipt = /^[A-Z0-9]{8,16}$/.test(receipt);
      const hasPositiveAmount = Number.isFinite(amount) && amount > 0;
      const existing = await getTransactionStatus(CheckoutRequestID);
      const expectedAmount = Number(existing.amount);
      // Compare the callback with the amount recorded for this checkout. Production
      // STK initiation independently enforces the official KSh 500 admission fee.
      // If the callback races ahead of STK persistence, production still requires 500;
      // sandbox/testing accepts the positive amount returned by Safaricom.
      const hasMatchingAmount = hasPositiveAmount && (
        Number.isFinite(expectedAmount) && expectedAmount > 0
          ? amount === expectedAmount
          : process.env.MPESA_ENV === 'production'
            ? amount === 500
            : true
      );
      const paymentStatus = hasValidReceipt && hasMatchingAmount
        ? 'success'
        : hasValidReceipt && hasPositiveAmount
          ? 'review_required'
          : 'confirming_receipt';
      const paymentMessage = paymentStatus === 'success'
        ? 'Payment completed successfully'
        : paymentStatus === 'review_required'
          ? 'Safaricom confirmed payment, but the amount differs from the expected checkout amount. KVTC review is required.'
          : 'Payment received. Waiting for a valid M-PESA receipt and amount verification.';
      await setTransactionStatus(
        CheckoutRequestID,
        paymentStatus,
        paymentMessage,
        {
          checkoutRequestId: CheckoutRequestID,
          merchantRequestId: MerchantRequestID,
          paymentReference: hasValidReceipt ? receipt : '',
          paymentDate: parseTransactionDate(metadata.TransactionDate),
          paymentPhone: metadata.PhoneNumber ? String(metadata.PhoneNumber) : '',
          amount: hasPositiveAmount ? amount : null,
        }
      );
    } else {
      await setTransactionStatus(CheckoutRequestID, "failed", ResultDesc || "Payment failed", {
        checkoutRequestId: CheckoutRequestID,
        merchantRequestId: MerchantRequestID,
        resultCode: ResultCode,
      });
    }

    console.info('[M-PESA Callback] Processed:', {
      resultCode: String(ResultCode),
      paymentConfirmed: String(ResultCode) === '0',
      receiptPresent: Boolean(metadata.MpesaReceiptNumber),
      amountReceived: Number.isFinite(Number(metadata.Amount)) ? Number(metadata.Amount) : null,
      processedAt: new Date().toISOString(),
    });

    return Response.json({ message: "OK" });
  } catch (err) {
    console.error("[M-PESA Callback] Error:", err);
    return Response.json({ message: "Callback processing failed" }, { status: 500 });
  }
}
