import BookingConfirmation from '@/views/BookingConfirmation';

export const metadata = { title: 'Your booking · SKR Sivabhagya', robots: { index: false } };

export default async function BookingRoute({ params }) {
  const { id } = await params;
  return <BookingConfirmation id={id} />;
}
