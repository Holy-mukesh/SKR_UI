import { NextRequest, NextResponse } from 'next/server';
import { verifyAdmin, canAccess } from '@/lib/server/auth';
import { getStore } from '@/lib/server/store';
import { text } from '@/lib/server/validation';
import { KINDS, METHODS, addPayment, bookingTotal, listPayments, paidFor } from '@/lib/server/payments';

/* Payments the signed-in admin may see (a property admin: only their own property) */
export async function GET(request: NextRequest) {
  const user = await verifyAdmin(request);
  if (!user) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 });
  return NextResponse.json(await listPayments(user.place ?? undefined));
}

/* Record a payment taken at the desk: { bookingId, amount, method, note } */
export async function POST(request: NextRequest) {
  const user = await verifyAdmin(request);
  if (!user) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 });

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const bookingId = text(body?.bookingId, 80);
  const amount = Number(body?.amount);
  const method = body?.method;
  const kind = KINDS.includes(body?.kind) ? body.kind : 'payment';

  // Only payments taken at the hotel; the website takes no money
  if (!METHODS.includes(method) || method === 'razorpay') {
    return NextResponse.json({ error: 'Choose how the guest paid: cash, GPay, card or bank transfer.' }, { status: 400 });
  }
  if (!Number.isInteger(amount) || amount <= 0) {
    return NextResponse.json({ error: 'Enter the amount in whole rupees.' }, { status: 400 });
  }

  const booking = await getStore().bookings.get(bookingId);
  if (!booking) return NextResponse.json({ error: 'Booking not found.' }, { status: 404 });
  if (!canAccess(user, booking.place)) {
    return NextResponse.json({ error: 'This record belongs to another property.' }, { status: 403 });
  }

  const balance = bookingTotal(booking) - (await paidFor(bookingId));
  if (amount > balance) {
    return NextResponse.json(
      { error: balance > 0 ? `That's more than the balance due (₹${balance.toLocaleString('en-IN')}).` : 'This booking is already fully paid.' },
      { status: 409 }
    );
  }

  const payment = await addPayment({
    bookingId,
    place: booking.place,
    amount,
    method,
    kind,
    note: text(body?.note, 200),
    createdBy: user.username
  });
  return NextResponse.json(payment, { status: 201 });
}
