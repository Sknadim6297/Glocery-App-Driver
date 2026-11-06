import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { DemoHistoryEntry, DemoHistoryStatus } from '@/constants/dashboardDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type HistoryOrder = {
  id: string;
  payment: string;
  total: string;
  status: DemoHistoryStatus;
  time: string;
  destination?: string;
  issueReason?: string;
};

const YESTERDAY_SEED: HistoryOrder[] = [
  {
    id: 'ACR148819',
    payment: 'Online',
    total: '₹290.00',
    status: 'completed',
    time: '4:18 PM',
    destination: 'Temple Road lane 2',
  },
  {
    id: 'ACR148805',
    payment: 'Online',
    total: '₹210.00',
    status: 'rejected',
    time: '10:50 AM',
    destination: 'Guest House gate',
  },
];

type HistoryPanelProps = {
  /** Session + seed completed/rejected entries from shared demo state */
  entries?: DemoHistoryEntry[];
};

/**
 * Premium order history — Slate Dispatch.
 * Merges shared demo history (including Active Delivery completions) into Today.
 * Failed / returned are never counted as completed deliveries.
 */
export function HistoryPanel({ entries = [] }: HistoryPanelProps) {
  const todayOrders: HistoryOrder[] = entries.map((entry) => ({
    id: entry.id,
    payment: entry.payment,
    total: entry.total,
    status: entry.status,
    time: entry.time,
    destination: entry.destination,
    issueReason: entry.issueReason,
  }));

  const sessionCompleted = entries.filter(
    (entry) => entry.source === 'session' && entry.status === 'completed',
  ).length;
  const seedCompleted = entries.filter(
    (entry) => entry.source === 'seed' && entry.status === 'completed',
  ).length;
  const completedCount = seedCompleted + sessionCompleted + 2; // yesterday seed completed
  const unresolvedCount =
    entries.filter(
      (e) => e.status === 'rejected' || e.status === 'failed' || e.status === 'returned',
    ).length + 1;

  const groups = [
    {
      title: 'Today',
      subtitle: `${todayOrders.length} trip${todayOrders.length === 1 ? '' : 's'}`,
      orders: todayOrders,
    },
    {
      title: 'Yesterday',
      subtitle: 'Previous day',
      orders: YESTERDAY_SEED,
    },
  ];

  return (
    <View style={styles.root}>
      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryValue}>{String(completedCount).padStart(2, '0')}</Text>
          <Text style={styles.summaryLabel}>Completed</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={[styles.summaryValue, styles.summaryValueMuted]}>
            {String(unresolvedCount).padStart(2, '0')}
          </Text>
          <Text style={styles.summaryLabel}>Failed / other</Text>
        </View>
        <View style={[styles.summaryCard, styles.summaryCardAccent]}>
          <Text style={styles.summaryValueAccent}>Week</Text>
          <Text style={styles.summaryLabelAccent}>This week</Text>
        </View>
      </View>

      {groups.map((group) => (
        <View key={group.title} style={styles.group}>
          <View style={styles.groupHeader}>
            <View>
              <Text style={styles.groupTitle}>{group.title}</Text>
              <Text style={styles.groupSubtitle}>{group.subtitle}</Text>
            </View>
            <View style={styles.groupRule} />
          </View>

          {group.orders.length === 0 ? (
            <View style={styles.emptyGroup}>
              <Text style={styles.emptyGroupText}>No trips in this group yet.</Text>
            </View>
          ) : (
            group.orders.map((order) => (
              <Pressable
                key={`${group.title}-${order.id}`}
                accessibilityRole="button"
                accessibilityLabel={`Order ${order.id}, ${order.status}, ${order.total}`}
                style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                testID={`history-order-${order.id}`}>
                <View style={styles.cardTop}>
                  <View style={styles.idBlock}>
                    <View style={styles.receiptBadge}>
                      <View style={styles.receiptSheet}>
                        <View style={styles.receiptLine} />
                        <View style={[styles.receiptLine, styles.receiptLineShort]} />
                        <View style={styles.receiptLine} />
                      </View>
                    </View>
                    <View style={styles.idCopy}>
                      <Text style={styles.idLabel}>Order Id</Text>
                      <Text style={styles.idValue}>#{order.id}</Text>
                    </View>
                  </View>
                  <StatusPill status={order.status} />
                </View>

                <View style={styles.divider} />

                <View style={styles.cardBottom}>
                  <View style={styles.metaCol}>
                    <Text style={styles.metaLabel}>Payment method</Text>
                    <Text style={styles.metaValue}>{order.payment}</Text>
                  </View>
                  <View style={styles.metaColRight}>
                    <Text style={styles.metaLabel}>
                      {order.status === 'completed' ? 'Total payment' : 'Reference'}
                    </Text>
                    <Text style={styles.totalValue}>{order.total}</Text>
                  </View>
                </View>

                {order.destination ? (
                  <Text style={styles.destination} numberOfLines={2}>
                    {order.destination}
                  </Text>
                ) : null}
                {order.issueReason ? (
                  <Text style={styles.issueReason} numberOfLines={2}>
                    Issue: {order.issueReason}
                  </Text>
                ) : null}

                <Text style={styles.timeStamp}>{order.time}</Text>
              </Pressable>
            ))
          )}
        </View>
      ))}
    </View>
  );
}

