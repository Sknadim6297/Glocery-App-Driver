import { StyleSheet, Text, View } from 'react-native';

import { BrandLogo } from '@/components/ui/BrandLogo';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

type SidebarProfileCardProps = {
  storeLabel?: string;
  storeName: string;
  employeeId?: string | null;
};

/**
 * Partner drawer header — brand mark + store identity, yellow as accent only.
 */
export function SidebarProfileCard({
  storeLabel = 'Store',
  storeName,
  employeeId,
}: SidebarProfileCardProps) {
  const hasEmployeeId = Boolean(employeeId?.trim());

  return (
    <View style={styles.header} testID="sidebar-profile-card">
      <View style={styles.accentBar} />
      <View style={styles.body}>
        <View style={styles.logoWrap}>
          <BrandLogo height={36} radius={8} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.storeLabel}>{storeLabel}</Text>
          <Text style={styles.storeName} numberOfLines={2} testID="sidebar-store-name">
            {storeName}
          </Text>
          {hasEmployeeId ? (
            <Text style={styles.employeeId} numberOfLines={1} testID="sidebar-employee-id">
              ID · {employeeId}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  accentBar: {
    height: 3,
    backgroundColor: colors.primary,
  },
  body: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  logoWrap: {
    borderRadius: radii.xs,
    overflow: 'hidden',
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
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  storeName: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  employeeId: {
    marginTop: 2,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
});
