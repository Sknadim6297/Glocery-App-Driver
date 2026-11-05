import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors } from '@/constants/theme';

type ScreenContainerProps = {
  children: ReactNode;
  edges?: Edge[];
  cream?: boolean;
};

export function ScreenContainer({
  children,
  edges = ['top', 'left', 'right'],
  cream = false,
}: ScreenContainerProps) {
  return (
    <SafeAreaView style={[styles.safe, cream && styles.cream]} edges={edges}>
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  cream: {
    backgroundColor: colors.cream,
  },
});
