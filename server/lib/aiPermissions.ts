import { globalPrisma } from './prisma';
import { resolveCapabilities, resolveEffectivePolicies } from './permissions';

export type AIFeatureKey =
  | 'ai:antigravity_agent'
  | 'ai:subagent_delegation'
  | 'ai:scheduled_tasks'
  | 'ai:agent_builder'
  | 'ai:solution_builder'
  | 'ai:form_builder'
  | 'ai:page_builder'
  | 'ai:connector_architect'
  | 'ai:report_generator'
  | 'ai:formula_assistant'
  | 'ai:record_summary'
  | 'ai:document_template'
  | 'ai:workforce_onboarding'
  | 'ai:digital_twin'
  | 'ai:workflow_actions'
  | 'ai:smart_inbox'
  | 'ai:vector_embeddings'
  | 'ai:public_portal_chat'
  | 'ai:document_ocr'
  | 'ai:document_copilot'
  | 'ai:document_magic_populate'
  | 'ai:document_classification_pii'
  | 'ai:brand_kit_generator'
  | 'ai:document_record_converter'
  | 'ai:document_redaction'
  | 'ai:document_version_diff'
  | 'ai:document_obligation_extractor';

export type AIPolicyState = 'ALLOW' | 'DENY' | 'INHERIT';

export interface AIFeatureAccessResult {
  allowed: boolean;
  reason: string;
  level: 'SUPERADMIN' | 'MEMBER' | 'TEAM' | 'PERMISSION_GROUP' | 'TENANT' | 'SYSTEM';
  featureKey: string;
}

export const ALL_AI_FEATURES: AIFeatureKey[] = [
  'ai:antigravity_agent',
  'ai:subagent_delegation',
  'ai:scheduled_tasks',
  'ai:agent_builder',
  'ai:solution_builder',
  'ai:form_builder',
  'ai:page_builder',
  'ai:connector_architect',
  'ai:brand_kit_generator',
  'ai:report_generator',
  'ai:formula_assistant',
  'ai:record_summary',
  'ai:document_template',
  'ai:document_ocr',
  'ai:document_copilot',
  'ai:document_magic_populate',
  'ai:document_classification_pii',
  'ai:document_record_converter',
  'ai:document_redaction',
  'ai:document_version_diff',
  'ai:document_obligation_extractor',
  'ai:workforce_onboarding',
  'ai:digital_twin',
  'ai:workflow_actions',
  'ai:smart_inbox',
  'ai:vector_embeddings',
  'ai:public_portal_chat'
];

export interface AIFeatureCatalogItem {
  key: AIFeatureKey;
  label: string;
  category: 'Assistants & Agents' | 'Studios & Builders' | 'Documents & Knowledge' | 'Operations & Automation';
  description: string;
}

