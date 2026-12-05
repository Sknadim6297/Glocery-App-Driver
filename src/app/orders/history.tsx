import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { isLiveDriverAuthEnabled } from '@/api/mode';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { HistoryPanel } from '@/components/screens/HistoryPanel';
import { colors, control, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';

const PAGE_SIZE = 50;

function isoDateDaysAgo(days: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function isoToday(): string {
  return new Date().toISOString().slice(0, 10);
}

type RangeKey = '7d' | '30d' | '90d';

/**
 * Delivery History — shared history including Active Delivery completions.
 * Live mode: date filters + documented cursor pagination.
 */
export default function DeliveryHistoryScreen() {
  const { history, refreshHistory, liveHistoryNote } = useDemoOrders();
  const { approvalStatus } = useDemoDuty();
  const liveAuth = isLiveDriverAuthEnabled();
  const liveReady = liveAuth && approvalStatus === 'approved';

  const [range, setRange] = useState<RangeKey>('30d');
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [cursorStack, setCursorStack] = useState<(string | undefined)[]>([]);
  const [loading, setLoading] = useState(false);

  const query = useMemo(() => {
    const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
    return {
      from: isoDateDaysAgo(days - 1),
      to: isoToday(),
      limit: PAGE_SIZE,
      cursor,
    };
  }, [range, cursor]);

  const load = useCallback(async () => {
    if (!liveReady) return;
    setLoading(true);
    try {
      const next = await refreshHistory(query);
      setNextCursor(next);
    } finally {
      setLoading(false);
    }
  }, [liveReady, refreshHistory, query]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <DriverScreenLayout title="Delivery History">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        testID="delivery-history-screen">
        <Text style={styles.badge}>Delivered, returned, failed, and declined trips</Text>

        {liveReady ? (
          <View style={styles.filters} testID="delivery-history-filters">
            <View style={styles.rangeRow}>
              {([
                ['7d', '7 days'],
                ['30d', '30 days'],
                ['90d', '90 days'],
              ] as const).map(([key, label]) => {
                const active = range === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => {
                      setCursor(undefined);
                      setCursorStack([]);
                      setNextCursor(null);
                      setRange(key);
                    }}
                    style={[styles.chip, active && styles.chipActive]}
                    testID={`history-range-${key}`}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.meta} testID="delivery-history-note">
              {loading
                ? 'Loading history…'
                : liveHistoryNote ?? `Range ${query.from} → ${query.to}`}
            </Text>
            <View style={styles.pageRow}>
              <Pressable
                disabled={cursorStack.length === 0 || loading}
                onPress={() => {
                  const prev = [...cursorStack];
                  const back = prev.pop();
                  setCursorStack(prev);
                  setCursor(back);
                }}
                style={[
                  styles.pageBtn,
                  (cursorStack.length === 0 || loading) && styles.pageBtnDisabled,
                ]}
                testID="history-page-prev">
                <Text style={styles.pageBtnText}>Previous</Text>
              </Pressable>
              <Text style={styles.meta}>{cursor ? 'Cursor page' : 'First page'}</Text>
              <Pressable
                disabled={!nextCursor || loading}
                onPress={() => {
                  if (!nextCursor) return;
                  setCursorStack((stack) => [...stack, cursor]);
                  setCursor(nextCursor);
                }}
                style={[styles.pageBtn, (!nextCursor || loading) && styles.pageBtnDisabled]}
                testID="history-page-next">
                <Text style={styles.pageBtnText}>Next</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <HistoryPanel entries={history} />
      </ScrollView>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.lg,
    gap: space.md,
    paddingBottom: space.xxl,
  },
  badge: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  filters: {
    gap: space.sm,
  },
  rangeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    backgroundColor: colors.surface,
  },
  chipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.text,
  },
  meta: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  pageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  pageBtn: {
    minHeight: control.touch,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  pageBtnDisabled: {
    opacity: 0.45,
  },
  pageBtnText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
});
