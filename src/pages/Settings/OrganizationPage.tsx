import { useState } from 'react';
import {
  Building2,
  Globe2,
  Search,
  Settings2,
  Building,
  Save,
} from 'lucide-react';
import { usePlatform } from '../../hooks/usePlatform';
import { LicenseGate, LicenseRestrictedPlaceholder } from '../../components/Auth/LicenseGate';
import { GeneralSettings } from '../../components/Settings/Organization/GeneralSettings';
import { RegionalSettings } from '../../components/Settings/Organization/RegionalSettings';
import { MetadataSettings } from '../../components/Settings/Organization/MetadataSettings';
import { WorkspaceSettings } from '../../components/Settings/Organization/WorkspaceSettings';
import { SettingsSubNavLayout, SettingsSubNavItem } from '../../components/Settings/SettingsSubNavLayout';
import { CONFIGURE_PRIMARY_BTN } from '../../components/Settings/ConfigurePrimitives';
import { PageLoader } from '../../components/UI/PageLoader';

export const OrganizationPage = () => {
  const { tenant, updateTenant, isLoading } = usePlatform();
  const [activeTab, setActiveTab] = useState('general');

  if (isLoading) {
    return (
      <PageLoader
        variant="panel"
        label="Syncing Organisation..."
        icon={Building}
        className="min-h-[500px]"
      />
    );
  }

  const subNavItems: SettingsSubNavItem[] = [
    {
      id: 'general',
      label: 'General',
      icon: Building2,
      description: 'Profile & identity',
    },
    {
      id: 'regional',
      label: 'Localization',
      icon: Globe2,
      description: 'Timezones & currency',
    },
    {
      id: 'metadata',
      label: 'SEO & Social',
      icon: Search,
      description: 'Meta tags & sharing',
    },
    {
      id: 'workspace',
      label: 'Workspace',
      icon: Settings2,
      description: 'Default layouts & home',
    },
  ];

  return (
    <LicenseGate fallback={<div className="p-10"><LicenseRestrictedPlaceholder /></div>}>
      <SettingsSubNavLayout
        title="Organisation"
        description="Configure your organization's core identity, visual branding, and global system defaults."
        icon={Building}
        items={subNavItems}
        activeId={activeTab}
        onTabChange={setActiveTab}
        actions={
          <button
            type="submit"
            form="org-settings-form"
            className={CONFIGURE_PRIMARY_BTN}
          >
            <Save size={14} />
            Save Changes
          </button>
        }
      >
        {activeTab === 'general' && (
          <GeneralSettings tenant={tenant} onUpdate={updateTenant} />
        )}
        {activeTab === 'regional' && (
          <RegionalSettings tenant={tenant} onUpdate={updateTenant} />
        )}
        {activeTab === 'metadata' && (
          <MetadataSettings tenant={tenant} onUpdate={updateTenant} />
        )}
        {activeTab === 'workspace' && (
          <WorkspaceSettings tenant={tenant} onUpdate={updateTenant} />
        )}
      </SettingsSubNavLayout>
    </LicenseGate>
  );
};
