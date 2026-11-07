/**
 * Driver delivery earnings derived from completed delivery history.
 * COD customer cash is never counted as earnings here.
 */

import type { DemoHistoryEntry } from '@/constants/dashboardDemo';
import { formatPaise, parseInrToPaise, sumPaise, type Paise } from '@/finance/money';

export type EarningsPeriod = 'today' | 'week' | 'month' | 'all';

export type EarningsSummary = {
  todayPaise: Paise;
  weekPaise: Paise;
  monthPaise: Paise;
  totalPaise: Paise;
  completedDeliveryCount: number;
  todayLabel: string;
  weekLabel: string;
  monthLabel: string;
  totalLabel: string;
};

function startOfLocalDay(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function startOfLocalWeek(now: number): number {
  const d = new Date(startOfLocalDay(now));
  const day = d.getDay(); // 0 Sun
  const diff = day === 0 ? 6 : day - 1; // Monday start
  d.setDate(d.getDate() - diff);
  return d.getTime();
}

function startOfLocalMonth(now: number): number {
  const d = new Date(now);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Credited delivery payouts only — excludes failed/returned and seed rows without payout. */
export function getCreditedEarningEntries(history: readonly DemoHistoryEntry[]): DemoHistoryEntry[] {
  return history.filter(
    (entry) =>
      entry.status === 'completed' &&
      entry.earningsCredited === true &&
      entry.payout != null &&
      parseInrToPaise(entry.payout) != null,
  );
}

export function earningPaiseForEntry(entry: DemoHistoryEntry): Paise {
  return parseInrToPaise(entry.payout) ?? 0;
}

export function sumEarningsInRange(
  history: readonly DemoHistoryEntry[],
  fromMs: number,
  toMsExclusive: number,
): Paise {
  return sumPaise(
    getCreditedEarningEntries(history)
      .filter((entry) => {
        const at = entry.completedAt;
        if (at == null) return false;
        return at >= fromMs && at < toMsExclusive;
      })
      .map(earningPaiseForEntry),
  );
}

export function buildEarningsSummary(
  history: readonly DemoHistoryEntry[],
  now = Date.now(),
): EarningsSummary {
  const credited = getCreditedEarningEntries(history);
  const dayStart = startOfLocalDay(now);
  const weekStart = startOfLocalWeek(now);
  const monthStart = startOfLocalMonth(now);
  const nextDay = dayStart + 24 * 60 * 60 * 1000;

  const todayPaise = sumEarningsInRange(history, dayStart, nextDay);
  const weekPaise = sumEarningsInRange(history, weekStart, Number.POSITIVE_INFINITY);
  const monthPaise = sumEarningsInRange(history, monthStart, Number.POSITIVE_INFINITY);
  const totalPaise = sumPaise(credited.map(earningPaiseForEntry));

  return {
    todayPaise,
    weekPaise,
    monthPaise,
    totalPaise,
    completedDeliveryCount: credited.length,
    todayLabel: formatPaise(todayPaise),
    weekLabel: formatPaise(weekPaise),
    monthLabel: formatPaise(monthPaise),
    totalLabel: formatPaise(totalPaise),
  };
}

export function periodEarningsPaise(
  summary: EarningsSummary,
  period: EarningsPeriod,
): Paise {
  switch (period) {
    case 'today':
      return summary.todayPaise;
    case 'week':
      return summary.weekPaise;
    case 'month':
      return summary.monthPaise;
    case 'all':
      return summary.totalPaise;
  }
}
