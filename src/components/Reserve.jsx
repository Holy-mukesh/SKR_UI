import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { useSite } from '../site';
import { venues, rupees } from '../data/venues';
import { policyPath } from '../data/policies';
import { api } from '../lib/api';
import { fetchAvailability } from '../lib/availability';
import { freeForStay, nightsBetween, quote, todayIST, unitKey } from '../lib/stay';
import { whatsappLink } from '../lib/whatsapp';
import Calendar from './Calendar';

/*
  /reserve — one simple page, room first (like the big booking sites):
  place, dates and guests on top → room cards with photos and the price for the stay → your details and pay.
  Guests never pick a floor; the server puts the booking on a floor with the rooms free.
*/

/* Razorpay's checkout window, loaded only when a guest goes to pay */
const loadCheckout = () =>
  window.Razorpay
    ? Promise.resolve()
    : new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://checkout.razorpay.com/v1/checkout.js';
        s.onload = resolve;
        s.onerror = () => reject(new Error('Could not open the payment window. Check your connection and try again.'));
        document.body.appendChild(s);
      });

/* Opens checkout; resolves with Razorpay's ids on success, null if the guest closes it */
const payOnline = async (payment, venueName, bookingId) => {
  await loadCheckout();
  return new Promise(resolve => {
    const rzp = new window.Razorpay({
      key: payment.keyId,
      order_id: payment.id,
      amount: payment.amount,
      currency: payment.currency,
      name: 'SKR Sivabhagya',
      description: `Stay at ${venueName}`,
      prefill: payment.prefill,
      notes: { bookingId },
      theme: { color: '#c9a24a' },
      handler: r => resolve({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
      modal: { ondismiss: () => resolve(null) }
    });
    rzp.on('payment.failed', () => {}); // checkout shows the failure and lets the guest retry
    rzp.open();
  });
};

const fmt = v => new Date(v + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function Stepper({ label, value, min, max, onChange }) {
  return (
    <div className="rs-step">
      <button type="button" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`Fewer ${label}`}>−</button>
      <output aria-live="polite">{value}</output>
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`More ${label}`}>+</button>
    </div>
  );
}

/* A room's photos: swipe on phones, arrows on desktop */
function RoomPhotos({ photos, name }) {
  const [i, setI] = useState(0);
  const track = useRef(null);
  const show = n => {
    const k = (n + photos.length) % photos.length;
    track.current?.scrollTo({ left: k * track.current.clientWidth, behavior: 'smooth' });
    setI(k);
  };
  const onScroll = e => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth));
  if (!photos.length) return <div className="rs-photos rs-photos--empty" />;
  return (
    <div className="rs-photos">
      <div className="rs-photos__track" ref={track} onScroll={onScroll}>
        {photos.map((p, k) => <img key={p.src} src={p.thumb || p.src} alt={k === 0 ? `${name}: ${p.alt}` : p.alt} loading="lazy" />)}
      </div>
      {photos.length > 1 && (
        <>
          <button type="button" className="rs-photos__btn rs-photos__btn--prev" onClick={() => show(i - 1)} aria-label="Previous photo">‹</button>
          <button type="button" className="rs-photos__btn rs-photos__btn--next" onClick={() => show(i + 1)} aria-label="Next photo">›</button>
          <span className="rs-photos__dots" aria-hidden="true">{photos.map((p, k) => <i key={p.src} className={k === i ? 'is-on' : undefined} />)}</span>
        </>
      )}
    </div>
  );
}

