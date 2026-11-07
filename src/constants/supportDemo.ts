/**
 * Help & Support content for the driver partner desk.
 * No fabricated emergency or support phone numbers.
 */

export type SupportCategoryId =
  | 'delivery'
  | 'payments'
  | 'account'
  | 'duty'
  | 'app';

export type SupportCategory = {
  id: SupportCategoryId;
  label: string;
  description: string;
};

export type SupportFaq = {
  id: string;
  category: SupportCategoryId;
  question: string;
  answer: string;
};

export const SUPPORT_DESK = {
  title: 'Partner Help Desk',
  hours: 'Daily · 8:00 AM – 10:00 PM',
  responseHint: 'Most requests reviewed within the same shift',
  /**
   * Optional verified support tel. Leave empty — never invent a number.
   * When set, Call Support opens the native dialer.
   */
  phone: undefined as string | undefined,
} as const;

export const SUPPORT_CATEGORIES: SupportCategory[] = [
  {
    id: 'delivery',
    label: 'Active delivery',
    description: 'Pickup delays, wrong address, customer unreachable',
  },
  {
    id: 'payments',
    label: 'Payments',
    description: 'COD, payouts, invoice and settlement questions',
  },
  {
    id: 'account',
    label: 'Account',
    description: 'Profile, documents, login and approval status',
  },
  {
    id: 'duty',
    label: 'Store duty',
    description: 'Check-in, checkout, shifts and attendance',
  },
  {
    id: 'app',
    label: 'App & sync',
    description: 'Refresh issues, missing offers, navigation help',
  },
];

export const SUPPORT_FAQS: SupportFaq[] = [
  {
    id: 'faq-check-in',
    category: 'duty',
    question: 'Why can’t I open New Orders?',
    answer:
      'New Orders and the Dashboard unlock only after you are approved and checked in at your assigned store. Use Check In from the sidebar, then slide to start your shift.',
  },
  {
    id: 'faq-active',
    category: 'delivery',
    question: 'Can I accept another order while one is active?',
    answer:
      'You can hold multiple running orders. New assignments open the New Order Request screen — swipe to accept or reject. Customer address and phone stay hidden until Confirm Pickup.',
  },
  {
    id: 'faq-cod',
    category: 'payments',
    question: 'How do I complete a COD delivery?',
    answer:
      'On Active Delivery, open Slide to Delivered and confirm Cash Collected when a collect amount is shown. Driver earnings are separate from the COD amount.',
  },
  {
    id: 'faq-checkout',
    category: 'duty',
    question: 'Why is Check Out blocked?',
    answer:
      'Check Out is blocked while an active delivery is unfinished. Complete the trip first, then end your shift from the sidebar.',
  },
  {
    id: 'faq-call',
    category: 'delivery',
    question: 'Call Customer is unavailable. What should I do?',
    answer:
      'The dialer only opens when the accepted order includes a valid customer number. If it is missing, use Directions, contact the store desk, or raise a support request below.',
  },
  {
    id: 'faq-payout',
    category: 'payments',
    question: 'When do invoices and payouts update?',
    answer:
      'Invoice and Transaction History show partner review figures on this device. Final settlement is confirmed by your assigned store after the shift period closes.',
  },
  {
    id: 'faq-refresh',
    category: 'app',
    question: 'Orders look outdated. How do I refresh?',
    answer:
      'Open Force Refresh from the sidebar while checked in. This refreshes local offers on your device. It does not claim a live server sync.',
  },
  {
    id: 'faq-approval',
    category: 'account',
    question: 'My account is pending approval. What next?',
    answer:
      'Stay on the approval status screen until an admin reviews your registration. Help & Support remains available if you need guidance while waiting.',
  },
];
