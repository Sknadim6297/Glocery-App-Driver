import { PartnerInfoScreen } from '@/components/driver/PartnerInfoScreen';

export default function PerformanceScreen() {
  return (
    <PartnerInfoScreen
      title="Performance"
      heading="Performance"
      description="Delivery performance summaries will appear here when scoring is available for your shifts."
      icon="chart-line"
      stats={[
        { label: 'Acceptance', value: '96%' },
        { label: 'On-time', value: '94%' },
        { label: 'Rating', value: '4.8' },
      ]}
    />
  );
}
