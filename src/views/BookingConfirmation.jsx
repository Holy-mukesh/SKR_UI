'use client';

import { useEffect, useState } from 'react';
import Page from '../components/Page';
import SiteLink from '../components/SiteLink';
import { api } from '../lib/api';
import { venues, contact, rupees } from '../data/venues';
import { policyPath } from '../data/policies';

const fmt = v => new Date(v + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const issued = v => new Date(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const STATUS = {
  confirmed: ['Confirmed', 'ok'],
  new: ['Request received — awaiting confirmation', 'wait'],
  cancelled: ['Cancelled', 'off']
};
const tel = p => `tel:${p.replace(/\s/g, '')}`;

/* Addresses printed on the bill, per property */
const ADDRESS = {
  kodaikanal: 'Adventure Resort, Vilpatti, Kodaikanal, Tamil Nadu',
  arapalayam: '47, D.D. Main Road, Arappalayam, Madurai 625016, Tamil Nadu',
  kochadai: 'Annai Bharath community, Kochadai, Madurai, Tamil Nadu'
};

/* /booking/<id> — the guest's booking confirmation, laid out as a bill to save, print or screenshot */
export default function BookingConfirmation({ id }) {
  const [b, setB] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/bookings/${id}`).then(setB).catch(err => setError(err.message || 'Booking not found.'));
  }, [id]);

  const venue = b && venues.find(v => v.id === b.place);
  const [label, tone] = (b && STATUS[b.status]) || ['', ''];
  const est = b?.estimate || {};
  const total = b ? b.total ?? est.total ?? 0 : 0;
  const due = b ? Math.max(0, total - b.paid) : 0;
  const unit = b?.place === 'kochadai' ? 'day' : 'night';

  return (
    <Page>
      <section className="bk">
        {!b && !error && <div className="bk__loading" role="status"><span className="spinner" aria-hidden="true" /><p>Loading your booking…</p></div>}

        {error && (
          <div className="bill bill--small">
            <h1 className="bill__doc">Booking not found</h1>
            <p>Please check the link, or call us on <a href={tel(contact.phones[0])}>{contact.phones[0]}</a>.</p>
          </div>
        )}

        {b && (
          <>
            <article className="bill">
              <header className="bill__top">
                <div className="bill__brand">
                  <img src="/assets/logo-crest.webp" alt="" />
                  <div>
                    <p className="bill__company">SKR Sivabhagya</p>
                    <p className="bill__addr">{venue?.type} · {ADDRESS[b.place]}</p>
                    <p className="bill__addr">{contact.phones.join(' · ')} · {contact.email}</p>
                  </div>
                </div>
                <div className="bill__meta">
                  <h1 className="bill__doc">{b.status === 'confirmed' ? 'Booking Confirmation' : 'Booking Request'}</h1>
                  <dl>
                    <div><dt>Booking ID</dt><dd className="bill__id">{b.code}</dd></div>
                    <div><dt>Date</dt><dd>{issued(b.createdAt)}</dd></div>
                    <div><dt>Status</dt><dd><span className={`bill__status bill__status--${tone}`}>{label}</span></dd></div>
                  </dl>
                </div>
              </header>

              <div className="bill__parties">
                <div>
                  <h2>Guest</h2>
                  <p className="bill__strong">{b.name}</p>
                  <p>{plural(b.guests, 'guest')}</p>
                </div>
                <div>
                  <h2>Stay</h2>
                  <p className="bill__strong">{venue?.booking || b.place}</p>
                  <p>Check-in: {fmt(b.arrival)}, from 12:00 noon</p>
                  <p>Check-out: {fmt(b.departure)}, by 11:00 am</p>
                </div>
              </div>

              <table className="bill__table">
                <thead>
                  <tr><th>Description</th><th className="num">Rate</th><th className="num">Qty</th><th className="num">Amount</th></tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <b>{b.roomName}</b>
                      <small>
                        {plural(b.rooms, 'room')} × {plural(est.nights || 1, unit)}
                        {b.floorName ? ` · ${b.floorName}` : ''}
                        {b.roomNumbers.length ? ` · Room ${b.roomNumbers.join(', ')}` : ''}
                      </small>
                    </td>
                    <td className="num">{rupees(est.nightly || 0)}</td>
                    <td className="num">{(b.rooms || 1) * (est.nights || 1)}</td>
                    <td className="num">{rupees(est.subtotal || 0)}</td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr><td colSpan={3}>Subtotal</td><td className="num">{rupees(est.subtotal || 0)}</td></tr>
                  <tr><td colSpan={3}>GST @ {Math.round((est.gstRate || 0) * 100)}%</td><td className="num">{rupees(est.gst || 0)}</td></tr>
                  <tr className={total === est.total ? 'bill__grand' : undefined}><td colSpan={3}>{total === est.total ? 'Total' : 'Estimate'}</td><td className="num">{rupees(est.total || 0)}</td></tr>
                  {total !== est.total && <tr className="bill__grand"><td colSpan={3}>Final amount (agreed with the hotel)</td><td className="num">{rupees(total)}</td></tr>}
                  {b.advance > 0 && <tr><td colSpan={3}>Advance paid</td><td className="num">− {rupees(b.advance)}</td></tr>}
                  {b.other > 0 && <tr><td colSpan={3}>Paid at the hotel</td><td className="num">− {rupees(b.other)}</td></tr>}
                  <tr className="bill__due"><td colSpan={3}>{due > 0 ? 'Payable at the hotel' : 'Balance due'}</td><td className="num">{rupees(due)}</td></tr>
                </tfoot>
              </table>

              <div className="bill__notes">
                <h2>Please note</h2>
                <ul>
                  {b.status === 'new' && <li><b>This is a booking request.</b> Our front desk will call you on the number you gave to confirm your room. No payment is taken online.</li>}
                  <li>Payment is made at the hotel (cash, UPI or card). Amounts shown are estimates including GST.</li>
                  <li>A valid government photo ID is required for every adult guest at check-in.</li>
                  <li>Show this confirmation (printed or on your phone) at the front desk.</li>
                  <li>Cancellation and refunds follow our <SiteLink to={policyPath('refunds')}>cancellation policy</SiteLink>.</li>
                </ul>
              </div>

              <footer className="bill__foot">
                This is a computer-generated document and does not need a signature. Thank you for choosing SKR Sivabhagya.
              </footer>
            </article>

            <div className="bill-actions">
              <button type="button" className="bill-btn bill-btn--main" onClick={() => window.print()}>Download PDF / Print</button>
              {venue?.directions && <a className="bill-btn" href={venue.directions} target="_blank" rel="noopener">Directions</a>}
              <a className="bill-btn" href={tel(contact.phones[0])}>Call the hotel</a>
            </div>
            <p className="bill-keep">Keep this link — it always shows the latest status of your booking.</p>
          </>
        )}
      </section>
    </Page>
  );
}
