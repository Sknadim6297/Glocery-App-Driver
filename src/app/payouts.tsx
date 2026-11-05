import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { PreviewPlaceholder } from '@/components/driver/PreviewPlaceholder';

/** Payout Details */
export default function PayoutsScreen() {
  return (
    <DriverScreenLayout title="Payout Details">
      <PreviewPlaceholder
        title="Payout Details"
        description="Bank account, UPI, and settlement schedule for your partner payouts."
      />
    </DriverScreenLayout>
  );
}