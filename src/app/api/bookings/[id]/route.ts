import { NextRequest, NextResponse } from 'next/server';
import { getStore } from '@/lib/server/store';
import { bookingTotal, paidSplit } from '@/lib/server/payments';
import { bookingCode } from '@/lib/booking-code';

/*
  The guest's own confirmation (/booking/<id>). The id is a long random UUID that only the guest has,
  so this returns just what they need for their stay — no phone or email.
*/
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Booking not found.' }, { status: 404 });
  const b: any = await getStore().bookings.get(id);
  if (!b) return NextResponse.json({ error: 'Booking not found.' }, { status: 404 });
  return NextResponse.json(
    {
      id: b.id,
      code: bookingCode(b.id),
      name: b.name,
      place: b.place,
      floorName: b.floorName,
      roomName: b.roomName,
      rooms: b.rooms,
      roomNumbers: b.status === 'confirmed' ? b.roomNumbers || [] : [],
      arrival: b.arrival,
      departure: b.departure,
      guests: b.guests,
      estimate: b.estimate,
      total: bookingTotal(b),
      ...(await paidSplit(b.id)),
      status: b.status,
      createdAt: b.createdAt
    },
    { headers: { 'cache-control': 'no-store' } }
  );
}
