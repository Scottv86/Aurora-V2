import { DocumentTemplate, GeneratedDocument } from '../types/platform';
import {
  compileBlocksToHTML,
  evaluateMergePipes,
  resolveKpiSnapshotsForBlocks,
} from '../components/ContentBuilder/contentCompiler';

export interface TemplateDependency {
  kind: string;
  id: string;
  name: string;
  detail?: string;
}

export interface TemplateDependenciesResponse {
  templateId: string;
  templateName: string;
  generatedDocumentCount: number;
  dependencies: TemplateDependency[];
  totalDependencies: number;
}

async function resolveDocAuthHeaders(explicitTenantId?: string): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const { supabase } = await import('../lib/supabase');
    const { data } = await supabase.auth.getSession();
    const token =
      data?.session?.access_token ||
      (import.meta as any).env?.VITE_DEV_TOKEN ||
      localStorage.getItem('aurora_token') ||
      '';
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const tenantId = explicitTenantId || localStorage.getItem('aurora_active_tenant_id') || '';
    if (tenantId) headers['x-tenant-id'] = tenantId;
  } catch {
    // non-fatal
  }
  return headers;
}

function parseDbTemplate(t: any): DocumentTemplate {
  let descText = t.description || '';
  let type: DocumentTemplate['type'] = t.type || 'letter';
  let metadata: Record<string, any> = t.metadata && typeof t.metadata === 'object' ? t.metadata : {};

  if (typeof t.description === 'string' && t.description.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(t.description);
      if (parsed && typeof parsed === 'object' && ('text' in parsed || 'type' in parsed || 'metadata' in parsed)) {
        descText = parsed.text || '';
        if (!t.type && parsed.type) type = parsed.type;
        if ((!t.metadata || Object.keys(t.metadata).length === 0) && parsed.metadata) {
          metadata = parsed.metadata;
        }
      }
    } catch {
      // keep raw description
    }
  }

  return {
    id: t.id,
    tenantId: t.tenantId || 'default',
    name: t.name,
    type: (['email', 'letter', 'page', 'message'].includes(String(type)) ? type : 'letter') as DocumentTemplate['type'],
    description: descText,
    moduleId: t.moduleId || undefined,
    brandKitId: t.brandKitId || undefined,
    slug: t.slug || metadata?.slug || undefined,
    folder: t.folder || undefined,
    tags: Array.isArray(t.tags) ? t.tags : [],
    fontFamily: t.fontFamily || 'Inter',
    blocks: Array.isArray(t.blocks) ? t.blocks : undefined,
    content: t.content || '',
    metadata,
    status: (t.status as any) || 'Draft',
    version: t.version || 1,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    createdBy: t.createdBy || 'user',
  };
}

/**
 * Legacy synchronous accessor kept as empty fallback for pickers that haven't awaited getTemplates().
 */
export function getDocumentTemplates(): DocumentTemplate[] {
  return [];
}

