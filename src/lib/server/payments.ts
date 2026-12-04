import { randomUUID } from 'node:crypto';
import { db } from './store';

/*
  Money received against a booking (see the payments table in db/schema.sql).
  Payments taken at the hotel (cash, GPay, card, bank), recorded by the front desk. No online payments.
*/

export const METHODS = ['cash', 'gpay', 'card', 'bank', 'razorpay'] as const;
export type PaymentMethod = (typeof METHODS)[number];
export const KINDS = ['advance', 'payment'] as const;
export type PaymentKind = (typeof KINDS)[number];

export interface Payment {
  id: string;
  bookingId: string;
  place: string;
  amount: number; // rupees; negative = refund
  method: PaymentMethod;
  kind: PaymentKind;
  note: string;
  providerId: string | null;
  createdBy: string;
  createdAt: string;
}

const toPayment = (r: any): Payment => ({
  id: r.id,
  bookingId: r.booking_id,
  place: r.place,
  amount: r.amount,
  method: r.method,
  kind: r.kind || 'payment',
  note: r.note,
  providerId: r.provider_id,
  createdBy: r.created_by,
  createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at
});

/* All payments, or only one property's */
export async function listPayments(place?: string): Promise<Payment[]> {
  const rows = place
    ? await db()`SELECT * FROM payments WHERE place = ${place} ORDER BY created_at DESC`
    : await db()`SELECT * FROM payments ORDER BY created_at DESC`;
  return rows.map(toPayment);
}

export async function paidFor(bookingId: string): Promise<number> {
  const [row] = await db()`SELECT coalesce(sum(amount), 0)::int AS paid FROM payments WHERE booking_id = ${bookingId}`;
  return row.paid;
}

export async function addPayment(p: Omit<Payment, 'id' | 'createdAt' | 'providerId' | 'kind'> & { providerId?: string | null; kind?: PaymentKind }): Promise<Payment> {
  const [row] = await db()`
    INSERT INTO payments (id, booking_id, place, amount, method, kind, note, provider_id, created_by)
    VALUES (${randomUUID()}, ${p.bookingId}, ${p.place}, ${p.amount}, ${p.method}, ${p.kind || 'payment'}, ${p.note}, ${p.providerId ?? null}, ${p.createdBy})
    RETURNING *`;
  return toPayment(row);
}

/* What the guest owes: the final amount the desk agreed, else the website's quote (GST included) */
export const bookingTotal = (booking: any): number =>
  Number.isInteger(booking?.finalTotal) ? booking.finalTotal : Number(booking?.estimate?.total) || 0;

/* Paid so far against a booking, split into advance and everything else */
export async function paidSplit(bookingId: string): Promise<{ advance: number; other: number; paid: number }> {
  const [row] = await db()`
    SELECT coalesce(sum(amount) FILTER (WHERE kind = 'advance'), 0)::int AS advance,
           coalesce(sum(amount) FILTER (WHERE kind <> 'advance'), 0)::int AS other
    FROM payments WHERE booking_id = ${bookingId}`;
  return { advance: row.advance, other: row.other, paid: row.advance + row.other };
}
