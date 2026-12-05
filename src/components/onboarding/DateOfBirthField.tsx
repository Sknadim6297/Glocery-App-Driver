import DateTimePicker from '@react-native-community/datetimepicker';
import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { colors, control, fonts, radii, space, typeScale } from '@/constants/theme';
import {
  dateOfBirthToISO,
  formatDateOfBirth,
  parseDateOfBirth,
} from '@/utils/dateOfBirth';

type DateOfBirthFieldProps = {
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  testID?: string;
};

type WebPickerView = 'calendar' | 'month' | 'year';

const WEEK_DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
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
];
const FIRST_YEAR = 1900;

function dateForPicker(value: string): Date {
  const selected = parseDateOfBirth(value) ?? new Date();
  return new Date(selected.getFullYear(), selected.getMonth(), selected.getDate(), 12);
}

function todayAtEndOfDay(): Date {
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  return today;
}

export function DateOfBirthField({
  value,
  onChange,
  error,
  testID = 'date-of-birth',
}: DateOfBirthFieldProps) {
  const [androidPickerVisible, setAndroidPickerVisible] = useState(false);
  const [iosPickerVisible, setIosPickerVisible] = useState(false);
  const [iosDate, setIosDate] = useState(() => dateForPicker(value));
  const [webPickerVisible, setWebPickerVisible] = useState(false);
  const [webPickerView, setWebPickerView] = useState<WebPickerView>('calendar');
  const [viewYear, setViewYear] = useState(() => dateForPicker(value).getFullYear());
  const [viewMonth, setViewMonth] = useState(() => dateForPicker(value).getMonth());
  const focused = androidPickerVisible || iosPickerVisible || webPickerVisible;
  const selectedDate = parseDateOfBirth(value);
  const today = new Date();

  function openPicker() {
    const initialDate = dateForPicker(value);
    if (Platform.OS === 'android') {
      setAndroidPickerVisible(true);
    } else if (Platform.OS === 'ios') {
      setIosDate(initialDate);
      setIosPickerVisible(true);
    } else {
      setViewYear(initialDate.getFullYear());
      setViewMonth(initialDate.getMonth());
      setWebPickerView('calendar');
      setWebPickerVisible(true);
    }
  }

  function closeWebPicker() {
    setWebPickerVisible(false);
    setWebPickerView('calendar');
  }

  function selectWebDay(day: number) {
    onChange(dateOfBirthToISO(new Date(viewYear, viewMonth, day, 12)));
    closeWebPicker();
  }

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const calendarCells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  const currentYear = today.getFullYear();
  const years = Array.from({ length: currentYear - FIRST_YEAR + 1 }, (_, index) =>
    currentYear - index,
  );
  const previousMonthDisabled = viewYear === FIRST_YEAR && viewMonth === 0;
  const nextMonthDisabled = viewYear === currentYear && viewMonth === today.getMonth();

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Date of birth</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Date of birth"
        accessibilityHint="Opens the date picker"
        onPress={openPicker}
        style={[
          styles.field,
          focused && styles.fieldFocused,
          error ? styles.fieldError : null,
        ]}
        testID={testID}>
        <Text style={[styles.value, !value && styles.placeholder]}>
          {formatDateOfBirth(value) || 'DD/MM/YYYY'}
        </Text>
        <Feather name="calendar" size={19} color={colors.textSecondary} />
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}

      {Platform.OS === 'android' && androidPickerVisible ? (
        <DateTimePicker
          testID={`${testID}-picker`}
          value={dateForPicker(value)}
          mode="date"
          display="calendar"
          startOnYearSelection
          minimumDate={new Date(FIRST_YEAR, 0, 1)}
          maximumDate={todayAtEndOfDay()}
          onChange={(event, date) => {
            setAndroidPickerVisible(false);
            if (event.type === 'set' && date) onChange(dateOfBirthToISO(date));
          }}
        />
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal
          visible={iosPickerVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setIosPickerVisible(false)}>
          <View style={styles.overlay}>
            <Pressable
              accessibilityLabel="Close date picker"
              onPress={() => setIosPickerVisible(false)}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.sheet}>
              <View style={styles.sheetHeader}>
                <Pressable onPress={() => setIosPickerVisible(false)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
                <Text style={styles.sheetTitle}>Date of birth</Text>
                <Pressable
                  onPress={() => {
                    onChange(dateOfBirthToISO(iosDate));
                    setIosPickerVisible(false);
                  }}>
                  <Text style={styles.doneText}>Done</Text>
                </Pressable>
              </View>
              <DateTimePicker
                testID={`${testID}-picker`}
                value={iosDate}
                mode="date"
                display="spinner"
                locale="en-GB"
                textColor={colors.text}
                accentColor={colors.primaryInk}
                themeVariant="light"
                minimumDate={new Date(FIRST_YEAR, 0, 1)}
                maximumDate={todayAtEndOfDay()}
                onChange={(_, date) => {
                  if (date) setIosDate(date);
                }}
              />
            </View>
          </View>
        </Modal>
      ) : null}

      {Platform.OS === 'web' ? (
        <Modal
          visible={webPickerVisible}
          transparent
          animationType="fade"
          onRequestClose={closeWebPicker}>
          <View style={styles.overlay}>
            <Pressable
              accessibilityLabel="Close date picker"
              onPress={closeWebPicker}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.webPanel}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Date of birth</Text>
                <Pressable accessibilityLabel="Close date picker" onPress={closeWebPicker}>
                  <Feather name="x" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>
              {webPickerView === 'calendar' ? (
                <>
                  <View style={styles.calendarHeader}>
                    <Pressable
                      accessibilityLabel="Previous month"
                      disabled={previousMonthDisabled}
                      onPress={() => {
                        if (viewMonth === 0) {
                          setViewYear(viewYear - 1);
                          setViewMonth(11);
                        } else setViewMonth(viewMonth - 1);
                      }}
                      style={styles.arrowButton}>
                      <Feather name="chevron-left" size={18} color={colors.text} />
                    </Pressable>
                    <View style={styles.monthYearControls}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setWebPickerView('month')}
                        style={styles.selectorButton}>
                        <Text style={styles.selectorText}>{MONTHS[viewMonth]}</Text>
                        <Feather name="chevron-down" size={14} color={colors.textSecondary} />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setWebPickerView('year')}
                        style={styles.selectorButton}>
                        <Text style={styles.selectorText}>{viewYear}</Text>
                        <Feather name="chevron-down" size={14} color={colors.textSecondary} />
                      </Pressable>
                    </View>
                    <Pressable
                      accessibilityLabel="Next month"
                      disabled={nextMonthDisabled}
                      onPress={() => {
                        if (viewMonth === 11) {
                          setViewYear(viewYear + 1);
                          setViewMonth(0);
                        } else setViewMonth(viewMonth + 1);
                      }}
                      style={styles.arrowButton}>
                      <Feather name="chevron-right" size={18} color={colors.text} />
                    </Pressable>
                  </View>
                  <View style={styles.weekRow}>
                    {WEEK_DAYS.map((day) => (
                      <Text key={day} style={styles.weekDay}>
                        {day}
                      </Text>
                    ))}
                  </View>
                  <View style={styles.calendarGrid}>
                    {calendarCells.map((day, index) => {
                      if (day == null) return <View key={`empty-${index}`} style={styles.dayCell} />;
                      const isFuture =
                        viewYear > today.getFullYear() ||
                        (viewYear === today.getFullYear() && viewMonth > today.getMonth()) ||
                        (viewYear === today.getFullYear() &&
                          viewMonth === today.getMonth() &&
                          day > today.getDate());
                      const isSelected =
                        selectedDate?.getFullYear() === viewYear &&
                        selectedDate?.getMonth() === viewMonth &&
                        selectedDate?.getDate() === day;
                      return (
                        <Pressable
                          key={day}
                          accessibilityRole="button"
                          accessibilityLabel={`${MONTHS[viewMonth]} ${day}, ${viewYear}`}
                          disabled={isFuture}
                          onPress={() => selectWebDay(day)}
                          style={[
                            styles.dayCell,
                            isSelected && styles.selectedDay,
                            isFuture && styles.disabledDay,
                          ]}>
                          <Text style={[styles.dayText, isSelected && styles.selectedDayText]}>
                            {day}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : webPickerView === 'month' ? (
                <View style={styles.optionGrid}>
                  {MONTHS.map((month, index) => (
                    <Pressable
                      key={month}
                      accessibilityRole="button"
                      onPress={() => {
                        setViewMonth(index);
                        setWebPickerView('calendar');
                      }}
                      style={[styles.option, index === viewMonth && styles.selectedDay]}>
                      <Text style={[styles.optionText, index === viewMonth && styles.selectedDayText]}>
                        {month.slice(0, 3)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <ScrollView style={styles.yearList} contentContainerStyle={styles.optionGrid}>
                  {years.map((year) => (
                    <Pressable
                      key={year}
                      accessibilityRole="button"
                      onPress={() => {
                        setViewYear(year);
                        setWebPickerView('calendar');
                      }}
                      style={[styles.option, year === viewYear && styles.selectedDay]}>
                      <Text style={[styles.optionText, year === viewYear && styles.selectedDayText]}>
                        {year}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.xs,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  field: {
    minHeight: control.input,
    borderRadius: radii.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  fieldFocused: {
    borderColor: colors.primaryDark,
  },
  fieldError: {
    borderColor: colors.danger,
  },
  value: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
    paddingVertical: space.md,
  },
  placeholder: {
    color: colors.textSecondary,
  },
  error: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
  },
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.lg,
    backgroundColor: 'rgba(11, 18, 32, 0.42)',
  },
  sheet: {
    width: '100%',
    maxWidth: 380,
    padding: space.lg,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  webPanel: {
    width: '100%',
    maxWidth: 360,
    padding: space.lg,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: control.touch,
    marginBottom: space.sm,
  },
  sheetTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  cancelText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    color: colors.textSecondary,
  },
  doneText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    color: colors.primaryInk,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space.md,
  },
  monthYearControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  selectorButton: {
    minHeight: control.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: space.sm,
    borderRadius: radii.xs,
    backgroundColor: colors.warmBackground,
  },
  selectorText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  arrowButton: {
    width: control.touch,
    height: control.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.xs,
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekDay: {
    width: '14.2857%',
    textAlign: 'center',
    paddingVertical: space.sm,
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.xs,
  },
  dayText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    color: colors.text,
  },
  selectedDay: {
    backgroundColor: colors.softYellow,
  },
  selectedDayText: {
    color: colors.primaryInk,
    fontFamily: fonts.semibold,
  },
  disabledDay: {
    opacity: 0.35,
  },
  optionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.xs,
    paddingVertical: space.xs,
  },
  option: {
    width: '31%',
    minHeight: control.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.xs,
  },
  optionText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    color: colors.text,
  },
  yearList: {
    maxHeight: 300,
  },
});