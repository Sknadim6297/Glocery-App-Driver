import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space, typeScale } from '@/constants/theme';

type SidebarSectionProps = {
  title?: string | null;
  children: ReactNode;
};

export function SidebarSection({ title, children }: SidebarSectionProps) {
  return (
    <View style={styles.section}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <View style={styles.items}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.xs,
  },
  title: {
    marginBottom: 2,
    paddingHorizontal: space.md,
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  items: {
    gap: 2,
  },
});
