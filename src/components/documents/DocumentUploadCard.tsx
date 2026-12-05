import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  documentStatusLabel,
  type DocumentRequirement,
} from '@/constants/vehicleDocuments';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import type { LocalDocumentFile } from '@/registration/vehicleDocumentState';
import { getDocumentDisplayStatus } from '@/registration/vehicleDocumentState';
import { pickDocumentFile, type PickSource } from '@/utils/pickDocumentFile';

type DocumentUploadCardProps = {
  requirement: DocumentRequirement;
  file: LocalDocumentFile | null | undefined;
  error?: string | null;
  onChange: (file: LocalDocumentFile | null) => void;
  /** Hide Required/Optional badges while testing. */
  showRequirementBadge?: boolean;
  testID?: string;
};

/** Professional upload card — Gallery / Camera (images) + optional PDF. */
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
  const [pickError, setPickError] = useState<string | null>(null);
  const [picking, setPicking] = useState<PickSource | null>(null);
  const allowPdf = requirement.accept === 'image_or_pdf';

  async function onPick(source: PickSource) {
    if (picking) return;
    setPicking(source);
    setPickError(null);
    try {
      const result = await pickDocumentFile({
        accept: requirement.accept,
        slotId: requirement.id,
        source,
      });
      if (!result.ok) {
        if (!result.cancelled && result.message) {
          setPickError(result.message);
        }
        return;
      }
      setPickError(null);
      onChange(result.file);
    } catch (err) {
      const message =
        err instanceof Error
          ? `Could not select file (${err.message}).`
          : 'Could not select file. Please try again.';
      setPickError(message);
    } finally {
      setPicking(null);
    }
  }

  const needsReselection = Boolean(file?.needsReselection);
  const displayError =
    error ??
    pickError ??
    (needsReselection
      ? `Please reselect ${requirement.label}. The previously selected file is no longer available.`
      : null);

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

      <View
        style={[
          styles.card,
          filled && !needsReselection && styles.cardFilled,
          displayError ? styles.cardError : null,
        ]}>
        <View style={styles.cardBody}>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.iconBadge,
                filled && !needsReselection && styles.iconBadgeFilled,
                needsReselection && styles.iconBadgeWarn,
              ]}>
              <Feather
                name={needsReselection ? 'alert-circle' : filled ? 'check' : 'upload'}
                size={16}
                color={
                  needsReselection
                    ? colors.pending
                    : filled
                      ? colors.success
                      : colors.textSecondary
                }
              />
            </View>
            <View style={styles.statusText}>
              <Text style={styles.status}>
                {needsReselection ? 'Reselection required' : documentStatusLabel(status)}
              </Text>
              {file && !needsReselection ? (
                <Text style={styles.filename} numberOfLines={1}>
                  {file.name}
                </Text>
              ) : (
                <Text style={styles.placeholder}>
                  {allowPdf ? 'Gallery, camera, or PDF' : 'Gallery or camera'}
                </Text>
              )}
            </View>
          </View>
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Choose ${requirement.label} from gallery`}
            onPress={() => {
              void onPick('gallery');
            }}
            disabled={Boolean(picking)}
            style={({ pressed }) => [
              styles.actionBtn,
              styles.actionPrimary,
              (pressed || picking === 'gallery') && styles.pressed,
            ]}
            testID={testID ? `${testID}-gallery` : undefined}>
            <Feather name="image" size={14} color={colors.ink} />
            <Text style={styles.actionPrimaryText}>
              {picking === 'gallery' ? 'Opening…' : 'Gallery'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Capture ${requirement.label} with camera`}
            onPress={() => {
              void onPick('camera');
            }}
            disabled={Boolean(picking)}
            style={({ pressed }) => [
              styles.actionBtn,
              styles.actionPrimary,
              (pressed || picking === 'camera') && styles.pressed,
            ]}
            testID={testID ? `${testID}-camera` : undefined}>
            <Feather name="camera" size={14} color={colors.ink} />
            <Text style={styles.actionPrimaryText}>
              {picking === 'camera' ? 'Opening…' : 'Camera'}
            </Text>
          </Pressable>
          {allowPdf ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Upload ${requirement.label} as PDF`}
              onPress={() => {
                void onPick('pdf');
              }}
              disabled={Boolean(picking)}
              style={({ pressed }) => [
                styles.actionBtn,
                (pressed || picking === 'pdf') && styles.pressed,
              ]}
              testID={testID ? `${testID}-pdf` : undefined}>
              <Feather name="file-text" size={14} color={colors.text} />
              <Text style={styles.actionText}>
                {picking === 'pdf' ? 'Opening…' : 'PDF'}
              </Text>
            </Pressable>
          ) : null}
          {filled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${requirement.label}`}
              onPress={() => {
                setPickError(null);
                onChange(null);
              }}
              disabled={Boolean(picking)}
              style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
              testID={testID ? `${testID}-remove` : undefined}>
              <Feather name="trash-2" size={14} color={colors.danger} />
              <Text style={styles.actionDangerText}>Remove</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {displayError ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {displayError}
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
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  badge: {
    borderRadius: radii.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  badgeRequired: {
    backgroundColor: colors.softYellow,
  },
  badgeOptional: {
    backgroundColor: colors.softBackground,
  },
  badgeText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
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
    borderRadius: radii.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: space.md,
    gap: space.md,
  },
  cardFilled: {
    borderStyle: 'solid',
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardError: {
    borderColor: colors.danger,
    borderStyle: 'solid',
  },
  cardBody: {
    gap: space.sm,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadgeFilled: {
    backgroundColor: colors.onlineWash,
  },
  iconBadgeWarn: {
    backgroundColor: colors.softYellow,
  },
  statusText: {
    flex: 1,
    gap: space.xxs,
    minWidth: 0,
  },
  status: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  filename: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  placeholder: {
    fontFamily: fonts.regular,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  actionBtn: {
    minHeight: 36,
    borderRadius: radii.xs,
    paddingHorizontal: space.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: space.xs,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  actionPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryDark,
  },
  actionPrimaryText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  actionText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.text,
  },
  actionDangerText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.danger,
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