export const DocumentService = {
  async getTemplates(tenantId?: string, moduleId?: string): Promise<DocumentTemplate[]> {
    const { API_BASE_URL } = await import('../config');
    const headers = await resolveDocAuthHeaders(tenantId);
    const params = new URLSearchParams();
    if (moduleId) params.set('moduleId', moduleId);
    const qs = params.toString() ? `?${params.toString()}` : '';

    const res = await fetch(`${API_BASE_URL}/api/content/templates${qs}`, { headers });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to load templates (${res.status})`);
    }
    const rows = await res.json();
    return Array.isArray(rows) ? rows.map(parseDbTemplate) : [];
  },

  async getTemplate(tenantId: string, templateId: string): Promise<DocumentTemplate> {
    const { API_BASE_URL } = await import('../config');
    const headers = await resolveDocAuthHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/content/templates/${encodeURIComponent(templateId)}`, { headers });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to load template (${res.status})`);
    }
    return parseDbTemplate(await res.json());
  },

  async getTemplatesByType(tenantId?: string, type?: DocumentTemplate['type'], moduleId?: string) {
    const all = await this.getTemplates(tenantId, moduleId);
    if (!type) return all;
    return all.filter((t: DocumentTemplate) => (t.type || 'letter') === type);
  },

  async saveTemplate(tenantId: string, template: Partial<DocumentTemplate>): Promise<DocumentTemplate> {
    const { API_BASE_URL } = await import('../config');
    const headers = await resolveDocAuthHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/content/templates`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: template.id,
        name: template.name,
        description: template.description || '',
        type: template.type || 'letter',
        moduleId: template.moduleId || null,
        brandKitId: template.brandKitId || null,
        slug: template.slug || template.metadata?.slug || null,
        folder: template.folder || null,
        tags: template.tags || [],
        fontFamily: template.fontFamily || 'Inter',
        blocks: template.blocks || [],
        metadata: template.metadata || {},
        content: template.content || '',
        status: template.status || 'Draft',
        createdBy: template.createdBy,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to save template (${res.status})`);
    }
    return parseDbTemplate(await res.json());
  },

  async duplicateTemplate(tenantId: string, templateId: string, name?: string): Promise<DocumentTemplate> {
    const { API_BASE_URL } = await import('../config');
    const headers = await resolveDocAuthHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/content/templates/${encodeURIComponent(templateId)}/duplicate`, {
      method: 'POST',
      headers,
      body: JSON.stringify(name ? { name } : {}),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to duplicate template (${res.status})`);
    }
    return parseDbTemplate(await res.json());
  },

  async deleteTemplate(tenantId: string, templateId: string): Promise<boolean> {
    const { API_BASE_URL } = await import('../config');
    const headers = await resolveDocAuthHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/content/templates/${encodeURIComponent(templateId)}`, {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to delete template (${res.status})`);
    }
    return true;
  },

  async getTemplateDependencies(tenantId: string, templateId: string): Promise<TemplateDependenciesResponse> {
    const { API_BASE_URL } = await import('../config');
    const headers = await resolveDocAuthHeaders(tenantId);
    const res = await fetch(
      `${API_BASE_URL}/api/content/templates/${encodeURIComponent(templateId)}/dependencies`,
      { headers }
    );
    if (!res.ok) {
      return {
        templateId,
        templateName: '',
        generatedDocumentCount: 0,
        dependencies: [],
        totalDependencies: 0,
      };
    }
    return await res.json();
  },

  async renderTemplate(
    tenantId: string,
    template: DocumentTemplate,
    recordData: Record<string, any>
  ): Promise<string> {
    let enrichedData = { ...recordData };
    if (template.blocks && template.blocks.length > 0) {
      const kpiData = await resolveKpiSnapshotsForBlocks(tenantId, template.blocks);
      enrichedData = { ...enrichedData, ...kpiData };
      return compileBlocksToHTML(template.blocks, {
        globalFont: template.fontFamily || 'Inter',
        data: enrichedData,
        evaluateConditions: true,
        highlightVariables: false,
      });
    }
    return evaluateMergePipes(template.content || '', enrichedData, false);
  },

  async generateDocument(
    tenantId: string,
    template: DocumentTemplate,
    recordData: Record<string, any>,
    userId: string
  ): Promise<GeneratedDocument> {
    const { API_BASE_URL } = await import('../config');
    const headers = await resolveDocAuthHeaders(tenantId);

    // Prefer server-side generation endpoint when template is persisted
    if (template.id) {
      const serverRes = await fetch(
        `${API_BASE_URL}/api/content/templates/${encodeURIComponent(template.id)}/generate`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            recordId: recordData.id || recordData.record_id,
            moduleId: template.moduleId,
            data: recordData,
            status: 'Generated',
          }),
        }
      );
      if (serverRes.ok) {
        return await serverRes.json();
      }
    }

    // Fallback: compile locally with full pipes + conditional rules and persist to generated-documents
    const renderedHtml = await this.renderTemplate(tenantId, template, recordData);
    const res = await fetch(`${API_BASE_URL}/api/data/generated-documents`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        templateId: template.id,
        templateVersion: template.version || 1,
        recordId: recordData.id || recordData.record_id || null,
        moduleId: template.moduleId || null,
        name: `${template.name}_${(recordData.id as string) || Date.now()}`,
        status: 'Generated',
        generatedBy: userId,
        dataSnapshot: recordData,
        content: renderedHtml,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to save generated document (${res.status})`);
    }
    return await res.json();
  },

  async sendTestEmail(
    tenantId: string,
    templateId: string,
    to: string,
    data: Record<string, any> = {},
    brandKitId?: string
  ): Promise<{ success: boolean; to: string; subject: string; smtpSent: boolean; simulated: boolean }> {
    const { API_BASE_URL } = await import('../config');
    const headers = await resolveDocAuthHeaders(tenantId);
    const res = await fetch(
      `${API_BASE_URL}/api/content/templates/${encodeURIComponent(templateId)}/send-test`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ to, data, brandKitId }),
      }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to send test email (${res.status})`);
    }
    return await res.json();
  },

  async getDocuments(tenantId: string, recordId?: string): Promise<GeneratedDocument[]> {
    const { API_BASE_URL } = await import('../config');
    const headers = await resolveDocAuthHeaders(tenantId);
    const qs = recordId ? `?recordId=${encodeURIComponent(recordId)}` : '';
    const res = await fetch(`${API_BASE_URL}/api/content/documents${qs}`, { headers });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to load generated documents (${res.status})`);
    }
    const rows = await res.json();
    return Array.isArray(rows) ? rows : [];
  },

  async deleteDocument(tenantId: string, docId: string): Promise<boolean> {
    const { API_BASE_URL } = await import('../config');
    const headers = await resolveDocAuthHeaders(tenantId);
    const res = await fetch(`${API_BASE_URL}/api/content/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to delete document (${res.status})`);
    }
    return true;
  },
};
