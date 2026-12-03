import { NextRequest, NextResponse } from 'next/server';
import { markPaid, webhookSignatureOk } from '@/lib/server/razorpay';
import { db } from '@/lib/server/store';

/*
  Razorpay calls this when a payment is captured — it confirms the booking even if the guest closed the tab.
  Set it up in Razorpay → Webhooks: URL https://<your-site>/api/razorpay/webhook, event payment.captured,
  and put the same secret in RAZORPAY_WEBHOOK_SECRET.
*/
export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!webhookSignatureOk(raw, request.headers.get('x-razorpay-signature') || '')) {
    return NextResponse.json({ error: 'Bad signature.' }, { status: 400 });
  }
  const event = JSON.parse(raw);
  const payment = event?.payload?.payment?.entity;
  let bookingId = payment?.notes?.bookingId;
  if (!bookingId && payment?.order_id) {
    const [row] = await db()`SELECT id FROM bookings WHERE data->>'orderId' = ${payment.order_id}`;
    bookingId = row?.id;
  }
  if (event?.event === 'payment.captured' && bookingId) {
    try {
      await markPaid(bookingId, payment.id, payment.amount);
    } catch (err: any) {
      if (err.status !== 404) throw err;
    }
  }
  return NextResponse.json({ ok: true });
}
