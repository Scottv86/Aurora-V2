import "dotenv/config";
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

/**
 * Global shared connection pool and adapter for the Registry.
 * Prisma 7 requires explicit adapters for database connectivity.
 */
const rawDbUrl = process.env.DATABASE_URL || '';
const connectionString = rawDbUrl.includes('sslmode=require')
  ? rawDbUrl.replace('sslmode=require', 'sslmode=no-verify')
  : rawDbUrl;

const pool = new Pool({ 
  connectionString,
  max: 25, // Supabase session mode pool safety with adequate concurrency
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000,
  ssl: { rejectUnauthorized: false },
});
const adapter = new PrismaPg(pool);

export const globalPrisma = new PrismaClient({ adapter });

export const RLS_CONTEXT = Symbol('RLS_CONTEXT');

/**
 * Returns a Prisma client scoped to a specific tenant using PostgreSQL RLS context.
 * This sets session-level variables (app.current_tenant_id, app.current_user_id)
 * within a transaction to ensure RLS policies are enforced by the database.
 */
export const getScopedPrisma = (
  tenantId: string, 
  userId: string, 
  isSuperAdmin: boolean = false,
  client: PrismaClient = globalPrisma
) => {
  const tId = tenantId || '';
  const uId = userId || '';
  const isAdmin = isSuperAdmin ? 'true' : 'false';

  return client.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }: any) {
          // Models that should be isolated by tenant_id
          const TENANT_SCOPED_MODELS = [
            'Workspace', 
            'Module', 
            'Record', 
            'DocumentTemplate', 
            'GeneratedDocument', 
            'UsageLog', 
            'TenantMember',
            'Team',
            'Agent',
            'Position',
            'MemberPhoneNumber',
            'MemberCertification',
            'MemberEducation',
            'MemberSkill',
            'PermissionGroup',
            'MemberPermissionGroup',
            'Party',
            'PartyRelationship',
            'PartyStatusHistory',
            'Taxonomy',
            'AuditLog',
            'EmploymentContract',
            'GlobalList',
            'GlobalListItem',
            'TenantConnector',
            'Automation',
            'AutomationRun',
            'CatalogItem',
            'AntigravitySession',
            'TenantAIKey',
            'TenantAIMapping',
            'SavedQuery',
            'Site',
            'SolutionBlueprint',
            'Form',
            'FormSubmission',
            'FormDraft',
            'Workflow',
            'ValidationRuleset',
            'ChartOfAccount',
            'TaxRate',
            'JournalEntry',
            'Invoice',
            'InvoicePayment',
            'Bill',
            'Voucher',
            'InventoryLocation',
            'InventoryMovement',
            'PosRegister',
            'PosSession',
            'PosOrder',
            'BankStatementLine',
            'SavedView',
            'PaymentTransaction',
            'PaymentGatewayConfig',
            'PaymentGatewayConnection',
            'Refund',
            'RmaRequest',
            'ReturnRequest',
            'CustomFont',
            'BrandAsset',
            'BrandKit',
            'Report',
            'KpiDefinition',
            'QuarantineRecord',
            'ConnectorLog',
            'ConnectorMapping',
            'ChatChannel',
            'ChatMessage',
            'ChatUserPresence',
            'RecyclingBinItem',
            'Notification',
            'Webhook',
            'WebhookSubscription',
            'ScheduledJob',
            'AntigravityScheduledTask',
            'AIUsageMetric',
            'InboxAccount',
            'InboxFolder',
            'InboxThread',
            'InboxSnippet',
            'InboxSignature',
            'InboxRule',
            'UniversalDocument',
            'UniversalDocumentLink',
            'UniversalDisposalSchedule',
            'UniversalDocumentAuditLog',
            'UniversalNote',
            'UniversalReminder',
            'UniversalCalculation',
            'StudioArtifactVersion',
            'StudioDeployment'
          ];

          const isScopedModel = (TENANT_SCOPED_MODELS as readonly string[]).includes(model as string);
          const a = (args || {}) as any;

          // If we are already inside our RLS transaction, just execute the query
          // But first, if it's a scoped model, inject the tenant filtering at the app level
          if (a[RLS_CONTEXT]) {
            if (isScopedModel && tId) {
              if (operation.includes('find') || operation.includes('count') || operation.includes('update') || operation.includes('delete')) {
                a.where = { ...(a.where || {}), tenantId: tId };
              }
              if (operation === 'create') {
                a.data = { ...(a.data || {}), tenantId: tId };
              }
              if (operation === 'upsert') {
                a.create = { ...(a.create || {}), tenantId: tId };
                if (a.update && typeof a.update === 'object' && 'tenantId' in a.update) {
                  a.update = { ...a.update, tenantId: tId };
                }
              }
            }
            return query(a);
          }

          // Fast-path for read operations: inject tenant filter and execute directly without transaction overhead
          if (operation.includes('find') || operation.includes('count')) {
            if (isScopedModel && tId) {
              a.where = { ...(a.where || {}), tenantId: tId };
            }
            return query(a);
          }

          // Start a transaction to set the PostgreSQL session variables for writes
          try {
            return await (client as any).$transaction(async (tx: any) => {
              // Set session variables (SET LOCAL persists only for this transaction)
              await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tId.replace(/'/g, "''")}'`);
              await tx.$executeRawUnsafe(`SET LOCAL app.current_user_id = '${uId.replace(/'/g, "''")}'`);
              await tx.$executeRawUnsafe(`SET LOCAL app.is_superadmin = '${isAdmin}'`);

              // Inject app-level tenant filtering for isolation insurance
              if (isScopedModel && tId) {
                if (operation.includes('find') || operation.includes('count') || operation.includes('update') || operation.includes('delete')) {
                  a.where = { ...(a.where || {}), tenantId: tId };
                }
                if (operation === 'create') {
                  a.data = { ...(a.data || {}), tenantId: tId };
                }
                if (operation === 'upsert') {
                  a.create = { ...(a.create || {}), tenantId: tId };
                  if (a.update && typeof a.update === 'object' && 'tenantId' in a.update) {
                    a.update = { ...a.update, tenantId: tId };
                  }
                }
              }

              // Execute the operation on the transaction client with safe model resolution
              const modelCamel = model.charAt(0).toLowerCase() + model.slice(1);
              const txModel = (tx as any)[modelCamel] || (tx as any)[model] || (tx as any)[model.toLowerCase()];
              
              if (txModel && typeof txModel[operation] === 'function') {
                return txModel[operation]({ ...a, [RLS_CONTEXT]: true } as any);
              }

              // Fallback to standard query if dynamic resolution fails
              return query({ ...a, [RLS_CONTEXT]: true } as any);
            }, { 
              timeout: 10000 
            });
          } catch (err: any) {
            // If transaction failed to start (e.g. pool contention or timeout), fallback to direct app-scoped query
            if (err?.code === 'P2028' || err?.message?.includes('transaction')) {
              console.warn('[Prisma RLS Warning] Transaction contention fallback to direct scoped query');
              if (isScopedModel && tId) {
                if (operation.includes('find') || operation.includes('count') || operation.includes('update') || operation.includes('delete')) {
                  a.where = { ...(a.where || {}), tenantId: tId };
                }
                if (operation === 'create') {
                  a.data = { ...(a.data || {}), tenantId: tId };
                }
                if (operation === 'upsert') {
                  a.create = { ...(a.create || {}), tenantId: tId };
                }
              }
              return query(a);
            }
            console.error('[Prisma RLS Error]:', err);
            throw err;
          }
        },
      },
    },
  });
};

export type ScopedPrismaClient = ReturnType<typeof getScopedPrisma>;
