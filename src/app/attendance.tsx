import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { PreviewPlaceholder } from '@/components/driver/PreviewPlaceholder';

/** Attendance / Work Hours — UI preview. */
export default function AttendanceScreen() {
  return (
    <DriverScreenLayout title="Attendance">
      <PreviewPlaceholder
        title="Attendance / Work Hours"
        description="Store duty hours, check-in history, and weekly work summaries for your shifts."
      />
    </DriverScreenLayout>
  );
}
