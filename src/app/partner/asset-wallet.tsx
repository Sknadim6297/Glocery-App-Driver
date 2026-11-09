import { PartnerInfoScreen } from '@/components/driver/PartnerInfoScreen';

export default function AssetWalletScreen() {
  return (
    <PartnerInfoScreen
      title="Asset Wallet"
      heading="Asset Wallet"
      description="Asset wallet balances and equipment deposits will appear here when issued by your store."
      icon="wallet-outline"
      stats={[
        { label: 'Balance', value: '₹0.00' },
        { label: 'Deposits', value: '0' },
        { label: 'Equipment', value: 'None' },
      ]}
    />
  );
}
