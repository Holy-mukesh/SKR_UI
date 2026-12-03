import { contact } from './venues';

/*
  Policy pages (/policies/<slug>). Razorpay checks these exist during KYC.
  DRAFT wording — the owner should read and adjust before going live.
*/
export const POLICY_UPDATED = '2 December 2026';

export const policies = [
  {
    slug: 'terms',
    title: 'Terms & Conditions',
    sections: [
      ['About us', 'This website is run by SKR Sivabhagya, which operates the Kodaikanal Adventure Resort, the Aarapalayam hotel in Madurai and the Kochadai service apartments in Madurai. By booking through this site you agree to these terms.'],
      ['Bookings', 'A booking is confirmed once full payment is received and you get a confirmation from us. Prices shown include GST unless stated otherwise. Rooms are held for a short time while you pay; if payment is not completed the hold is released.'],
      ['Check-in and stay', 'Standard check-in is 12:00 noon and check-out is 11:00 am. A valid government photo ID is required for every adult guest at check-in. Extra guests, early check-in or late check-out are subject to availability and may be charged.'],
      ['Conduct and damage', 'Guests are responsible for any damage to the property caused during their stay. We may refuse or end a stay, without refund, for unlawful or unsafe behaviour.'],
      ['Changes', 'We may update these terms from time to time. The version on this page at the time of your booking applies to that booking.'],
      ['Governing law', 'These terms are governed by the laws of India, and courts in Madurai, Tamil Nadu have jurisdiction.']
    ]
  },
  {
    slug: 'privacy',
    title: 'Privacy Policy',
    sections: [
      ['What we collect', 'Your name, phone number, email address, stay dates, guest count and any notes you add when you book or write a review.'],
      ['How we use it', 'Only to handle your booking, contact you about your stay, and keep records required by law. We do not sell or rent your details.'],
      ['Payments', 'Online payments are processed by Razorpay. Card, UPI and bank details are entered on Razorpay’s secure page and are never stored on our servers.'],
      ['Who sees it', 'Our front-desk staff at the property you booked, and the service providers that run this website (hosting, database, payments), only as needed to provide the service.'],
      ['How long we keep it', 'Booking records are kept for as long as tax and guest-registration laws require, then deleted.'],
      ['Your choices', `To see, correct or delete your details, write to ${contact.email}.`]
    ]
  },
  {
    slug: 'refunds',
    title: 'Cancellation & Refund Policy',
    sections: [
      ['Cancelling', `To cancel, call ${contact.phones[0]} or email ${contact.email} with your name and booking dates.`],
      ['Refund amount', '7 or more days before arrival: full refund. Less than 7 days before arrival: 50% refund. On the day of arrival or no-show: no refund.'],
      ['How refunds are paid', 'Refunds go back to the original payment method within 5–7 working days of the cancellation being confirmed. Your bank may take a few more days to show it.'],
      ['If we cancel', 'If we have to cancel your booking for any reason, you get a full refund.'],
      ['Changing dates', 'Date changes are free when made 7 or more days before arrival, subject to availability. Any difference in price is charged or refunded.']
    ]
  },
  {
    slug: 'contact',
    title: 'Contact Us',
    sections: [
      ['Phone', contact.phones.join('  ·  ')],
      ['Email', contact.email],
      ['Kodaikanal', 'Adventure Resort, Kodaikanal, Tamil Nadu'],
      ['Aarapalayam', '47, D.D. Main Road, Arappalayam, Madurai 625016, Tamil Nadu'],
      ['Kochadai', 'Service Apartments, Kochadai, Madurai, Tamil Nadu']
    ]
  }
];

export const policyPath = slug => `/policies/${slug}`;
