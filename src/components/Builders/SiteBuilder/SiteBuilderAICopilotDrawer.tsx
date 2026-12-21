import React, { useMemo } from 'react';
import { StudioAICopilotDrawer } from '../Common/StudioAICopilotDrawer';
import { SitePage, SiteWidget } from '../../../services/siteService';

interface SiteBuilderAICopilotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  siteId?: string;
  siteName: string;
  domain?: string;
  status?: string;
  activeTab?: string;
  pages: SitePage[];
  activePage?: SitePage;
  selectedWidget?: SiteWidget | null;
  width?: number;
  isResizing?: boolean;
  overlayMode?: boolean;
  onStartResize?: (e: React.MouseEvent) => void;
}

const TAB_CONTEXT_LABELS: Record<string, string> = {
  pages: 'Pages',
  widgets: 'Blocks & Widgets',
  branding: 'Theme & Brand',
  seo: 'SEO & Metadata',
  service_desk: 'Live Chat & AI Concierge',
  submissions: 'Form Submissions',
  code: 'Custom Code',
  typography: 'Typography',
  localization: 'Languages',
  domains: 'Domain & SSL',
  settings: 'Site Settings',
  analytics: 'Analytics',
  history: 'Version History',
};

/**
 * Sites Studio adapter over the shared StudioAICopilotDrawer so
 * Sites Studio uses Aurora's single unified AI engine (Antigravity Agent).
 */
export const SiteBuilderAICopilotDrawer: React.FC<SiteBuilderAICopilotDrawerProps> = ({
  isOpen,
  onClose,
  siteId,
  siteName,
  domain,
  status = 'draft',
  activeTab = 'pages',
  pages,
  activePage,
  selectedWidget,
  width = 360,
  isResizing = false,
  overlayMode = false,
  onStartResize,
}) => {
  const activeContextLabel = TAB_CONTEXT_LABELS[activeTab] || 'Sites Studio';

  const siteEntityContext = useMemo(
    () => ({
      domain: 'site_builder',
      id: siteId || 'new',
      title: siteName || 'Untitled Site',
      status: status.toUpperCase(),
      activeTab: activeContextLabel,
      keyAttributes: {
        siteDomain: domain || '',
        pagesCount: pages.length,
        pages: pages.map((p) => `${p.title} (${p.slug}, ${p.widgets?.length || 0} widgets)`).join('; '),
        activePage: activePage ? `${activePage.title} (${activePage.slug})` : 'None',
        selectedWidget: selectedWidget ? `${selectedWidget.title} (${selectedWidget.type})` : 'None',
      },
    }),
    [siteId, siteName, domain, status, activeContextLabel, pages, activePage, selectedWidget]
  );

  return (
    <StudioAICopilotDrawer
      isOpen={isOpen}
      onClose={onClose}
      entityContext={siteEntityContext}
      width={width}
      isResizing={isResizing}
      overlayMode={overlayMode}
      onStartResize={onStartResize}
    />
  );
};
