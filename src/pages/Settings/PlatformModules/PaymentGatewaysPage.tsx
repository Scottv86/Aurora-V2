import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CreditCard, SlidersHorizontal } from 'lucide-react';
import { usePlatform } from '../../../hooks/usePlatform';
import {
  PaymentGatewaysTab,
  PaymentGatewaysTabKey,
} from '../../../components/Platform/Payments/PaymentGatewaysTab';
import {
  SettingsSubNavLayout,
  SettingsSubNavItem,
} from '../../../components/Settings/SettingsSubNavLayout';
import { CONFIGURE_SECONDARY_BTN } from '../../../components/Settings/ConfigurePrimitives';
import { PageLoader } from '../../../components/UI/PageLoader';

const resolveTabFromParam = (param: string | null): PaymentGatewaysTabKey => {
  if (param === 'gateways' || param === 'accounts') return 'GATEWAYS';
  return 'CHANNELS';
};

export const PaymentGatewaysPage: React.FC = () => {
  const { tenant } = usePlatform();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<PaymentGatewaysTabKey>(() =>
    resolveTabFromParam(searchParams.get('tab'))
  );
  const [connectionsCount, setConnectionsCount] = useState<number>(0);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'gateways' || tabParam === 'accounts') {
      setActiveTab('GATEWAYS');
    } else if (tabParam === 'pos' || tabParam === 'channels') {
      setActiveTab('CHANNELS');
    }
  }, [searchParams]);

  const handleTabChange = (next: string) => {
    const tabKey: PaymentGatewaysTabKey = next === 'GATEWAYS' ? 'GATEWAYS' : 'CHANNELS';
    setActiveTab(tabKey);
    setSearchParams(tabKey === 'GATEWAYS' ? { tab: 'gateways' } : { tab: 'channels' });
  };

  if (!tenant?.id) {
    return (
      <div className="flex-1 min-h-[calc(100vh-4rem)] bg-zinc-50/40 dark:bg-zinc-950 flex flex-col">
        <PageLoader variant="panel" label="Loading workspace context..." />
      </div>
    );
  }

  const subNavItems: SettingsSubNavItem[] = [
    {
      id: 'CHANNELS',
      label: 'Sales Channels & POS',
      icon: SlidersHorizontal,
    },
    {
      id: 'GATEWAYS',
      label: 'Connected Gateways & Terminals',
      icon: CreditCard,
      badge: connectionsCount,
    },
  ];

  return (
    <SettingsSubNavLayout
      title="Payments & Point of Sale"
      description="Configure third-party payment gateways, bank merchant accounts, EFTPOS card readers, and webhooks across POS, invoices, and online portals."
      icon={CreditCard}
      sectionTitle="Payments & POS"
      items={subNavItems}
      activeId={activeTab}
      onTabChange={handleTabChange}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/workspace/settings/platform-modules/transactions')}
            className={CONFIGURE_SECONDARY_BTN}
          >
            <ArrowLeft size={13} />
            <span>Transactions ledger</span>
          </button>
        </div>
      }
    >
      <PaymentGatewaysTab
        tenantId={tenant.id}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onConnectionsCountChange={setConnectionsCount}
      />
    </SettingsSubNavLayout>
  );
};

export default PaymentGatewaysPage;
