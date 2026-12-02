import React from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { GlobalMetricEmbed } from '../../components/UI/GlobalMetricEmbed';
import { KpiCardVariant } from '../../types/kpi';

/**
 * Standalone frameless embed page for Global Metrics (`/embed/metric/:slug`).
 * Used for external iframes (Notion, Confluence, intranets) and TV wallboards.
 * Only renders metrics where `allowExternalEmbed` is enabled in Metric Studio.
 */
export const PublicMetricEmbedPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();

  const tenantId = searchParams.get('tenantId') || 't1';
  const variant = (searchParams.get('variant') as KpiCardVariant) || 'standard';
  const accountId = searchParams.get('accountId') || undefined;
  const theme = searchParams.get('theme') || '';

  return (
    <div
      className={
        theme === 'dark'
          ? 'dark min-h-screen w-full bg-zinc-950 p-4 flex items-center justify-center'
          : 'min-h-screen w-full bg-transparent p-4 flex items-center justify-center'
      }
    >
      <div className="w-full max-w-md">
        <GlobalMetricEmbed
          config={{
            kpiId: slug || '',
            variant,
            showRefresh: true,
            interactive: false
          }}
          runtimeContext={accountId ? { portalAccountId: accountId } : undefined}
          tenantIdOverride={tenantId}
          publicMode={true}
        />
      </div>
    </div>
  );
};

export default PublicMetricEmbedPage;
