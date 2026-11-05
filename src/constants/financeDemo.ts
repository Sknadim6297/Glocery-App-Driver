/**
 * Local finance UI samples for Invoice / Transaction screens.
 * Frontend presentation only — not live payouts or tax invoices.
 */

export type InvoiceStatus = 'paid' | 'generated' | 'pending';

export type InvoiceEntry = {
  id: string;
  periodLabel: string;
  issuedOn: string;
  dueOn: string;
  deliveries: number;
  gross: string;
  deductions: string;
  net: string;
  status: InvoiceStatus;
};

export type TransactionKind = 'credit' | 'debit';

export type TransactionType =
  | 'Payout'
  | 'Delivery earning'
  | 'COD settlement'
  | 'Adjustment'
  | 'Incentive';

export type TransactionEntry = {
  id: string;
  title: string;
  type: TransactionType;
  date: string;
  time: string;
  amount: string;
  kind: TransactionKind;
  reference: string;
};

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  paid: 'Paid',
  generated: 'Generated',
  pending: 'Pending',
};

export const DEMO_INVOICE_SUMMARY = {
  monthLabel: 'November 2026',
  invoiceCount: 3,
  paidCount: 1,
  pendingNet: '₹2,140.00',
  lastPaid: '₹4,860.00',
} as const;

export const DEMO_INVOICES: InvoiceEntry[] = [
  {
    id: 'INV-MB-2026-1103',
    periodLabel: '01–07 Nov 2026',
    issuedOn: '08 Nov 2026',
    dueOn: '15 Nov 2026',
    deliveries: 42,
    gross: '₹5,240.00',
    deductions: '₹380.00',
    net: '₹4,860.00',
    status: 'paid',
  },
  {
    id: 'INV-MB-2026-1102',
    periodLabel: '25–31 Oct 2026',
    issuedOn: '01 Nov 2026',
    dueOn: '08 Nov 2026',
    deliveries: 38,
    gross: '₹4,620.00',
    deductions: '₹290.00',
    net: '₹4,330.00',
    status: 'generated',
  },
  {
    id: 'INV-MB-2026-1101',
    periodLabel: '18–24 Oct 2026',
    issuedOn: '25 Oct 2026',
    dueOn: '01 Nov 2026',
    deliveries: 19,
    gross: '₹2,310.00',
    deductions: '₹170.00',
    net: '₹2,140.00',
    status: 'pending',
  },
];

export const DEMO_TRANSACTION_SUMMARY = {
  availableBalance: '₹1,250.00',
  creditsThisMonth: '₹8,640.00',
  debitsThisMonth: '₹7,390.00',
} as const;

export const DEMO_TRANSACTIONS: TransactionEntry[] = [
  {
    id: 'TXN-90821',
    title: 'Weekly payout settled',
    type: 'Payout',
    date: '05 Nov 2026',
    time: '6:42 PM',
    amount: '₹4,860.00',
    kind: 'debit',
    reference: 'INV-MB-2026-1103',
  },
  {
    id: 'TXN-90814',
    title: 'Delivery earnings batch',
    type: 'Delivery earning',
    date: '05 Nov 2026',
    time: '2:18 PM',
    amount: '₹640.00',
    kind: 'credit',
    reference: '8 trips',
  },
  {
    id: 'TXN-90796',
    title: 'COD handover confirmed',
    type: 'COD settlement',
    date: '04 Nov 2026',
    time: '9:05 PM',
    amount: '₹1,180.00',
    kind: 'debit',
    reference: 'Store desk',
  },
  {
    id: 'TXN-90781',
    title: 'Peak-hour incentive',
    type: 'Incentive',
    date: '04 Nov 2026',
    time: '11:30 AM',
    amount: '₹150.00',
    kind: 'credit',
    reference: 'Evening slot',
  },
  {
    id: 'TXN-90755',
    title: 'Delivery earnings batch',
    type: 'Delivery earning',
    date: '03 Nov 2026',
    time: '8:12 PM',
    amount: '₹520.00',
    kind: 'credit',
    reference: '6 trips',
  },
  {
    id: 'TXN-90722',
    title: 'Fuel support adjustment',
    type: 'Adjustment',
    date: '02 Nov 2026',
    time: '4:40 PM',
    amount: '₹75.00',
    kind: 'credit',
    reference: 'Ops desk',
  },
  {
    id: 'TXN-90698',
    title: 'Weekly payout settled',
    type: 'Payout',
    date: '01 Nov 2026',
    time: '7:15 PM',
    amount: '₹4,330.00',
    kind: 'debit',
    reference: 'INV-MB-2026-1102',
  },
];
