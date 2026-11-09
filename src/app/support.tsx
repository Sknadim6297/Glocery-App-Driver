import { ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { SupportPanel } from '@/components/support/SupportPanel';
import { colors, space } from '@/constants/theme';
import { useAppSettings } from '@/context/AppSettingsContext';
import { useDemoDuty } from '@/context/DemoDutyContext';

/** Help & Support — partner desk for duty, delivery and account guidance. */
export default function SupportScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const { assignedStore } = useDemoDuty();
  const { copy } = useAppSettings();

  return (
    <DriverScreenLayout title={copy.support.screenTitle}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          compact && styles.contentCompact,
          { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl },
        ]}
        showsVerticalScrollIndicator={false}
        testID="support-screen">
        <SupportPanel storeName={assignedStore.name} />
      </ScrollView>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
  },
  contentCompact: {
    paddingHorizontal: space.md,
  },
});