export default function Reserve() {
  const { location, setLocation, setStay } = useSite();
  const router = useRouter();
  const venue = venues.find(v => v.booking === location) ?? venues[0];
  const nightWord = venue.id === 'kochadai' ? 'day' : 'night';

  const [dates, setDates] = useState({ arrival: '', departure: '' });
  const [guests, setGuests] = useState(2);
  const [roomId, setRoomId] = useState(null);
  const [roomCount, setRoomCount] = useState(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false); // paid: checking it and opening the confirmation page
  const [availAll, setAvailAll] = useState({}); // place id → { from, free } (or { error })
  const [datesOpen, setDatesOpen] = useState(false);
  const datesRef = useRef(null);
  const detailsRef = useRef(null);

  const { arrival, departure } = dates;
  const nights = arrival && departure ? nightsBetween(arrival, departure) : 0;

  const loadAvailability = (id, fresh = false) =>
    fetchAvailability(id, { fresh })
      .then(data => setAvailAll(a => ({ ...a, [id]: data })))
      .catch(() => setAvailAll(a => ({ ...a, [id]: { error: true } })));
  useEffect(() => { venues.forEach(v => loadAvailability(v.id)); }, []);
  const avail = availAll[venue.id] ?? null;
  const known = nights > 0 && !!avail?.free;

  // A new place: nothing chosen yet
  useEffect(() => { setRoomId(null); setMessage(''); }, [venue]);

  // Every room type here, with what is free for the dates and the price for this party
  const options = useMemo(() => venue.rooms.map(r => {
    const floors = venue.inventory.filter(f => f.rooms[r.id]);
    const freePer = floors.map(f => (known ? freeForStay(avail.free[unitKey(f.id, r.id)], avail.from, arrival, departure) : f.rooms[r.id]));
    const total = floors.reduce((n, f) => n + f.rooms[r.id], 0);
    const left = freePer.reduce((a, b) => a + b, 0);
    const maxOne = Math.max(0, ...freePer); // one booking stays on one floor
    const need = Math.ceil(guests / r.sleeps);
    const photos = (r.photos || []).map(k => venue.photos[k]).filter(Boolean);
    return {
      room: r, total, left, maxOne, need, photos,
      soldOut: known && left === 0,
      tooFew: maxOne < need,
      price: nights ? quote(r.price, need, nights) : null
    };
  }), [venue, known, avail, arrival, departure, guests, nights]);

  const chosen = options.find(o => o.room.id === roomId) || null;
  const rooms = chosen ? Math.min(Math.max(roomCount, chosen.need), Math.max(chosen.maxOne, chosen.need)) : 1;
  const price = chosen && nights ? quote(chosen.room.price, rooms, nights) : null;
  const maxGuests = Math.max(...venue.rooms.map(r => r.sleeps * options.find(o => o.room.id === r.id).total));

  const choosePlace = v => { setLocation(v.booking); setMessage(''); };
  const chooseDates = d => {
    setDates(d);
    setMessage('');
    if (d.arrival && d.departure) setDatesOpen(false);
  };
  const chooseRoom = o => {
    setRoomId(o.room.id);
    setRoomCount(o.need);
    setMessage('');
    // On phones the details are below the list: take the guest there
    if (window.matchMedia('(max-width: 900px)').matches) {
      setTimeout(() => detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    }
  };

  // The date drop-down closes on a click outside it or on Escape
  useEffect(() => {
    if (!datesOpen) return;
    const onDown = e => { if (!datesRef.current?.contains(e.target)) setDatesOpen(false); };
    const onKey = e => { if (e.key === 'Escape') setDatesOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [datesOpen]);

  // Calendar: nights when the whole place is full are closed
  const calendarFree = avail?.free && Object.keys(avail.free).length
    ? Object.values(avail.free).reduce((sum, perNight) => sum.map((x, i) => x + (perNight[i] ?? 0)))
    : null;

  // Shared with the floating WhatsApp button, so its message carries this stay
  useEffect(() => {
    setStay({ location: venue.booking, floorName: '', roomName: chosen ? chosen.room.name : '', arrival, departure, guests });
  }, [venue, chosen, arrival, departure, guests, setStay]);

  const submit = async e => {
    e.preventDefault();
    if (sending) return;
    if (!nights) { setDatesOpen(true); return setMessage('Kindly choose your arrival and departure dates.'); }
    if (!chosen) return setMessage('Kindly choose a room.');
    if (chosen.soldOut || chosen.maxOne < rooms) return setMessage(`${chosen.room.name} is not free for all of those ${nightWord}s. Try another room or other dates.`);
    if (!name.trim()) return setMessage('Kindly add your name.');
    if ((phone.match(/\d/g) || []).length < 7) return setMessage('Kindly add a phone number we can reach you on.');

    setSending(true);
    setMessage('');
    try {
      const created = await api('/bookings', {
        method: 'POST',
        body: { name: name.trim(), phone: phone.trim(), place: venue.id, room: chosen.room.id, rooms, guests, arrival, departure }
      });
      if (created.payment) {
        const paid = await payOnline(created.payment, venue.name, created.id);
        if (!paid) {
          api(`/bookings/${created.id}/release`, { method: 'POST' }).catch(() => {});
          setMessage('Payment not completed — your room was not booked. You can try again.');
          return;
        }
        setConfirming(true);
        try {
          await api(`/bookings/${created.id}/pay`, { method: 'POST', body: paid });
        } catch (err) {
          setConfirming(false);
          throw err;
        }
        router.push(`/booking/${created.id}`); // the guest's confirmation page
        return;
      }
      setMessage(`Thank you, ${name.trim()}. Our ${venue.name} desk will call you shortly to confirm your ${chosen.room.name.toLowerCase()} for ${fmt(arrival)} – ${fmt(departure)}.`);
      setName(''); setPhone(''); setDates({ arrival: '', departure: '' }); setRoomId(null);
    } catch (err) {
      setMessage(err.message);
      if (err.status === 409) loadAvailability(venue.id, true);
    } finally {
      setSending(false);
    }
  };

  const fromPrice = v => Math.min(...v.rooms.map(r => r.price));

  return (
    <section className="rs" id="reserve">
      {confirming && createPortal(
        <div className="pay-wait" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <p>Payment received — confirming your booking…</p>
          <small>Please don’t close this page.</small>
        </div>,
        document.body
      )}

      <header className="rs-head">
        <h1>Book your stay</h1>
        <p>Pay online and your room is confirmed instantly · <a href={policyPath('refunds')} target="_blank" rel="noopener">Free cancellation up to 7 days before arrival</a></p>
      </header>

      {/* Where, when, who */}
      <div className="rs-bar">
        <div className="rs-places" role="radiogroup" aria-label="Place">
          {venues.map(v => (
            <button
              type="button"
              key={v.id}
              role="radio"
              aria-checked={v.id === venue.id}
              className={`rs-place${v.id === venue.id ? ' is-on' : ''}`}
              onClick={() => choosePlace(v)}
            >
              <img src={v.cover.src} alt="" loading="lazy" />
              <span>
                <b>{v.name}</b>
                <small>{v.type} · from {rupees(fromPrice(v))}</small>
              </span>
            </button>
          ))}
        </div>

        <div className="rs-when">
          <div className={`rs-dates${datesOpen ? ' is-open' : ''}`} ref={datesRef}>
            <button type="button" className="rs-field" onClick={() => setDatesOpen(o => !o)} aria-expanded={datesOpen}>
              <small>Dates</small>
              <b className={nights ? undefined : 'is-empty'}>
                {arrival ? fmt(arrival) : 'Check-in'} → {departure ? fmt(departure) : 'Check-out'}
              </b>
              {nights > 0 && <em>{plural(nights, nightWord)}</em>}
            </button>
            {datesOpen && (
              <div className="rs-dates__drop">
                {avail?.error && <p className="rs-note">Live availability could not be loaded — you can still book and the desk will confirm.</p>}
                <Calendar from={calendarFree ? avail.from : todayIST()} free={calendarFree} need={1} arrival={arrival} departure={departure} onChange={chooseDates} />
              </div>
            )}
          </div>
          <div className="rs-field rs-field--guests">
            <small>Guests</small>
            <Stepper label="guests" value={guests} min={1} max={maxGuests} onChange={n => setGuests(Math.max(1, Math.min(n, maxGuests)))} />
          </div>
        </div>
      </div>

      <div className="rs-main">
        {/* Rooms */}
        <div className="rs-rooms">
          <p className="rs-count">
            {nights
              ? `${venue.name} · ${fmt(arrival)} – ${fmt(departure)} · ${plural(guests, 'guest')}`
              : `${venue.name} · choose your dates to see prices for your stay`}
          </p>
          {options.map(o => {
            const off = o.soldOut || (known && o.tooFew);
            const on = o.room.id === roomId;
            return (
              <article key={o.room.id} className={['rs-room', on && 'is-on', off && 'is-off'].filter(Boolean).join(' ')}>
                <RoomPhotos photos={o.photos} name={o.room.name} />
                <div className="rs-room__info">
                  <h2>{o.room.name}</h2>
                  <p className="rs-room__note">{o.room.note}</p>
                  <ul className="rs-room__facts">
                    {o.room.bed && <li>{o.room.bed}</li>}
                    <li>Sleeps {o.room.sleeps}</li>
                    {(o.room.features || []).map(f => <li key={f}>{f}</li>)}
                  </ul>
                </div>
                <div className="rs-room__buy">
                  <p className="rs-room__rate">{rupees(o.room.price)}<small> / {nightWord}</small></p>
                  {o.price ? (
                    <p className="rs-room__total">
                      {rupees(o.price.total)} total<small>{o.need > 1 ? `${o.need} rooms · ` : ''}{plural(nights, nightWord)} · incl. GST</small>
                    </p>
                  ) : (
                    <p className="rs-room__total rs-room__total--muted">{o.room.unit === 'per night' ? '+ GST' : o.room.unit}</p>
                  )}
                  {o.soldOut ? (
                    <p className="rs-room__left is-none">Sold out for these dates</p>
                  ) : known && o.tooFew ? (
                    <p className="rs-room__left is-none">Only {plural(o.maxOne, 'room')} free — not enough for {plural(guests, 'guest')}</p>
                  ) : known && o.left <= 3 && o.total > 1 ? (
                    <p className="rs-room__left">Only {o.left} left</p>
                  ) : o.need > 1 ? (
                    <p className="rs-room__left rs-room__left--info">{o.need} rooms for {plural(guests, 'guest')}</p>
                  ) : null}
                  <button type="button" className={on ? 'rs-btn rs-btn--on' : 'rs-btn'} onClick={() => chooseRoom(o)} disabled={off} aria-pressed={on}>
                    {on ? '✓ Selected' : off ? 'Unavailable' : 'Select'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {/* Summary, details and pay */}
        <form className="rs-sum" ref={detailsRef} noValidate onSubmit={submit}>
          <h2>Your booking</h2>
          {!chosen ? (
            <p className="rs-sum__empty">{nights ? 'Select a room to continue.' : 'Choose your dates, then select a room.'}</p>
          ) : (
            <>
              <div className="rs-sum__room">
                {chosen.photos[0] && <img src={chosen.photos[0].thumb || chosen.photos[0].src} alt="" />}
                <div>
                  <b>{chosen.room.name}</b>
                  <small>{venue.booking}</small>
                </div>
              </div>
              <dl className="rs-sum__list">
                <div><dt>Check-in</dt><dd>{arrival ? fmt(arrival) : '—'}</dd></div>
                <div><dt>Check-out</dt><dd>{departure ? fmt(departure) : '—'}</dd></div>
                <div><dt>Guests</dt><dd>{guests}</dd></div>
                {chosen.total > 1 && (
                  <div>
                    <dt>Rooms</dt>
                    <dd><Stepper label="rooms" value={rooms} min={chosen.need} max={Math.max(chosen.need, chosen.maxOne)} onChange={setRoomCount} /></dd>
                  </div>
                )}
              </dl>
              {price ? (
                <dl className="rs-sum__price">
                  <div><dt>{rupees(price.nightly)} × {plural(price.nights, nightWord)}{price.rooms > 1 ? ` × ${price.rooms} rooms` : ''}</dt><dd>{rupees(price.subtotal)}</dd></div>
                  <div><dt>GST {Math.round(price.gstRate * 100)}%</dt><dd>{rupees(price.gst)}</dd></div>
                  <div className="rs-sum__total"><dt>Total</dt><dd>{rupees(price.total)}</dd></div>
                </dl>
              ) : (
                <p className="rs-sum__empty">Choose your dates to see the total.</p>
              )}
            </>
          )}

          <div className="rs-sum__fields">
            <label className="rs-input">
              <span>Full name</span>
              <input value={name} maxLength={80} onChange={e => setName(e.target.value)} autoComplete="name" placeholder="As on your ID" />
            </label>
            <label className="rs-input">
              <span>Phone</span>
              <input type="tel" value={phone} maxLength={30} onChange={e => setPhone(e.target.value)} autoComplete="tel" inputMode="tel" placeholder="+91" />
            </label>
          </div>

          <p className="rs-msg" role="status" aria-live="polite">{message}</p>

          <button type="submit" className="rs-pay" disabled={sending}>
            {sending ? 'Please wait…' : price ? `Pay ${rupees(price.total)} & book` : 'Book & pay'}
          </button>
          <p className="rs-fine">
            Secure payment by Razorpay — UPI, cards, net banking.{' '}
            <a href={policyPath('refunds')} target="_blank" rel="noopener">Cancellation policy</a>
          </p>
          <a className="rs-wa" target="_blank" rel="noopener" href={whatsappLink({ location: venue.booking, floorName: '', roomName: chosen ? chosen.room.name : '', arrival, departure, guests })}>
            Questions? Reserve on WhatsApp instead
          </a>
        </form>
      </div>

      {/* Phones: the total stays in reach while scrolling the rooms */}
      {chosen && price && (
        <div className="rs-mbar">
          <span><b>{rupees(price.total)}</b><small>{chosen.room.name} · {plural(nights, nightWord)}</small></span>
          <button type="button" onClick={() => detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Continue</button>
        </div>
      )}
    </section>
  );
}