function statusLabel(status: DemoHistoryStatus): string {
  switch (status) {
    case 'completed':
      return 'Delivered';
    case 'failed':
      return 'Failed';
    case 'returned':
      return 'Returned to Store';
    case 'rejected':
      return 'Rejected';
  }
}

function StatusPill({ status }: { status: DemoHistoryStatus }) {
  const completed = status === 'completed';
  const returned = status === 'returned';
  return (
    <View
      style={[
        styles.statusPill,
        completed
          ? styles.statusCompleted
          : returned
            ? styles.statusReturned
            : styles.statusRejected,
      ]}
      accessibilityLabel={statusLabel(status)}>
      <View
        style={[
          styles.statusDot,
          completed
            ? styles.dotCompleted
            : returned
              ? styles.dotReturned
              : styles.dotRejected,
        ]}
      />
      <Text
        style={[
          styles.statusText,
          completed
            ? styles.statusTextOk
            : returned
              ? styles.statusTextReturned
              : styles.statusTextBad,
        ]}>
        {statusLabel(status)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.lg,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...shadow.soft,
  },
  summaryCardAccent: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  summaryValue: {
    fontFamily: fonts.extrabold,
    fontSize: 20,
    lineHeight: 24,
    color: colors.text,
  },
  summaryValueMuted: {
    color: colors.textSecondary,
  },
  summaryValueAccent: {
    fontFamily: fonts.extrabold,
    fontSize: 16,
    lineHeight: 20,
    color: colors.brightYellow,
  },
  summaryLabel: {
    marginTop: 2,
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
  summaryLabelAccent: {
    marginTop: 2,
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: 'rgba(255,255,255,0.55)',
  },
  group: {
    gap: space.sm,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.xs,
  },
  groupTitle: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  groupSubtitle: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  groupRule: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginTop: 10,
  },
  emptyGroup: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  emptyGroupText: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: space.md,
    ...shadow.card,
  },
  cardPressed: {
    opacity: 0.9,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  idBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    flexShrink: 1,
  },
  receiptBadge: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.softYellow,
    borderWidth: 1,
    borderColor: 'rgba(228, 172, 9, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptSheet: {
    width: 18,
    height: 22,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: colors.primaryInk,
    paddingHorizontal: 3,
    paddingTop: 5,
    gap: 3,
  },
  receiptLine: {
    height: 1.5,
    borderRadius: 1,
    backgroundColor: colors.primaryInk,
    opacity: 0.7,
  },
  receiptLineShort: {
    width: '65%',
  },
  idCopy: {
    gap: 2,
    minWidth: 0,
  },
  idLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  idValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  statusCompleted: {
    backgroundColor: colors.onlineWash,
  },
  statusRejected: {
    backgroundColor: '#FCECEE',
  },
  statusReturned: {
    backgroundColor: '#FFF1D6',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  dotCompleted: {
    backgroundColor: colors.success,
  },
  dotRejected: {
    backgroundColor: colors.danger,
  },
  dotReturned: {
    backgroundColor: colors.warning,
  },
  statusText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
  },
  statusTextOk: {
    color: colors.onlineTitle,
  },
  statusTextBad: {
    color: colors.danger,
  },
  statusTextReturned: {
    color: colors.warning,
  },
  destination: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  issueReason: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle,
  },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.md,
  },
  metaCol: {
    flex: 1,
    gap: 2,
  },
  metaColRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  metaLabel: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  metaValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  totalValue: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.primaryInk,
  },
  timeStamp: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
});
