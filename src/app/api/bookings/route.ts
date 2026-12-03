import { NextRequest, NextResponse } from 'next/server';
import { withPlaceLock, getStore } from '@/lib/server/store';
import { getClientIp, bookingLimit } from '@/lib/server/auth';
import { parseBooking, placeFloor } from '@/lib/server/validation';
import { HOLD_MINUTES, createOrder, razorpayEnabled } from '@/lib/server/razorpay';

/*
  With Razorpay keys: the booking starts 'pending' and holds the room for HOLD_MINUTES while the guest pays.
  Without keys: a plain 'new' request the desk calls back about.
*/
export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    bookingLimit.check(ip);
    const booking: any = parseBooking(await request.json());
    const online = razorpayEnabled();
    if (online) {
      booking.status = 'pending';
      booking.holdUntil = new Date(Date.now() + HOLD_MINUTES * 60_000).toISOString();
    }
    await withPlaceLock(booking.place, async store => {
      await placeFloor(booking, 'Sorry — this room was just booked for those dates. Please choose another room or other dates.', store);
      await store.bookings.add(booking);
    });
    bookingLimit.hit(ip);
    if (!online) return NextResponse.json({ id: booking.id }, { status: 201 });

    let order;
    try {
      order = await createOrder(booking);
    } catch (err) {
      await getStore().bookings.remove(booking.id); // free the hold straight away
      throw err;
    }
    await getStore().bookings.update(booking.id, { orderId: order.id } as any);
    return NextResponse.json(
      {
        id: booking.id,
        payment: { ...order, holdUntil: booking.holdUntil, prefill: { name: booking.name, contact: booking.phone, email: booking.email } }
      },
      { status: 201 }
    );
  } catch (err: any) {
    const status = err.status || (err.message?.includes('Too many') ? 429 : 400);
    return NextResponse.json({ error: err.message }, { status });
  }
}
