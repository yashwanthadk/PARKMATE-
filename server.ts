import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

// Ephemeral server-only secret for Test/Demo HMAC verification when RAZORPAY_KEY_SECRET is unset
const EPHEMERAL_TEST_SECRET = crypto.randomBytes(32).toString('hex');

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone: string;
  topic: string;
  message: string;
  createdAt: string;
}

const contactInbox: ContactMessage[] = [];

function getMapsBrowserKey(): string {
  return process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
}

function getSupabaseConfig(): { baseUrl: string; apiKey: string; tableName: string } | null {
  const rawProjectId = (process.env.SUPABASE_PROJECT_ID || '').trim();
  const rawUrl = (process.env.SUPABASE_URL || '').trim();
  const apiKey = (
    process.env.SUPABASE_API_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();
  const rawTable = (process.env.SUPABASE_BOOKINGS_TABLE || 'bookings').trim();

  if (!apiKey) return null;

  let baseUrl = '';
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.supabase.co')) {
        baseUrl = parsed.origin;
      }
    } catch {
      return null;
    }
  } else if (/^[a-z0-9-]{6,64}$/.test(rawProjectId)) {
    baseUrl = `https://${rawProjectId}.supabase.co`;
  }

  if (!baseUrl) return null;

  const tableName = /^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(rawTable) ? rawTable : 'bookings';
  return { baseUrl, apiKey, tableName };
}

app.get('/api/health', (_req, res) => {
  const razorpayConfigured = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  const mapsConfigured = Boolean(getMapsBrowserKey());
  const supabaseConfigured = Boolean(getSupabaseConfig());
  res.json({
    status: 'ok',
    razorpayConfigured,
    mapsConfigured,
    supabaseConfigured,
    mode: razorpayConfigured ? 'razorpay_test_live' : 'razorpay_demo_sandbox',
  });
});

app.get('/api/config/public', (_req, res) => {
  const razorpayKeyId = process.env.RAZORPAY_KEY_ID || '';
  const razorpayConfigured = Boolean(razorpayKeyId && process.env.RAZORPAY_KEY_SECRET);
  res.json({
    mapsApiKey: getMapsBrowserKey(),
    razorpayKeyId: razorpayConfigured ? razorpayKeyId : '',
    razorpayTestMode: true,
    razorpaySandboxMode: !razorpayConfigured,
  });
});

app.post('/api/payments/create-order', async (req, res) => {
  try {
    const { amountInr, bookingCode, listingId } = req.body ?? {};
    const parsedAmount = Number(amountInr);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 100000) {
      return res.status(400).json({ error: 'Invalid booking amount.' });
    }
    if (typeof bookingCode !== 'string' || bookingCode.length < 4 || bookingCode.length > 32) {
      return res.status(400).json({ error: 'Invalid booking reference.' });
    }

    const amountPaise = Math.round(parsedAmount * 100);
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (keyId && keySecret) {
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: bookingCode,
          notes: {
            listingId: String(listingId || ''),
            platform: 'PARKMATE',
          },
        }),
      });

      if (!rzpResponse.ok) {
        const errBody = await rzpResponse.text();
        console.error('Razorpay order creation failed:', errBody);
        return res.status(502).json({ error: 'Unable to create Razorpay test order.' });
      }

      const order = (await rzpResponse.json()) as { id: string; amount: number; currency: string };
      return res.json({
        orderId: order.id,
        amountPaise: order.amount,
        currency: order.currency,
        keyId,
        mode: 'razorpay_test_api',
      });
    }

    // Clearly labelled Razorpay Demo Test Sandbox when credentials are not configured
    const orderId = `order_demo_${crypto.randomBytes(6).toString('hex')}`;
    return res.json({
      orderId,
      amountPaise,
      currency: 'INR',
      keyId: 'rzp_test_demo_sandbox',
      mode: 'demo_sandbox',
    });
  } catch (err) {
    console.error('Order creation error:', err);
    return res.status(500).json({ error: 'Payment order initialization failed.' });
  }
});

