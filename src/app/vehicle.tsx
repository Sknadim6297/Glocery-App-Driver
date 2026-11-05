import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { PreviewPlaceholder } from '@/components/driver/PreviewPlaceholder';

/** Vehicle Details */
export default function VehicleScreen() {
  return (
    <DriverScreenLayout title="Vehicle Details">
      <PreviewPlaceholder
        title="Vehicle Details"
        description="Your registered delivery vehicle, documents, and insurance details will appear here."
      />
    </DriverScreenLayout>
  );
}