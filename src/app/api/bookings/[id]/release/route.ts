import { NextRequest, NextResponse } from 'next/server';
import { getStore } from '@/lib/server/store';

/* The guest closed the payment window: drop the unpaid hold so they (or anyone) can book again */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = getStore();
  const booking: any = await store.bookings.get(id);
  if (booking?.status === 'pending' && !booking.paymentId) {
    await store.bookings.update(id, { status: 'cancelled', holdUntil: null, note: 'Payment not completed' } as any);
  }
  return new NextResponse(null, { status: 204 });
}
