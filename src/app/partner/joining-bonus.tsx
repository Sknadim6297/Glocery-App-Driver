import { ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { JoiningBonusPanel } from '@/components/partner/JoiningBonusPanel';
import { colors, space } from '@/constants/theme';

/** Joining Bonus — new partner offer progress. */
export default function JoiningBonusScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;

  return (
    <DriverScreenLayout title="Joining Bonus">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          compact && styles.contentCompact,
          { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl },
        ]}
        showsVerticalScrollIndicator={false}
        testID="joining-bonus-screen">
        <JoiningBonusPanel />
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
