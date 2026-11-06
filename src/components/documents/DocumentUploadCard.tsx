import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  documentStatusLabel,
  type DocumentRequirement,
} from '@/constants/vehicleDocuments';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import type { LocalDocumentFile } from '@/registration/vehicleDocumentState';
import { getDocumentDisplayStatus } from '@/registration/vehicleDocumentState';
import { pickDocumentFile } from '@/utils/pickDocumentFile';

type DocumentUploadCardProps = {
  requirement: DocumentRequirement;
  file: LocalDocumentFile | null | undefined;
  error?: string | null;
  onChange: (file: LocalDocumentFile | null) => void;
  /** Hide Required/Optional badges while testing. */
  showRequirementBadge?: boolean;
  testID?: string;
};

/** Professional upload card — selected / submitted only (never “verified”). */
export function DocumentUploadCard({
  requirement,
  file,
  error,
  onChange,
  showRequirementBadge = true,
  testID,
}: DocumentUploadCardProps) {
  const status = getDocumentDisplayStatus(file);
  const filled = status !== 'empty';

  async function onPick() {
    const result = await pickDocumentFile({ accept: requirement.accept });
    if (!result.ok) return;
    onChange(result.file);
  }

  return (
    <View style={styles.wrap} testID={testID}>
      <View style={styles.header}>
        <Text style={styles.title}>{requirement.label}</Text>
        {showRequirementBadge ? (
          <View
            style={[styles.badge, requirement.required ? styles.badgeRequired : styles.badgeOptional]}>
            <Text
              style={[
                styles.badgeText,
                requirement.required ? styles.badgeTextRequired : styles.badgeTextOptional,
              ]}>
              {requirement.required ? 'Required' : 'Optional'}
            </Text>
          </View>
        ) : null}
      </View>
      {requirement.helper ? <Text style={styles.helper}>{requirement.helper}</Text> : null}

      <View style={[styles.card, filled && styles.cardFilled, error ? styles.cardError : null]}>
        <View style={styles.cardBody}>
          <Text style={styles.status}>{documentStatusLabel(status)}</Text>
          {file ? (
            <Text style={styles.filename} numberOfLines={1}>
              {file.name}
            </Text>
          ) : (
            <Text style={styles.placeholder}>
              {requirement.accept === 'image' ? 'Image' : 'Image or PDF'} · tap to select
            </Text>
          )}
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={filled ? `Replace ${requirement.label}` : `Upload ${requirement.label}`}
            onPress={onPick}
            style={({ pressed }) => [styles.actionBtn, styles.actionPrimary, pressed && styles.pressed]}
            testID={testID ? `${testID}-pick` : undefined}>
            <Text style={styles.actionPrimaryText}>{filled ? 'Replace' : 'Select file'}</Text>
          </Pressable>
          {filled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${requirement.label}`}
              onPress={() => onChange(null)}
              style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
              testID={testID ? `${testID}-remove` : undefined}>
              <Text style={styles.actionText}>Remove</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  title: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  badge: {
    borderRadius: radii.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
  },
  badgeRequired: {
    backgroundColor: colors.softYellow,
  },
  badgeOptional: {
    backgroundColor: colors.softBackground,
  },
  badgeText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    lineHeight: 14,
  },
  badgeTextRequired: {
    color: colors.primaryInk,
  },
  badgeTextOptional: {
    color: colors.textSecondary,
  },
  helper: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  card: {
    borderRadius: radii.sm,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: colors.white,
    padding: space.lg,
    gap: space.md,
  },
  cardFilled: {
    borderStyle: 'solid',
    borderColor: colors.primaryDark,
    backgroundColor: colors.softYellow,
  },
  cardError: {
    borderColor: colors.danger,
  },
  cardBody: {
    gap: 4,
  },
  status: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  filename: {
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  placeholder: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  actionBtn: {
    minHeight: 40,
    borderRadius: radii.xs,
    paddingHorizontal: space.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  actionPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryDark,
  },
  actionPrimaryText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  actionText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.text,
  },
  error: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
  },
  pressed: {
    opacity: 0.85,
  },
});
