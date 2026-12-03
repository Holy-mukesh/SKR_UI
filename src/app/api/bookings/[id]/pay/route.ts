import { NextRequest, NextResponse } from 'next/server';
import { getStore } from '@/lib/server/store';
import { text } from '@/lib/server/validation';
import { checkoutSignatureOk, markPaid } from '@/lib/server/razorpay';

/* Razorpay checkout finished in the browser: { orderId, paymentId, signature } */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const orderId = text(body?.orderId, 60);
  const paymentId = text(body?.paymentId, 60);
  const signature = text(body?.signature, 200);

  const booking: any = await getStore().bookings.get(id);
  if (!booking || booking.orderId !== orderId) return NextResponse.json({ error: 'Booking not found.' }, { status: 404 });
  if (!checkoutSignatureOk(orderId, paymentId, signature)) {
    return NextResponse.json({ error: 'We could not verify this payment. If money was taken, please call us.' }, { status: 400 });
  }
  try {
    const saved: any = await markPaid(id, paymentId);
    return NextResponse.json({ status: saved.status, roomNumbers: saved.roomNumbers || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: err.status || 500 });
  }
}