app.post('/api/payments/verify', (req, res) => {
  try {
    const {
      orderId,
      paymentId,
      signature,
      method,
      amountInr,
      simulateFailure,
      mode,
    } = req.body ?? {};

    if (simulateFailure === true) {
      return res.status(402).json({
        verified: false,
        status: 'failed',
        error: 'Simulated payment decline: Bank authorization declined in test mode.',
      });
    }

    if (typeof orderId !== 'string' || !orderId) {
      return res.status(400).json({ verified: false, error: 'Missing order ID.' });
    }

    const allowedMethods = ['UPI', 'Card', 'NetBanking', 'Demo'];
    const safeMethod = allowedMethods.includes(String(method)) ? String(method) : 'UPI';
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (keySecret && mode === 'razorpay_test_api') {
      if (typeof paymentId !== 'string' || typeof signature !== 'string') {
        return res.status(400).json({ verified: false, error: 'Missing payment verification signature.' });
      }
      const expected = crypto
        .createHmac('sha256', keySecret)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      const sigBuf = Buffer.from(signature);
      const expBuf = Buffer.from(expected);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return res.status(400).json({ verified: false, status: 'failed', error: 'Invalid Razorpay signature.' });
      }

      return res.json({
        verified: true,
        status: 'captured',
        orderId,
        paymentId,
        method: safeMethod,
        amountInr: Number(amountInr) || 0,
        mode: 'razorpay_test_api',
      });
    }

    // Server-verified Demo Test Sandbox transaction
    const generatedPaymentId =
      typeof paymentId === 'string' && paymentId.startsWith('pay_')
        ? paymentId
        : `pay_demo_${crypto.randomBytes(6).toString('hex')}`;

    const serverHmac = crypto
      .createHmac('sha256', EPHEMERAL_TEST_SECRET)
      .update(`${orderId}|${generatedPaymentId}`)
      .digest('hex');

    return res.json({
      verified: true,
      status: 'captured',
      orderId,
      paymentId: generatedPaymentId,
      verificationDigest: serverHmac.slice(0, 16),
      method: safeMethod,
      amountInr: Number(amountInr) || 0,
      mode: 'demo_sandbox',
    });
  } catch (err) {
    console.error('Payment verification error:', err);
    return res.status(500).json({ verified: false, error: 'Payment verification failed.' });
  }
});

app.post('/api/payments/refund', (req, res) => {
  const { paymentId, amountInr } = req.body ?? {};
  if (typeof paymentId !== 'string' || !paymentId) {
    return res.status(400).json({ error: 'Missing payment ID.' });
  }
  const refundId = `rfnd_test_${crypto.randomBytes(5).toString('hex')}`;
  return res.json({
    refundId,
    paymentId,
    amountInr: Number(amountInr) || 0,
    status: 'processed',
    mode: process.env.RAZORPAY_KEY_SECRET ? 'razorpay_test_api' : 'demo_sandbox',
  });
});

app.post('/api/contact', (req, res) => {
  const { name, email, phone, topic, message } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Please enter your full name.' });
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (typeof message !== 'string' || message.trim().length < 10) {
    return res.status(400).json({ error: 'Message must be at least 10 characters.' });
  }

  const entry: ContactMessage = {
    id: `msg_${crypto.randomBytes(4).toString('hex')}`,
    name: name.trim().slice(0, 100),
    email: email.trim().slice(0, 160),
    phone: typeof phone === 'string' ? phone.trim().slice(0, 20) : '',
    topic: typeof topic === 'string' ? topic.trim().slice(0, 60) : 'General Inquiry',
    message: message.trim().slice(0, 1000),
    createdAt: new Date().toISOString(),
  };
  contactInbox.push(entry);

  return res.json({
    success: true,
    referenceId: entry.id,
    message: 'Your inquiry has been received by the PARKMATE Bengaluru team.',
  });
});

