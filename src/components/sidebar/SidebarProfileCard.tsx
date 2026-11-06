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

  const initial = (storeName.trim().charAt(0) || 'M').toUpperCase();

  return (
    <View style={styles.header} testID="sidebar-profile-card">
      <View style={styles.avatar} accessibilityElementsHidden>
        <Text style={styles.avatarInitial}>{initial}</Text>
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
  avatarInitial: {
    fontFamily: fonts.extrabold,
    fontSize: 22,
    lineHeight: 26,
    color: CHARCOAL,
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
