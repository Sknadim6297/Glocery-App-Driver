import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { DemoHistoryEntry, DemoHistoryStatus } from '@/constants/dashboardDemo';
import { colors, control, fonts, radii, space, typeScale } from '@/constants/theme';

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

  const todayCompleted = entries.filter((entry) => entry.status === 'completed').length;
  const yesterdayCompleted = YESTERDAY_SEED.filter((order) => order.status === 'completed').length;
  const completedCount = todayCompleted + yesterdayCompleted;
  const todayUnresolved = entries.filter(
    (e) => e.status === 'rejected' || e.status === 'failed' || e.status === 'returned',
  ).length;
  const yesterdayUnresolved = YESTERDAY_SEED.filter(
    (order) =>
      order.status === 'rejected' || order.status === 'failed' || order.status === 'returned',
  ).length;
  const unresolvedCount = todayUnresolved + yesterdayUnresolved;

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
      <View style={styles.summaryStrip}>
        <View style={styles.summaryLead}>
          <Text style={styles.summaryLeadLabel}>Completed</Text>
          <Text style={styles.summaryLeadValue}>{String(completedCount).padStart(2, '0')}</Text>
        </View>
        <View style={styles.summarySide}>
          <Text style={styles.summarySideLabel}>Failed / other</Text>
          <Text style={styles.summarySideValue}>{String(unresolvedCount).padStart(2, '0')}</Text>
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
  summaryStrip: {
    flexDirection: 'row',
    gap: space.sm,
  },
  summaryLead: {
    flex: 1.35,
    backgroundColor: colors.ink,
    borderRadius: radii.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: 4,
  },
  summaryLeadLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: 'rgba(255,255,255,0.7)',
  },
  summaryLeadValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.display.size,
    lineHeight: typeScale.display.line,
    color: colors.primary,
  },
  summarySide: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.md,
    paddingVertical: space.lg,
    gap: 4,
    justifyContent: 'center',
  },
  summarySideLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  summarySideValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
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
    fontFamily: fonts.bold,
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
    width: control.touch,
    height: control.touch,
    borderRadius: radii.sm,
    backgroundColor: colors.softBackground,
    borderWidth: 1,
    borderColor: colors.border,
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
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  timeStamp: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
});
