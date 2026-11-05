/**
 * Local UI samples for Referral, Joining Bonus and Login History.
 * Frontend presentation only — not live payouts or security logs.
 */

export type LoginDeviceKind = 'android' | 'unknown';

export type LoginHistoryEntry = {
  id: string;
  deviceLabel: string;
  kind: LoginDeviceKind;
  locationLabel: string;
  date: string;
  time: string;
  status: 'success' | 'failed';
  current?: boolean;
};

export type ReferralStatus = 'joined' | 'pending' | 'expired';

export type ReferralInvite = {
  id: string;
  name: string;
  phoneMasked: string;
  status: ReferralStatus;
  reward: string;
  updatedOn: string;
};

export type BonusMilestone = {
  id: string;
  title: string;
  detail: string;
  target: number;
  progress: number;
  reward: string;
  done: boolean;
};

export const DEMO_LOGIN_SUMMARY = {
  devicesUsed: 2,
  successfulLogins: 18,
  lastLoginLabel: 'Today · 2:14 PM',
} as const;

export const DEMO_LOGIN_HISTORY: LoginHistoryEntry[] = [
  {
    id: 'LH-2201',
    deviceLabel: 'This Android device',
    kind: 'android',
    locationLabel: 'Mayapur, West Bengal',
    date: '05 Nov 2026',
    time: '2:14 PM',
    status: 'success',
    current: true,
  },
  {
    id: 'LH-2194',
    deviceLabel: 'Android · Pixel-class',
    kind: 'android',
    locationLabel: 'Mayapur, West Bengal',
    date: '04 Nov 2026',
    time: '8:02 AM',
    status: 'success',
  },
  {
    id: 'LH-2188',
    deviceLabel: 'Android · unknown model',
    kind: 'android',
    locationLabel: 'Nabadwip area',
    date: '02 Nov 2026',
    time: '7:41 PM',
    status: 'success',
  },
  {
    id: 'LH-2179',
    deviceLabel: 'Sign-in attempt',
    kind: 'unknown',
    locationLabel: 'Unknown network',
    date: '01 Nov 2026',
    time: '11:26 PM',
    status: 'failed',
  },
  {
    id: 'LH-2165',
    deviceLabel: 'Android · Pixel-class',
    kind: 'android',
    locationLabel: 'Mayapur, West Bengal',
    date: '30 Oct 2026',
    time: '6:18 AM',
    status: 'success',
  },
];

export const DEMO_REFERRAL_SUMMARY = {
  code: 'MB-DRIVE-MAY',
  rewardPerJoin: '₹500',
  invited: 6,
  joined: 2,
  pendingReward: '₹1,000',
  earned: '₹1,000',
} as const;

export const DEMO_REFERRAL_INVITES: ReferralInvite[] = [
  {
    id: 'RF-441',
    name: 'Partner invite',
    phoneMasked: '+91 ······2148',
    status: 'joined',
    reward: '₹500',
    updatedOn: '03 Nov 2026',
  },
  {
    id: 'RF-438',
    name: 'Partner invite',
    phoneMasked: '+91 ······9032',
    status: 'joined',
    reward: '₹500',
    updatedOn: '28 Oct 2026',
  },
  {
    id: 'RF-429',
    name: 'Partner invite',
    phoneMasked: '+91 ······5510',
    status: 'pending',
    reward: '₹500',
    updatedOn: '05 Nov 2026',
  },
  {
    id: 'RF-412',
    name: 'Partner invite',
    phoneMasked: '+91 ······7781',
    status: 'expired',
    reward: '₹0',
    updatedOn: '12 Oct 2026',
  },
];

export const DEMO_JOINING_BONUS = {
  offerTitle: 'New partner joining bonus',
  totalReward: '₹2,000',
  statusLabel: 'In progress',
  daysLeft: 18,
  tripsCompleted: 24,
  tripsTarget: 40,
  paidSoFar: '₹500',
} as const;

export const DEMO_BONUS_MILESTONES: BonusMilestone[] = [
  {
    id: 'BM-1',
    title: 'Complete onboarding',
    detail: 'Profile, documents and first check-in',
    target: 1,
    progress: 1,
    reward: '₹500',
    done: true,
  },
  {
    id: 'BM-2',
    title: 'Finish 20 deliveries',
    detail: 'Counted from completed trips only',
    target: 20,
    progress: 20,
    reward: '₹500',
    done: true,
  },
  {
    id: 'BM-3',
    title: 'Finish 40 deliveries',
    detail: 'Within the offer window',
    target: 40,
    progress: 24,
    reward: '₹1,000',
    done: false,
  },
];

export const REFERRAL_STATUS_LABELS: Record<ReferralStatus, string> = {
  joined: 'Joined',
  pending: 'Pending',
  expired: 'Expired',
};