export const AI_FEATURE_CATALOG: AIFeatureCatalogItem[] = [
  { key: 'ai:antigravity_agent', label: 'Workspace Assistant', category: 'Assistants & Agents', description: 'Use the Aurora conversational assistant across workspaces.' },
  { key: 'ai:subagent_delegation', label: 'Specialist Sub-Agents', category: 'Assistants & Agents', description: 'Allow the assistant to delegate multi-step tasks to specialist sub-agents.' },
  { key: 'ai:scheduled_tasks', label: 'Scheduled AI Tasks', category: 'Assistants & Agents', description: 'Create and run recurring background AI tasks and briefings.' },
  { key: 'ai:public_portal_chat', label: 'Portal Chat Assistant', category: 'Assistants & Agents', description: 'Interact with AI chat widgets embedded on external Sites and Portals.' },
  { key: 'ai:solution_builder', label: 'Solution Studio AI', category: 'Studios & Builders', description: 'Generate and edit complete multi-module solutions with AI.' },
  { key: 'ai:agent_builder', label: 'Agent Studio AI', category: 'Studios & Builders', description: 'Create, configure, and test autonomous AI agents.' },
  { key: 'ai:form_builder', label: 'Form Studio AI', category: 'Studios & Builders', description: 'Generate form layouts, fields, and conditional logic with AI.' },
  { key: 'ai:page_builder', label: 'Site & Portal AI', category: 'Studios & Builders', description: 'Generate pages, sections, and layouts in Site Studio.' },
  { key: 'ai:connector_architect', label: 'Connector Architect AI', category: 'Studios & Builders', description: 'Design and scaffold API connectors and integration mappings with AI.' },
  { key: 'ai:brand_kit_generator', label: 'Brand Kit Generator', category: 'Studios & Builders', description: 'Generate colour palettes, typography, and brand themes with AI.' },
  { key: 'ai:formula_assistant', label: 'Formula Assistant', category: 'Studios & Builders', description: 'Write and debug calculated field formulas and validation rules with AI.' },
  { key: 'ai:report_generator', label: 'Analytics & Reports AI', category: 'Studios & Builders', description: 'Generate charts, KPIs, and natural-language data summaries.' },
  { key: 'ai:record_summary', label: 'Record Summarisation', category: 'Documents & Knowledge', description: 'Generate instant AI briefings and activity summaries on records.' },
  { key: 'ai:document_template', label: 'Document Templates AI', category: 'Documents & Knowledge', description: 'Draft and generate documents from templates using AI.' },
  { key: 'ai:document_ocr', label: 'Document OCR & Extraction', category: 'Documents & Knowledge', description: 'Extract text and structured fields from uploaded PDFs and images.' },
  { key: 'ai:document_copilot', label: 'Document Copilot', category: 'Documents & Knowledge', description: 'Chat with, review, and draft edits inside Universal Documents.' },
  { key: 'ai:document_magic_populate', label: 'Magic Populate', category: 'Documents & Knowledge', description: 'Auto-fill record fields from uploaded documents using AI.' },
  { key: 'ai:document_classification_pii', label: 'PII & Document Classification', category: 'Documents & Knowledge', description: 'Automatically classify document types and detect sensitive PII.' },
  { key: 'ai:document_record_converter', label: 'Document-to-Record Converter', category: 'Documents & Knowledge', description: 'Convert unstructured documents into structured Module records.' },
  { key: 'ai:document_redaction', label: 'PII Redaction', category: 'Documents & Knowledge', description: 'Automatically detect and redact sensitive personal data in documents.' },
  { key: 'ai:document_version_diff', label: 'Document Version Diff', category: 'Documents & Knowledge', description: 'Compare document revisions with AI-highlighted clause changes.' },
  { key: 'ai:document_obligation_extractor', label: 'Obligation Extractor', category: 'Documents & Knowledge', description: 'Extract deadlines, renewals, and contractual obligations from documents.' },
  { key: 'ai:vector_embeddings', label: 'Semantic Search & Embeddings', category: 'Documents & Knowledge', description: 'Index and search knowledge using AI vector embeddings.' },
  { key: 'ai:workflow_actions', label: 'AI Workflow Steps', category: 'Operations & Automation', description: 'Execute AI decision and generation steps inside Workflows and Automations.' },
  { key: 'ai:smart_inbox', label: 'Smart Inbox Triage', category: 'Operations & Automation', description: 'Draft replies, classify threads, and triage incoming messages with AI.' },
  { key: 'ai:workforce_onboarding', label: 'Workforce Onboarding AI', category: 'Operations & Automation', description: 'Assist with onboarding checklists, role recommendations, and staff setup.' },
  { key: 'ai:digital_twin', label: 'Digital Twin Simulation', category: 'Operations & Automation', description: 'Run predictive operational simulations and scenario modelling.' },
];

/**
 * Resolves access to an AI feature across the 4-tier hierarchy:
 * 1. User Override (TenantMember.aiOverrides)
 * 2. Team Override (Team.aiOverrides)
 * 3. Permission Group Capabilities (PermissionGroup.capabilities via resolveCapabilities)
 * 4. Tenant Global Defaults (TenantAIMapping.featureDefaults)
 */
