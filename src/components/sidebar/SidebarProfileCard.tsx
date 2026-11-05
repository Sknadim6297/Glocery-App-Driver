import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space, typeScale } from '@/constants/theme';

type SidebarProfileCardProps = {
  storeLabel?: string;
  storeName: string;
  employeeId?: string | null;
};

/**
 * Flipkart-style yellow sidebar header — store + employee ID, no brand logo.
 */
export function SidebarProfileCard({
  storeLabel = 'Store',
  storeName,
  employeeId,
}: SidebarProfileCardProps) {
  const hasEmployeeId = Boolean(employeeId?.trim());

  return (
    <View style={styles.header} testID="sidebar-profile-card">
      <View style={styles.avatar} accessibilityElementsHidden>
        <View style={styles.bikeBody} />
        <View style={styles.bikeWheelLeft} />
        <View style={styles.bikeWheelRight} />
      </View>

      <View style={styles.copy}>
        <Text style={styles.storeLabel}>{storeLabel}</Text>
        <Text style={styles.storeName} numberOfLines={2} testID="sidebar-store-name">
          {storeName}
        </Text>
        {hasEmployeeId ? (
          <>
            <Text style={styles.employeeLabel}>Employee ID</Text>
            <Text style={styles.employeeId} numberOfLines={1} testID="sidebar-employee-id">
              {employeeId}
            </Text>
          </>
        ) : null}
      </View>
    </View>
  );
}

const CHARCOAL = '#1C1C1C';

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.primary,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bikeBody: {
    width: 22,
    height: 10,
    borderRadius: 3,
    backgroundColor: CHARCOAL,
  },
  bikeWheelLeft: {
    position: 'absolute',
    left: 10,
    bottom: 12,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: CHARCOAL,
    backgroundColor: colors.white,
  },
  bikeWheelRight: {
    position: 'absolute',
    right: 10,
    bottom: 12,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: CHARCOAL,
    backgroundColor: colors.white,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  storeLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: CHARCOAL,
    opacity: 0.72,
  },
  storeName: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: CHARCOAL,
  },
  employeeLabel: {
    marginTop: 6,
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: CHARCOAL,
    opacity: 0.72,
  },
  employeeId: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: CHARCOAL,
  },
});
