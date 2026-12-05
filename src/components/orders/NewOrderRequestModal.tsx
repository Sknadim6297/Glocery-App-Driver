import { Feather } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { ActionButton } from '@/components/ui/ActionButton';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { buildNewOrderRequestPresentation } from '@/orders/newOrderRequest';

type NewOrderRequestModalProps = {
  visible: boolean;
  resetKey: string;
  busy?: boolean;
  canAccept?: boolean;
  canReject?: boolean;
  statusMessage?: string | null;
  onAccept: () => boolean | void | Promise<boolean | void>;
  onReject: () => boolean | void | Promise<boolean | void>;
};

/**
 * Centered New Order Request popup over Waiting for Orders.
 * No order details before accept. Backdrop is non-dismissible.
 */
export function NewOrderRequestModal({
  visible,
  resetKey,
  busy = false,
  canAccept = true,
  canReject = true,
  statusMessage = null,
  onAccept,
  onReject,
}: NewOrderRequestModalProps) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width - space.xl * 2, 360);
  const copy = buildNewOrderRequestPresentation();
  const locked = busy;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        // Accidental dismiss blocked — Accept / Reject only.
      }}
      testID="new-order-request-modal">
      <View style={styles.backdrop} testID="new-order-request-backdrop">
        <Pressable style={StyleSheet.absoluteFillObject} accessibilityElementsHidden />
        <View style={[styles.card, { width: cardWidth }]} testID="new-order-request-card">
          <View style={styles.iconWrap} testID="new-order-request-icon">
            <Feather name="package" size={28} color={colors.primaryInk} />
          </View>
          <Text style={styles.title} testID="new-order-request-title">
            {copy.title}
          </Text>
          <Text style={styles.subtitle} testID="new-order-request-subtitle">
            {copy.subtitle}
          </Text>

          {statusMessage ? (
            <Text
              style={styles.errorText}
              accessibilityRole="alert"
              testID="new-order-request-error">
              {statusMessage}
            </Text>
          ) : null}

          {locked ? (
            <View style={styles.loadingRow} testID="new-order-request-loading">
              <ActivityIndicator color={colors.primaryInk} />
              <Text style={styles.loadingText}>Please wait…</Text>
            </View>
          ) : null}

          <View style={styles.actions} key={resetKey}>
            <ActionButton
              label={copy.acceptLabel}
              variant="primary"
              flex
              disabled={!canAccept || locked}
              loading={locked && canAccept}
              onPress={() => {
                void onAccept();
              }}
              testID="new-order-request-accept"
            />
            <ActionButton
              label={copy.rejectLabel}
              variant="secondary"
              flex
              disabled={!canReject || locked}
              onPress={() => {
                void onReject();
              }}
              testID="new-order-request-reject"
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(23, 26, 32, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    paddingBottom: space.lg,
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: space.sm,
  },
  errorText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
    textAlign: 'center',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginBottom: space.xs,
  },
  loadingText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: space.sm,
    width: '100%',
    marginTop: space.sm,
  },
});