export async function resolveAIFeatureAccess(options: {
  tenantId: string;
  userId?: string;
  featureKey: string;
  db?: any;
}): Promise<AIFeatureAccessResult> {
  const { tenantId, userId, featureKey } = options;
  const db = options.db || globalPrisma;

  if (!userId || userId === 'system' || userId === 'superadmin') {
    return {
      allowed: true,
      reason: 'System/SuperAdmin bypass',
      level: 'SUPERADMIN',
      featureKey
    };
  }

  // Check if user is SuperAdmin in User model
  try {
    const userRecord = await db.user.findUnique({
      where: { id: userId },
      select: { isSuperAdmin: true }
    });
    if (userRecord?.isSuperAdmin) {
      return {
        allowed: true,
        reason: 'SuperAdmin privilege',
        level: 'SUPERADMIN',
        featureKey
      };
    }
  } catch (e) {
    // Non-fatal if user lookup fails
  }

  // Fetch Member with Team and Permission Groups
  let member: any = null;
  try {
    member = await db.tenantMember.findFirst({
      where: { tenantId, userId },
      include: {
        team: true,
        permissionGroups: true
      }
    });
  } catch (e) {
    console.warn('[AIPermissions] Error fetching member record:', e);
  }

  // 1. User / Member Override Check
  if (member?.aiOverrides && typeof member.aiOverrides === 'object') {
    const userOverride = (member.aiOverrides as Record<string, string>)[featureKey];
    if (userOverride === 'ALLOW') {
      return {
        allowed: true,
        reason: 'Explicit Member Level Override: ALLOW',
        level: 'MEMBER',
        featureKey
      };
    }
    if (userOverride === 'DENY') {
      return {
        allowed: false,
        reason: 'Explicit Member Level Override: DENY',
        level: 'MEMBER',
        featureKey
      };
    }
  }

  // 2. Team Override Check
  if (member?.team?.aiOverrides && typeof member.team.aiOverrides === 'object') {
    const teamOverride = (member.team.aiOverrides as Record<string, string>)[featureKey];
    if (teamOverride === 'ALLOW') {
      return {
        allowed: true,
        reason: `Explicit Team Override (${member.team.name}): ALLOW`,
        level: 'TEAM',
        featureKey
      };
    }
    if (teamOverride === 'DENY') {
      return {
        allowed: false,
        reason: `Explicit Team Override (${member.team.name}): DENY`,
        level: 'TEAM',
        featureKey
      };
    }
  }

  // 3. Permission Group / Role Policies & Capabilities Check
  if (member) {
    const groupIds = (member.permissionGroups || []).map((mpg: any) => mpg.permissionGroupId);
    if (groupIds.length > 0) {
      try {
        const effective = await resolveEffectivePolicies(groupIds, tenantId);
        const explicitDecision = effective.aiPolicies?.[featureKey];
        if (explicitDecision === 'DENY') {
          return {
            allowed: false,
            reason: 'Role Builder AI Policy: DENY',
            level: 'PERMISSION_GROUP',
            featureKey
          };
        }
        if (explicitDecision === 'ALLOW') {
          return {
            allowed: true,
            reason: 'Role Builder AI Policy: ALLOW',
            level: 'PERMISSION_GROUP',
            featureKey
          };
        }

        const capabilities = effective.capabilities.length > 0
          ? effective.capabilities
          : await resolveCapabilities(groupIds, tenantId);
        const capsSet = new Set(capabilities);

        // Check explicit negation first (e.g. !ai:antigravity_agent)
        if (capsSet.has(`!${featureKey}`) || capsSet.has('!ai:*')) {
          return {
            allowed: false,
            reason: 'Permission Group explicit restriction',
            level: 'PERMISSION_GROUP',
            featureKey
          };
        }

        // Check direct capability, domain wildcard, or global wildcard
        if (capsSet.has(featureKey) || capsSet.has('ai:*') || capsSet.has('*:*')) {
          return {
            allowed: true,
            reason: 'Permission Group Capability granted',
            level: 'PERMISSION_GROUP',
            featureKey
          };
        }
      } catch (e) {
        console.warn('[AIPermissions] Error resolving capabilities:', e);
      }
    }
  }

  // 4. Tenant Global Defaults Check
  try {
    const mapping = await db.tenantAIMapping.findUnique({
      where: { tenantId }
    });

    if (mapping?.featureDefaults && typeof mapping.featureDefaults === 'object') {
      const defaults = mapping.featureDefaults as Record<string, boolean>;
      if (featureKey in defaults) {
        const isDefaultEnabled = Boolean(defaults[featureKey]);
        return {
          allowed: isDefaultEnabled,
          reason: isDefaultEnabled ? 'Tenant Global Default: Enabled' : 'Tenant Global Default: Disabled',
          level: 'TENANT',
          featureKey
        };
      }
    }
  } catch (e) {
    console.warn('[AIPermissions] Error reading tenantAIMapping featureDefaults:', e);
  }

  // 5. System Default Fallback (Enabled by default)
  return {
    allowed: true,
    reason: 'System Default Baseline: Enabled',
    level: 'SYSTEM',
    featureKey
  };
}

/**
 * Throws a standard 403 error if the user is not allowed to access the specified AI feature.
 */
export async function checkAIFeatureOrThrow(
  tenantId: string,
  userId: string | undefined,
  featureKey: string,
  db: any = globalPrisma
): Promise<AIFeatureAccessResult> {
  const result = await resolveAIFeatureAccess({ tenantId, userId, featureKey, db });
  if (!result.allowed) {
    const error: any = new Error(`AI Feature '${featureKey}' is disabled for your account (${result.reason}).`);
    error.status = 403;
    error.code = 'AI_FEATURE_DISABLED';
    error.featureKey = featureKey;
    error.reason = result.reason;
    throw error;
  }
  return result;
}

/**
 * Returns the effective access status for all 19 AI features for a specific user.
 */
export async function getAllUserEffectiveAIPolicies(
  tenantId: string,
  userId: string | undefined,
  db: any = globalPrisma
): Promise<Record<string, { allowed: boolean; reason: string; level: string }>> {
  const results: Record<string, { allowed: boolean; reason: string; level: string }> = {};

  await Promise.all(
    ALL_AI_FEATURES.map(async key => {
      const res = await resolveAIFeatureAccess({ tenantId, userId, featureKey: key, db });
      results[key] = {
        allowed: res.allowed,
        reason: res.reason,
        level: res.level
      };
    })
  );

  return results;
}
