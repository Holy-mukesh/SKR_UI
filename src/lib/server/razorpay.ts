import { createHmac, timingSafeEqual } from 'node:crypto';
import { withPlaceLock } from './store';
import { HttpError, assertFree, assignRooms } from './validation';
import { addPayment, bookingTotal } from './payments';
import { db } from './store';

/*
  Razorpay online payment (full amount upfront).
  Keys live only in .env / Vercel: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET for the webhook.
  Without keys the site falls back to "request a booking, the desk calls back".
*/
export const HOLD_MINUTES = 15;

const keyId = () => process.env.RAZORPAY_KEY_ID || '';
const keySecret = () => process.env.RAZORPAY_KEY_SECRET || '';
export const razorpayEnabled = () => Boolean(keyId() && keySecret());

const sameHex = (a: string, b: string) => {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
};
const hmac = (secret: string, body: string) => createHmac('sha256', secret).update(body).digest('hex');

/* Create a Razorpay order for the booking's server-calculated total */
export async function createOrder(booking: any) {
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: 'Basic ' + Buffer.from(`${keyId()}:${keySecret()}`).toString('base64')
    },
    body: JSON.stringify({
      amount: bookingTotal(booking) * 100, // paise
      currency: 'INR',
      receipt: booking.id.slice(0, 40),
      notes: { bookingId: booking.id, place: booking.place }
    })
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data.id) {
    console.error('Razorpay order failed', res.status, data?.error?.description);
    throw new HttpError(502, 'Online payment is not available right now. Please try again, or reserve on WhatsApp.');
  }
  return { id: data.id as string, amount: data.amount as number, currency: data.currency as string, keyId: keyId() };
}

/* Checkout returns order id + payment id + signature; only someone with our secret can produce that signature */
export const checkoutSignatureOk = (orderId: string, paymentId: string, signature: string) =>
  !!(orderId && paymentId && signature) && sameHex(hmac(keySecret(), `${orderId}|${paymentId}`), signature);

export const webhookSignatureOk = (rawBody: string, signature: string) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  return !!(secret && signature) && sameHex(hmac(secret, rawBody), signature);
};

/*
  Money has arrived for a booking: save the payment and confirm the booking with room numbers.
  Safe to call twice (browser + webhook) — the payment id is unique.
  If the hold ran out and someone else took the room meanwhile, the booking stays 'new' (paid) for the desk to sort out.
*/
export async function markPaid(bookingId: string, paymentId: string, amountPaise?: number) {
  return withPlaceLock(await placeOf(bookingId), async tx => {
    const booking: any = await tx.bookings.get(bookingId);
    if (!booking) throw new HttpError(404, 'Booking not found.');
    if (booking.paymentId === paymentId) return booking; // already handled

    const amount = amountPaise != null ? Math.round(amountPaise / 100) : bookingTotal(booking);
    const [existing] = await db()`SELECT id FROM payments WHERE provider_id = ${paymentId}`;
    if (!existing) {
      await addPayment({ bookingId, place: booking.place, amount, method: 'razorpay', note: 'Paid online', createdBy: 'website', providerId: paymentId });
    }

    let status = 'confirmed';
    let numbers: string[] = [];
    try {
      await assertFree(booking, bookingId, undefined, tx);
      numbers = await assignRooms(booking, tx);
    } catch {
      status = 'new'; // paid, but the room went to someone else — the desk must call
    }
    return tx.bookings.update(bookingId, {
      status,
      paymentId,
      paidOnline: true,
      paidAt: new Date().toISOString(),
      holdUntil: null,
      roomNumbers: numbers,
      roomNumber: numbers.join(', '),
      note: status === 'new' ? `${booking.note ? booking.note + ' · ' : ''}PAID ONLINE but room no longer free — call the guest` : booking.note
    } as any);
  });
}

async function placeOf(bookingId: string) {
  const [row] = await db()`SELECT place FROM bookings WHERE id = ${bookingId}`;
  if (!row) throw new HttpError(404, 'Booking not found.');
  return row.place as string;
}
