import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { PreviewPlaceholder } from '@/components/driver/PreviewPlaceholder';

/** Settings */
export default function SettingsScreen() {
  return (
    <DriverScreenLayout title="Settings">
      <PreviewPlaceholder
        title="Settings"
        description="Language, notification preferences, and app options for your partner account."
      />
    </DriverScreenLayout>
  );
}
