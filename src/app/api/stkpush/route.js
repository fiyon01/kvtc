export const runtime = 'nodejs';

import crypto from 'node:crypto';
import { findTransactionByIdempotencyKey, setTransactionStatus, isMpesaStoreConfigured } from '@/lib/mpesaStore';
import { rateLimit, requestIp } from '@/lib/rateLimit';
import {
  createMpesaPassword,
  darajaRequest,
  getDarajaToken,
  mpesaTimestamp,
  normalizeMpesaPhone,
  readDarajaResponse,
} from '@/lib/mpesaDaraja';

const stkRequests = globalThis.__kvtcStkRequests || new Map();
globalThis.__kvtcStkRequests = stkRequests;

/**
 * M-PESA STK Push API Route
 *
 * Reads credentials from environment variables:
 *   MPESA_CONSUMER_KEY
 *   MPESA_CONSUMER_SECRET
 *   MPESA_SHORTCODE
 *   MPESA_PASSKEY
 *   MPESA_CALLBACK_URL    (e.g. https://yourdomain.com/api/mpesa-callback)
 *   MPESA_ENV             "sandbox" | "production" (defaults to sandbox)
 *
 * If any credential is missing → returns mock success so the UI still works
 * during development without credentials.
 */

export async function POST(req) {
  try {
    const attempt = rateLimit(`stk:${requestIp(req)}`, {
      limit: 5,
      windowMs: 10 * 60 * 1000,
    });
    if (!attempt.allowed) {
      return Response.json({ error: 'Too many payment requests. Please wait before trying again.' }, {
        status: 429,
        headers: { 'Retry-After': String(attempt.retryAfter) },
      });
    }
    const { phone, amount, idempotencyKey, application } = await req.json();
    const numericAmount = Number(amount);

    if (
      !idempotencyKey ||
      !application?.name?.trim() ||
      !application?.idNo?.trim() ||
      !application?.course?.trim()
    ) {
      return Response.json({
        error: 'Complete and validate the admission form before requesting payment.',
      }, { status: 400 });
    }

    if (!Number.isFinite(numericAmount) || numericAmount < 1) {
      return Response.json({ error: 'Enter a valid payment amount of at least KSh 1' }, { status: 400 });
    }

    const previousRequest = stkRequests.get(idempotencyKey);
    if (previousRequest && Date.now() - previousRequest.createdAt < 10 * 60 * 1000) {
      return Response.json({
        ...previousRequest.response,
        duplicate: true,
        message: 'An STK prompt was already sent for this payment attempt.',
      });
    }

    const consumerKey    = process.env.MPESA_CONSUMER_KEY;
    const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
    const shortcode      = process.env.MPESA_SHORTCODE;
    const passkey        = process.env.MPESA_PASSKEY;
    const callbackUrl    = process.env.MPESA_CALLBACK_URL?.trim();

    if (process.env.MPESA_ENV === 'production' && numericAmount !== 500) {
      return Response.json({ error: 'The KVTC admission application fee is KSh 500.' }, { status: 400 });
    }

    // A paid STK request is not useful if Safaricom cannot deliver its result.
    // Never silently send callbacks to a placeholder or an unintended host.
    const hasDarajaCredentials = Boolean(consumerKey && consumerSecret && shortcode && passkey);
    if (hasDarajaCredentials) {
      if (!callbackUrl) {
        console.error('[STK Push] MPESA_CALLBACK_URL is missing; refusing to initiate payment.');
        return Response.json({
          error: 'Payment service is not fully configured. Please contact the institution; no payment was initiated.',
          code: 'MPESA_CALLBACK_URL_NOT_CONFIGURED',
        }, { status: 503 });
      }

      let callbackEndpoint;
      try {
        callbackEndpoint = new URL(callbackUrl);
      } catch {
        return Response.json({
          error: 'Payment service callback URL is invalid. Please contact the institution; no payment was initiated.',
          code: 'MPESA_CALLBACK_URL_INVALID',
        }, { status: 503 });
      }

      const callbackPath = callbackEndpoint.pathname.endsWith('/') ? callbackEndpoint.pathname.slice(0, -1) : callbackEndpoint.pathname;
      if (
        callbackEndpoint.protocol !== 'https:' ||
        !callbackEndpoint.hostname ||
        callbackEndpoint.hostname === 'yourdomain.com' ||
        callbackEndpoint.hostname === 'localhost' ||
        callbackEndpoint.username ||
        callbackEndpoint.password ||
        callbackPath !== '/api/mpesa-callback'
      ) {
        console.error('[STK Push] MPESA_CALLBACK_URL failed validation:', {
          protocol: callbackEndpoint.protocol,
          hostname: callbackEndpoint.hostname,
          pathname: callbackEndpoint.pathname,
        });
        return Response.json({
          error: 'Payment service callback URL is not a valid public HTTPS KVTC callback endpoint. Please contact the institution; no payment was initiated.',
          code: 'MPESA_CALLBACK_URL_INVALID',
        }, { status: 503 });
      }

      console.info('[STK Push] Callback endpoint configured:', {
        origin: callbackEndpoint.origin,
        pathname: callbackPath,
      });
    }

    if (consumerKey && consumerSecret && shortcode && passkey) {
      if (!isMpesaStoreConfigured()) {
        return Response.json({ error: 'Persistent payment storage is not configured. Please contact the institution.' }, { status: 503 });
      }
      const existingAttempt = await findTransactionByIdempotencyKey(idempotencyKey);
      if (existingAttempt) {
        return Response.json({
          CheckoutRequestID: existingAttempt.checkoutRequestId,
          MerchantRequestID: existingAttempt.merchantRequestId,
          duplicate: true,
          message: 'An STK prompt already exists for this payment attempt.',
        });
      }
    }

    // ── MOCK MODE ─────────────────────────────────────────────
    if (!consumerKey || !consumerSecret || !shortcode || !passkey) {
      console.warn('[STK Push] Running in MOCK mode – no credentials set.');
      // Simulate a 1-second processing delay then success
      await new Promise((r) => setTimeout(r, 1000));
      return Response.json({
        mock: true,
        message: 'Mock STK push initiated. Enter your M-PESA PIN on your phone.',
        CheckoutRequestID: 'MOCK-' + Date.now(),
      });
    }

    // ── REAL DARAJA FLOW ──────────────────────────────────────
    const { token, base } = await getDarajaToken();

    const ts = mpesaTimestamp();
    const password = createMpesaPassword(shortcode, passkey, ts);

    const normalizedPhone = normalizeMpesaPhone(phone);
    const securedCallbackUrl = new URL(callbackUrl);
    securedCallbackUrl.searchParams.set(
      'token',
      crypto.createHmac('sha256', passkey).update('kvtc-mpesa-callback').digest('hex'),
    );

    const body = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: ts,
      TransactionType: 'CustomerPayBillOnline',
      Amount: numericAmount,
      PartyA: normalizedPhone,
      PartyB: shortcode,
      PhoneNumber: normalizedPhone,
      CallBackURL: securedCallbackUrl.toString(),
      AccountReference: 'KVTC-ADMISSION',
      TransactionDesc: 'Kinoo VTC Application Fee',
    };

    const stkRes = await darajaRequest(`${base}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const stkData = await readDarajaResponse(stkRes);

    if (!stkRes.ok || stkData.ResponseCode !== '0') {
      const errMsg =
        stkData.errorMessage ||
        stkData.ResponseDescription ||
        stkData.ResultDesc ||
        `STK Push request failed (HTTP ${stkRes.status})`;
      console.error('[STK Push] Daraja rejected STK push:', stkRes.status, JSON.stringify(stkData));
      return Response.json({ error: errMsg }, { status: 400 });
    }

    await setTransactionStatus(
      stkData.CheckoutRequestID,
      'pending',
      'STK push sent. Waiting for the customer to enter their M-PESA PIN.',
      {
        checkoutRequestId: stkData.CheckoutRequestID,
        merchantRequestId: stkData.MerchantRequestID,
        phone: normalizedPhone,
        amount: numericAmount,
        initiatedAt: new Date().toISOString(),
        idempotencyKey,
      }
    );

    const responsePayload = {
      message: 'STK Push sent. Please enter your M-PESA PIN.',
      CheckoutRequestID: stkData.CheckoutRequestID,
      MerchantRequestID: stkData.MerchantRequestID,
    };
    stkRequests.set(idempotencyKey, {
      createdAt: Date.now(),
      response: responsePayload,
    });

    return Response.json(responsePayload);

  } catch (err) {
    console.error('[STK Push] Error:', err.code, err.message, err.status);
    if (err.code === 'MPESA_NOT_CONFIGURED') {
      return Response.json({
        error: 'M-PESA payment is not configured on this server. Contact the institution.',
        code: err.code,
      }, { status: 503 });
    }
    if (err.code === 'MPESA_AUTH_FAILED') {
      return Response.json({
        error: `M-PESA authentication failed (HTTP ${err.status || '?'}). Please try again in a moment or contact the institution.`,
        code: err.code,
      }, { status: 503 });
    }
    return Response.json({
      error: err.message || 'Payment request failed. Please try again.',
      code: err.code || 'MPESA_REQUEST_FAILED',
    }, { status: 500 });
  }
}
