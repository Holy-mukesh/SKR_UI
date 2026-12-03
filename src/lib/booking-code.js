/*
  The short Booking ID guests see on their confirmation page (/booking/<id>): the first 8 characters
  of the booking's UUID, upper-case, e.g. A7EF7AAB. The desk can search for it in admin.
*/
export const bookingCode = id => String(id || '').replace(/-/g, '').slice(0, 8).toUpperCase();

/* Does a search like "a7ef7aab", "#A7EF-7AAB" or "A7EF" point at this booking? (needs 4+ characters) */
export const matchesCode = (id, query) => {
  const q = String(query || '').replace(/[^0-9a-z]/gi, '').toUpperCase();
  return q.length >= 4 && bookingCode(id).startsWith(q);
};
