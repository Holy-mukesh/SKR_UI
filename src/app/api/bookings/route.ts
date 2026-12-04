import { NextRequest, NextResponse } from 'next/server';
import { withPlaceLock } from '@/lib/server/store';
import { getClientIp, bookingLimit } from '@/lib/server/auth';
import { parseBooking, placeFloor } from '@/lib/server/validation';

/*
  A guest's booking request from /reserve. No payment online: it is saved as 'new',
  shows up in admin (with its booking ID) and the front desk calls the guest to confirm.
*/
export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    bookingLimit.check(ip);
    const booking: any = parseBooking(await request.json());
    // The lock stops two requests racing for the last room; the server picks the floor
    await withPlaceLock(booking.place, async store => {
      await placeFloor(booking, 'Sorry — this room was just booked for those dates. Please choose another room or other dates.', store);
      await store.bookings.add(booking);
    });
    bookingLimit.hit(ip);
    return NextResponse.json({ id: booking.id }, { status: 201 });
  } catch (err: any) {
    const status = err.status || (err.message?.includes('Too many') ? 429 : 400);
    return NextResponse.json({ error: err.message }, { status });
  }
}