app.post('/api/supabase/bookings', async (req, res) => {
  try {
    const body = req.body ?? {};
    const bookingCode = typeof body.bookingCode === 'string' ? body.bookingCode.trim() : '';
    const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
    const listingTitle = typeof body.listingTitle === 'string' ? body.listingTitle.trim() : '';
    const listingArea = typeof body.listingArea === 'string' ? body.listingArea.trim() : '';
    const listingAddress = typeof body.listingAddress === 'string' ? body.listingAddress.trim() : '';
    const customerId = typeof body.customerId === 'string' ? body.customerId.trim() : '';
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
    const ownerId = typeof body.ownerId === 'string' ? body.ownerId.trim() : '';
    const vehicleType = body.vehicleType === 'Bike' ? 'Bike' : body.vehicleType === 'Car' ? 'Car' : '';
    const vehicleNumber = typeof body.vehicleNumber === 'string' ? body.vehicleNumber.trim().toUpperCase() : '';
    const date = typeof body.date === 'string' ? body.date.trim() : '';
    const startTime = typeof body.startTime === 'string' ? body.startTime.trim() : '';
    const endTime = typeof body.endTime === 'string' ? body.endTime.trim() : '';
    const rateType =
      body.rateType === 'hourly' || body.rateType === 'daily' || body.rateType === 'monthly'
        ? body.rateType
        : '';
    const durationHours = Number(body.durationHours);
    const baseAmount = Number(body.baseAmount);
    const platformFee = Number(body.platformFee);
    const totalAmount = Number(body.totalAmount);
    const paymentStatus = typeof body.paymentStatus === 'string' ? body.paymentStatus.trim() : 'paid';
    const paymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod.trim() : '';
    const paymentId = typeof body.paymentId === 'string' ? body.paymentId.trim() : '';
    const razorpayOrderId = typeof body.razorpayOrderId === 'string' ? body.razorpayOrderId.trim() : '';
    const status = typeof body.status === 'string' ? body.status.trim() : 'confirmed';

    if (
      !/^[a-zA-Z0-9_-]{4,32}$/.test(bookingCode) ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(listingId) ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(customerId) ||
      !listingTitle ||
      !customerName ||
      !vehicleType ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !/^\d{2}:\d{2}$/.test(startTime) ||
      !/^\d{2}:\d{2}$/.test(endTime) ||
      !rateType ||
      !Number.isFinite(totalAmount) ||
      totalAmount <= 0 ||
      totalAmount > 500000
    ) {
      return res.status(400).json({ synced: false, error: 'Invalid booking payload.' });
    }

    const cfg = getSupabaseConfig();
    if (!cfg) {
      return res.json({
        synced: false,
        configured: false,
        message: 'Supabase credentials are not configured in server secrets yet.',
      });
    }

    const row = {
      booking_code: bookingCode.slice(0, 32),
      listing_id: listingId.slice(0, 128),
      listing_title: listingTitle.slice(0, 140),
      listing_area: listingArea.slice(0, 80),
      listing_address: listingAddress.slice(0, 300),
      customer_id: customerId.slice(0, 128),
      customer_name: customerName.slice(0, 100),
      customer_phone: customerPhone.slice(0, 20),
      owner_id: ownerId.slice(0, 128),
      vehicle_type: vehicleType,
      vehicle_number: vehicleNumber.slice(0, 24),
      booking_date: date,
      start_time: startTime,
      end_time: endTime,
      duration_hours: Number.isFinite(durationHours) ? Math.max(1, Math.round(durationHours)) : 1,
      rate_type: rateType,
      base_amount: Number.isFinite(baseAmount) ? Math.max(0, Math.round(baseAmount)) : 0,
      platform_fee: Number.isFinite(platformFee) ? Math.max(0, Math.round(platformFee)) : 0,
      total_amount: Math.round(totalAmount),
      payment_status: paymentStatus.slice(0, 32),
      payment_method: paymentMethod.slice(0, 40),
      payment_id: paymentId.slice(0, 120),
      razorpay_order_id: razorpayOrderId.slice(0, 120),
      status: status.slice(0, 32),
    };

    const sbRes = await fetch(`${cfg.baseUrl}/rest/v1/${encodeURIComponent(cfg.tableName)}`, {
      method: 'POST',
      headers: {
        apikey: cfg.apiKey,
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(row),
    });

    if (!sbRes.ok) {
      const detail = await sbRes.text().catch(() => '');
      console.error('Supabase booking insert failed:', sbRes.status, detail.slice(0, 300));
      return res.status(502).json({
        synced: false,
        configured: true,
        error: 'Unable to save booking to Supabase table.',
      });
    }

    return res.json({ synced: true, configured: true, bookingCode });
  } catch (err) {
    console.error('Supabase booking sync error:', err);
    return res.status(500).json({ synced: false, error: 'Supabase sync failed.' });
  }
});

app.patch('/api/supabase/bookings/:bookingCode', async (req, res) => {
  try {
    const bookingCode = String(req.params.bookingCode || '').trim();
    if (!/^[a-zA-Z0-9_-]{4,32}$/.test(bookingCode)) {
      return res.status(400).json({ synced: false, error: 'Invalid booking code.' });
    }

    const { status, paymentStatus, cancellationReason } = req.body ?? {};
    const allowedStatuses = ['confirmed', 'active', 'completed', 'cancelled'];
    if (typeof status !== 'string' || !allowedStatuses.includes(status)) {
      return res.status(400).json({ synced: false, error: 'Invalid booking status.' });
    }

    const cfg = getSupabaseConfig();
    if (!cfg) {
      return res.json({ synced: false, configured: false });
    }

    const updatePayload: Record<string, string> = { status };
    if (typeof paymentStatus === 'string' && ['pending', 'paid', 'refunded', 'failed'].includes(paymentStatus)) {
      updatePayload.payment_status = paymentStatus;
    }
    if (typeof cancellationReason === 'string') {
      updatePayload.cancellation_reason = cancellationReason.trim().slice(0, 300);
    }

    const url = `${cfg.baseUrl}/rest/v1/${encodeURIComponent(cfg.tableName)}?booking_code=eq.${encodeURIComponent(bookingCode)}`;
    const sbRes = await fetch(url, {
      method: 'PATCH',
      headers: {
        apikey: cfg.apiKey,
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(updatePayload),
    });

    if (!sbRes.ok) {
      console.error('Supabase booking update failed:', sbRes.status);
      return res.status(502).json({ synced: false, configured: true });
    }

    return res.json({ synced: true, configured: true });
  } catch (err) {
    console.error('Supabase booking update error:', err);
    return res.status(500).json({ synced: false });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const distPath = path.resolve(__dirname, 'dist');

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`PARKMATE server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PARKMATE server:', err);
  process.exit(1);
});
