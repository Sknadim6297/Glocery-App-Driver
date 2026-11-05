import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { PreviewPlaceholder } from '@/components/driver/PreviewPlaceholder';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

const DOCS = [
  { label: 'Aadhaar / ID proof', status: 'Pending review' },
  { label: 'Driving licence', status: 'Not uploaded' },
  { label: 'Vehicle RC', status: 'Not uploaded' },
] as const;

/**
 * Documents & Verification — authenticated account screen.
 * Onboarding upload flow lives at `/onboarding/documents`.
 */
export default function DocumentsVerificationScreen() {
  return (
    <DriverScreenLayout title="Documents">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <PreviewPlaceholder
          title="Documents & Verification"
          description="Upload and track partner verification documents required for store duty."
        />
        <View style={styles.list}>
          {DOCS.map((doc) => (
            <View key={doc.label} style={styles.row}>
              <Text style={styles.label}>{doc.label}</Text>
              <Text style={styles.status}>{doc.status}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.lg,
    gap: space.md,
    paddingBottom: space.xxl,
  },
  list: {
    gap: space.sm,
  },
  row: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: 4,
    ...shadow.soft,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  status: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
});
