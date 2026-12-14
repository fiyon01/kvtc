export const runtime = 'nodejs';

import crypto from 'node:crypto';
import { setTransactionStatus } from '@/lib/mpesaStore';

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

export async function POST(req) {
  try {
    if (!validCallbackToken(req)) {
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
      const hasValidAmount = Number.isFinite(amount) && amount === 500;
      await setTransactionStatus(
        CheckoutRequestID,
        hasValidReceipt && hasValidAmount ? 'success' : 'confirming_receipt',
        hasValidReceipt && hasValidAmount
          ? 'Payment completed successfully'
          : 'Payment received. KVTC is verifying the receipt and the KSh 500 admission fee.',
        {
          checkoutRequestId: CheckoutRequestID,
          merchantRequestId: MerchantRequestID,
          paymentReference: hasValidReceipt ? receipt : '',
          paymentDate: parseTransactionDate(metadata.TransactionDate),
          paymentPhone: metadata.PhoneNumber ? String(metadata.PhoneNumber) : '',
          amount: hasValidAmount ? amount : null,
        }
      );
    } else {
      await setTransactionStatus(CheckoutRequestID, "failed", ResultDesc || "Payment failed", {
        checkoutRequestId: CheckoutRequestID,
        merchantRequestId: MerchantRequestID,
        resultCode: ResultCode,
      });
    }

    return Response.json({ message: "OK" });
  } catch (err) {
    console.error("[M-PESA Callback] Error:", err);
    return Response.json({ message: "Callback processing failed" }, { status: 500 });
  }
}
