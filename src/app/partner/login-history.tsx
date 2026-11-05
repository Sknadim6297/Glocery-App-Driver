import { ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { LoginHistoryPanel } from '@/components/partner/LoginHistoryPanel';
import { colors, space } from '@/constants/theme';
import { useDemoSession } from '@/context/DemoSessionContext';

/** Login History — recent partner device sign-ins. */
export default function LoginHistoryScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const { session } = useDemoSession();

  return (
    <DriverScreenLayout title="Login History">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          compact && styles.contentCompact,
          { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl },
        ]}
        showsVerticalScrollIndicator={false}
        testID="login-history-screen">
        <LoginHistoryPanel
          currentPhone={session.signedIn && session.phone ? session.phone : undefined}
        />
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
