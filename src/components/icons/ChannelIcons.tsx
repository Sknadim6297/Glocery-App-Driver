import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

type IconProps = {
  color: string;
  size?: number;
};

/** Chat-bubble outline for SMS resend. */
export function SmsIcon({ color, size = 22 }: IconProps) {
  return (
    <MaterialCommunityIcons
      name="message-text-outline"
      size={size}
      color={color}
      accessibilityElementsHidden
    />
  );
}

/** WhatsApp mark — use white on the green CTA. */
export function WhatsAppIcon({ color, size = 22 }: IconProps) {
  return (
    <MaterialCommunityIcons name="whatsapp" size={size} color={color} accessibilityElementsHidden />
  );
}
