import { Feather } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { captureContractShape } from '@/api/auth/saveContractShape';
import { fetchDriverAttendance } from '@/api/auth/dutyClient';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { DUTY_STATUS_LABELS } from '@/constants/dutyDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { formatCheckInDateLabel } from '@/duty/checkInDisplay';
import {
  buildMonthGrid,
  buildMonthlyStats,
  calculateShiftDurationMs,
  formatDurationMs,
  formatHoursDecimal,
  formatShiftDate,
  formatShiftTime,
  shiftsForDateKey,
  toDateKey,
  type CalendarDayStatus,
  type ShiftRecord,
} from '@/duty/shiftAttendance';

const WEEKDAY_HEADERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

const MONTH_TITLE = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const STATUS_LABEL: Record<CalendarDayStatus, string> = {
  present: 'Present',
  in_progress: 'On duty',
  weekly_off: 'Weekly off',
  no_record: 'No record',
};

const STATUS_COLOR: Record<CalendarDayStatus, string> = {
  present: colors.success,
  in_progress: colors.primaryInk,
  weekly_off: colors.textSecondary,
  no_record: colors.border,
};

/**
 * My Shifts & Attendance — local duty history and calendar.
 * Uses real check-in/out timestamps only; never invents attendance rows.
 */
export default function AttendanceScreen() {
  const {
    assignedStore,
    dutyStatus,
    isCheckedIn,
    checkInTime,
    checkOutTime,
    checkInAt,
    checkOutAt,
    shiftHistory,
  } = useDemoDuty();
  const { activeDelivery } = useDemoOrders();
  const liveAuth = isLiveDriverAuthEnabled();

  const [now, setNow] = useState(() => new Date());
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), monthIndex: d.getMonth() };
  });
  const [selectedDateKey, setSelectedDateKey] = useState(() => toDateKey(new Date()));
  const [apiNote, setApiNote] = useState<string | null>(null);

  useEffect(() => {
    if (!liveAuth) return;
    let cancelled = false;
    const month = `${monthCursor.year}-${String(monthCursor.monthIndex + 1).padStart(2, '0')}`;
    void (async () => {
      const result = await fetchDriverAttendance(month);
      if (cancelled) return;
      captureContractShape({
        endpoint: 'GET /api/driver/v1/duty/attendance',
        httpStatus: result.status,
        success: result.ok,
        body: result.body,
        notes: [`month=${month}`],
      });
      if (result.ok) {
        setApiNote('Live attendance response received (display still uses local shift history until shape is mapped).');
        return;
      }
      setApiNote(
        `Attendance API unavailable (${result.message ?? result.errorCode ?? result.status}). Local shift list is session-only — not confirmed server attendance.`,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [liveAuth, monthCursor.year, monthCursor.monthIndex]);

  useEffect(() => {
    if (!isCheckedIn) return;
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, [isCheckedIn]);

  const openShift = useMemo<ShiftRecord | null>(() => {
    if (!isCheckedIn || !checkInAt) return null;
    return {
      id: `open__${checkInAt}`,
      storeId: assignedStore.id,
      storeName: assignedStore.name,
      checkInAt,
      checkOutAt: null,
      status: 'in_progress',
    };
  }, [isCheckedIn, checkInAt, assignedStore.id, assignedStore.name]);

  const runningMs = useMemo(
    () =>
      checkInAt
        ? calculateShiftDurationMs({
            checkInAt,
            checkOutAt: isCheckedIn ? null : checkOutAt,
            now,
          })
        : null,
    [checkInAt, checkOutAt, isCheckedIn, now],
  );

  const monthGrid = useMemo(
    () =>
      buildMonthGrid({
        year: monthCursor.year,
        monthIndex: monthCursor.monthIndex,
        history: shiftHistory,
        openCheckInAt: isCheckedIn ? checkInAt : null,
        weeklyOffDays: assignedStore.weeklyOffDays,
        today: now,
      }),
    [
      monthCursor.year,
      monthCursor.monthIndex,
      shiftHistory,
      isCheckedIn,
      checkInAt,
      assignedStore.weeklyOffDays,
      now,
    ],
  );

  const monthStats = useMemo(
    () =>
      buildMonthlyStats(
        shiftHistory,
        monthCursor,
        isCheckedIn && checkInAt ? { checkInAt, checkOutAt: null } : null,
        now,
      ),
    [shiftHistory, monthCursor, isCheckedIn, checkInAt, now],
  );

  const selectedShifts = useMemo(
    () => shiftsForDateKey(shiftHistory, selectedDateKey, openShift),
    [shiftHistory, selectedDateKey, openShift],
  );

  const selectedCell = monthGrid.find((cell) => cell.dateKey === selectedDateKey);
  const todayLabel = formatCheckInDateLabel(now);

  function shiftMonth(delta: number) {
    setMonthCursor((prev) => {
      const date = new Date(prev.year, prev.monthIndex + delta, 1);
      return { year: date.getFullYear(), monthIndex: date.getMonth() };
    });
  }

  return (
    <DriverScreenLayout title="My Shifts">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        testID="attendance-screen">
        {apiNote ? (
          <Text style={styles.apiNote} testID="attendance-api-note">
            {apiNote}
          </Text>
        ) : null}
        <View style={[styles.card, styles.todayCard]} testID="attendance-today-shift">
          <Text style={styles.cardEyebrow}>Today&apos;s shift</Text>
          <Text style={styles.cardTitle}>{assignedStore.name}</Text>
          <Text style={styles.cardMeta}>{todayLabel}</Text>
          <Text style={styles.cardMeta}>{assignedStore.shiftLabel}</Text>
          <View style={[styles.statusPill, isCheckedIn && styles.statusPillOn]}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: isCheckedIn ? colors.success : colors.textSecondary },
              ]}
            />
            <Text style={styles.statusText}>{DUTY_STATUS_LABELS[dutyStatus]}</Text>
          </View>
          {activeDelivery ? (
            <Text style={styles.hint}>
              Check Out stays blocked while an active delivery is unfinished.
            </Text>
          ) : null}
        </View>

        <View style={styles.card} testID="attendance-details">
          <Text style={styles.sectionTitle}>Attendance details</Text>
          <DetailRow label="Check In" value={checkInTime ?? formatShiftTime(checkInAt)} />
          <DetailRow
            label="Check Out"
            value={
              isCheckedIn ? 'In progress' : (checkOutTime ?? formatShiftTime(checkOutAt))
            }
          />
          <DetailRow
            label={isCheckedIn ? 'Running duration' : 'Working duration'}
            value={formatDurationMs(runningMs)}
            emphasize
          />
          {!checkInAt && !shiftHistory.length ? (
            <Text style={styles.emptyInline}>No attendance recorded yet for this session.</Text>
          ) : null}
        </View>

        <View style={styles.card} testID="attendance-calendar">
          <View style={styles.monthHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() => shiftMonth(-1)}
              style={({ pressed }) => [styles.monthNav, pressed && styles.pressed]}
              testID="attendance-month-prev">
              <Feather name="chevron-left" size={20} color={colors.text} />
            </Pressable>
            <Text style={styles.monthTitle}>
              {MONTH_TITLE[monthCursor.monthIndex]} {monthCursor.year}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={() => shiftMonth(1)}
              style={({ pressed }) => [styles.monthNav, pressed && styles.pressed]}
              testID="attendance-month-next">
              <Feather name="chevron-right" size={20} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.weekdayRow}>
            {WEEKDAY_HEADERS.map((label, index) => (
              <Text key={`${label}-${index}`} style={styles.weekday}>
                {label}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {monthGrid.map((cell) => {
              const selected = cell.dateKey === selectedDateKey;
              return (
                <Pressable
                  key={cell.dateKey}
                  accessibilityRole="button"
                  accessibilityLabel={`${cell.dateKey} ${STATUS_LABEL[cell.status]}`}
                  onPress={() => setSelectedDateKey(cell.dateKey)}
                  style={[styles.dayCell, !cell.inMonth && styles.dayMuted]}
                  testID={`attendance-day-${cell.dateKey}`}>
                  <View
                    style={[
                      styles.dayNumWrap,
                      cell.isToday && !selected && styles.dayNumToday,
                      selected && styles.dayNumSelectedWrap,
                    ]}>
                    <Text
                      style={[
                        styles.dayNum,
                        !cell.inMonth && styles.dayNumMuted,
                        selected && styles.dayNumSelected,
                        cell.isToday && !selected && styles.dayNumTodayText,
                      ]}>
                      {cell.date.getDate()}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.dayDot,
                      { backgroundColor: STATUS_COLOR[cell.status] },
                      cell.status === 'no_record' && styles.dayDotEmpty,
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>

          <View style={styles.legend}>
            {(Object.keys(STATUS_LABEL) as CalendarDayStatus[]).map((key) => (
              <View key={key} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: STATUS_COLOR[key] }]} />
                <Text style={styles.legendText}>{STATUS_LABEL[key]}</Text>
              </View>
            ))}
          </View>

          <View style={styles.selectedBox}>
            <Text style={styles.selectedTitle}>
              {selectedDateKey} · {STATUS_LABEL[selectedCell?.status ?? 'no_record']}
            </Text>
            {selectedShifts.length === 0 ? (
              <Text style={styles.emptyInline}>
                No shift record for this date. Empty days are shown as No record — not marked
                absent.
              </Text>
            ) : (
              selectedShifts.map((shift) => (
                <View key={shift.id} style={styles.miniShift}>
                  <Text style={styles.miniShiftStore}>{shift.storeName}</Text>
                  <Text style={styles.miniShiftMeta}>
                    {formatShiftTime(shift.checkInAt)} –{' '}
                    {shift.checkOutAt ? formatShiftTime(shift.checkOutAt) : 'In progress'} ·{' '}
                    {formatDurationMs(
                      calculateShiftDurationMs({
                        checkInAt: shift.checkInAt,
                        checkOutAt: shift.checkOutAt,
                        now,
                      }),
                    )}
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>

        <View style={styles.statsRow} testID="attendance-month-stats">
          <StatCard label="Present days" value={String(monthStats.presentDays)} />
          <StatCard label="Completed" value={String(monthStats.completedShifts)} />
          <StatCard label="Work hours" value={formatHoursDecimal(monthStats.totalWorkMs)} />
        </View>

        <View style={styles.card} testID="attendance-history">
          <Text style={styles.sectionTitle}>Shift history</Text>
          {shiftHistory.length === 0 && !openShift ? (
            <Text style={styles.emptyInline}>
              Completed store shifts will appear here after Check Out.
            </Text>
          ) : null}

          {openShift ? <HistoryRow shift={openShift} now={now} /> : null}

          {shiftHistory.map((shift) => (
            <HistoryRow key={shift.id} shift={shift} now={now} />
          ))}
        </View>
      </ScrollView>
    </DriverScreenLayout>
  );
}

function DetailRow({
  label,
  value,
  emphasize,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, emphasize && styles.detailEmphasize]}>{value}</Text>
    </View>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function HistoryRow({ shift, now }: { shift: ShiftRecord; now: Date }) {
  const duration = formatDurationMs(
    calculateShiftDurationMs({
      checkInAt: shift.checkInAt,
      checkOutAt: shift.checkOutAt,
      now,
    }),
  );

  return (
    <View style={styles.historyRow} testID={`attendance-history-${shift.id}`}>
      <View style={styles.historyTop}>
        <Text style={styles.historyDate}>{formatShiftDate(shift.checkInAt)}</Text>
        <Text
          style={[
            styles.historyStatus,
            shift.status === 'in_progress' ? styles.historyLive : styles.historyDone,
          ]}>
          {shift.status === 'in_progress' ? 'In progress' : 'Completed'}
        </Text>
      </View>
      <Text style={styles.historyStore}>{shift.storeName}</Text>
      <Text style={styles.historyMeta}>
        In {formatShiftTime(shift.checkInAt)} · Out{' '}
        {shift.checkOutAt ? formatShiftTime(shift.checkOutAt) : '—'} · {duration}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.lg,
    gap: space.md,
    paddingBottom: space.xxl,
  },
  apiNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    ...shadow.soft,
  },
  todayCard: {
    borderColor: colors.border,
  },
  cardEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
  },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  cardMeta: {
    fontFamily: fonts.regular,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.textSecondary,
  },
  statusPill: {
    marginTop: space.xs,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.softBackground,
    borderRadius: radii.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  statusPillOn: {
    backgroundColor: colors.onlineWash,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.text,
  },
  hint: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.warning,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
    marginBottom: space.xs,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.md,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  detailLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    color: colors.textSecondary,
  },
  detailValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    color: colors.text,
  },
  detailEmphasize: {
    fontFamily: fonts.bold,
    color: colors.primaryInk,
  },
  emptyInline: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    marginTop: space.xs,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.sm,
  },
  monthTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  monthNav: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softBackground,
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: space.xs,
  },
  weekday: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: `${100 / 7}%`,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  dayMuted: {
    opacity: 0.35,
  },
  dayNumWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNumToday: {
    backgroundColor: colors.cream,
  },
  dayNumSelectedWrap: {
    backgroundColor: colors.primary,
  },
  dayNum: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 16,
    color: colors.text,
    textAlign: 'center',
  },
  dayNumMuted: {
    color: colors.textSecondary,
  },
  dayNumTodayText: {
    fontFamily: fonts.bold,
    color: colors.primaryInk,
  },
  dayNumSelected: {
    fontFamily: fonts.bold,
    color: colors.ink,
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  dayDotEmpty: {
    opacity: 0.25,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
    marginTop: space.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
  selectedBox: {
    marginTop: space.md,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
    gap: space.sm,
  },
  selectedTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.text,
  },
  miniShift: {
    gap: 2,
  },
  miniShiftStore: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.text,
  },
  miniShiftMeta: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  statsRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    alignItems: 'center',
    gap: 2,
    ...shadow.soft,
  },
  statValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  statLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  historyRow: {
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
    gap: 4,
  },
  historyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.md,
  },
  historyDate: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.text,
  },
  historyStatus: {
    fontFamily: fonts.bold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
  },
  historyLive: {
    color: colors.primaryInk,
  },
  historyDone: {
    color: colors.success,
  },
  historyStore: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    color: colors.text,
  },
  historyMeta: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.75,
  },
});
