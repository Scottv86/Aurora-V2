import { globalPrisma, getScopedPrisma } from '../../lib/prisma';
import { AutomationEngine } from '../../services/automationEngine';
import { SmtpClient, autoDetectEmailSettings } from '../../services/emailEngine';
import { DocumentService } from '../../services/documentService';
import { renderTemplateServer } from '../../services/contentRenderService';
import { emitTenantUpdate } from '../../socket';
import { NotesService } from '../../services/notesService';
import { RemindersService } from '../../services/remindersService';
import { resolveTenantAIClient, executeAICompletion, logAIUsageMetric } from '../../services/aiProviderService';
import { assertSafeOutboundUrl, sanitizeUrlForLog, redactSensitivePayload } from '../../lib/workflowSecurity';

export interface ActionExecutionContext {
  tenantId?: string;
  moduleId?: string;
  db?: any;
  getMappedRecord?: (recordObj: any, moduleId: string, db: any) => Promise<any>;
  generateKeysAndAutonumbers?: (targetModuleId: string, dataObject: Record<string, any>, db: any) => Promise<Record<string, any>>;
}

export interface WorkflowAction {
  type: string;
  execute(record: any, config: any, ctx?: ActionExecutionContext): Promise<any>;
}

async function resolveRecordContext(
  record: any,
  ctx?: ActionExecutionContext
): Promise<{ tenantId: string; moduleId?: string; recordId?: string; recordData: Record<string, any>; db: any }> {
  const recordData = record?.data && typeof record.data === 'object'
    ? { ...record.data, id: record.id, status: record.status, steps: record.steps }
    : { ...(record || {}) };

  const resolvedTenantId = ctx?.tenantId || record?.tenantId;
  const resolvedModuleId = ctx?.moduleId || record?.moduleId;

  if (resolvedTenantId) {
    const scopedDb = ctx?.db || getScopedPrisma(resolvedTenantId, 'system', true);
    return { tenantId: resolvedTenantId, moduleId: resolvedModuleId, recordId: record?.id, recordData, db: scopedDb };
  }

  if (record?.id) {
    const dbRec = await globalPrisma.record.findUnique({
      where: { id: record.id },
      select: { tenantId: true, moduleId: true, data: true, status: true }
    });
    if (dbRec?.tenantId) {
      const merged = dbRec.data && typeof dbRec.data === 'object'
        ? { ...(dbRec.data as Record<string, any>), ...recordData, id: record.id, status: dbRec.status }
        : recordData;
      return {
        tenantId: dbRec.tenantId,
        moduleId: resolvedModuleId || dbRec.moduleId,
        recordId: record.id,
        recordData: merged,
        db: getScopedPrisma(dbRec.tenantId, 'system', true)
      };
    }
  }

  throw new Error('Tenant context is required to execute workflow actions safely.');
}

function interpolateTemplate(template: string, data: Record<string, any>): string {
  if (!template || typeof template !== 'string') return '';
  return template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, rawPath) => {
    const cleanPath = rawPath.trim().replace(/^(trigger\.record\.|record\.)/, '');
    const parts = cleanPath.split('.');
    let current: any = data;
    for (const part of parts) {
      if (current === null || current === undefined) break;
      current = current[part];
    }
    return current !== undefined && current !== null
      ? (typeof current === 'object' ? JSON.stringify(current) : String(current))
      : '';
  });
}

async function postInternalChatMessage(tenantId: string, channelName: string, message: string, senderName = 'Aurora Workflow Engine') {
  try {
    const cleanChannel = (channelName || 'general').replace(/^#/, '').trim() || 'general';
    let channel = await globalPrisma.chatChannel.findFirst({
      where: { tenantId, name: { equals: cleanChannel, mode: 'insensitive' } }
    });
    if (!channel) {
      channel = await globalPrisma.chatChannel.create({
        data: {
          tenantId,
          name: cleanChannel,
          description: `Automated operational channel (#${cleanChannel})`,
          type: 'public',
          createdBy: 'system'
        }
      });
    }
    const chatMsg = await globalPrisma.chatMessage.create({
      data: {
        tenantId,
        channelId: channel.id,
        senderId: 'system-workflow',
        senderName,
        senderRole: 'AUTOMATION',
        content: message,
        isSystem: true
      }
    });
    emitTenantUpdate(tenantId, 'chat_message', chatMsg);
    emitTenantUpdate(tenantId, 'notification', {
      id: chatMsg.id,
      title: `Alert in #${channel.name}`,
      message,
      channel: channel.name,
      timestamp: new Date().toISOString()
    });
    return chatMsg;
  } catch (err) {
    console.warn('[WorkflowAction] Chat message persistence fallback:', err);
    return null;
  }
}

async function generateDocumentFromAction(record: any, config: any, actionLabel: string, ctx?: ActionExecutionContext) {
  const { tenantId, moduleId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
  const templateRef = config.templateId || config.template || 'Standard Operational Document';

  let templateName = String(templateRef);
  let rawHtml = config.content || '';
  let resolvedTemplate: any = null;

  if (!rawHtml) {
    try {
      const dbTemplate = await globalPrisma.documentTemplate.findFirst({
        where: {
          tenantId,
          OR: [{ id: String(templateRef) }, { name: { equals: String(templateRef), mode: 'insensitive' } }]
        }
      });
      if (dbTemplate) {
        resolvedTemplate = dbTemplate;
        templateName = dbTemplate.name;
        rawHtml = dbTemplate.content;
      } else {
        const catalogTemplate = await globalPrisma.templateCatalog.findFirst({
          where: {
            builderType: 'DOCUMENT',
            OR: [{ id: String(templateRef) }, { slug: String(templateRef) }, { name: { equals: String(templateRef), mode: 'insensitive' } }]
          }
        });
        if (catalogTemplate && catalogTemplate.payload) {
          templateName = catalogTemplate.name;
          rawHtml = (catalogTemplate.payload as any).content || '';
        }
      }
    } catch (_) {}
  }

  if (resolvedTemplate) {
    let brandKit: any = null;
    if ((resolvedTemplate as any).brandKitId) {
      brandKit = await (globalPrisma as any).brandKit
        ?.findFirst({ where: { id: String((resolvedTemplate as any).brandKitId), tenantId } })
        .catch(() => null);
    }
    const rendered = renderTemplateServer(resolvedTemplate, {
      data: { record_id: recordId, 'record.id': recordId, ...recordData },
      evaluateConditions: true,
      brandKit,
      globalFont: (resolvedTemplate as any).fontFamily || undefined,
    });
    rawHtml = rendered.html || rawHtml;
  } else if (!rawHtml) {
    const entriesHtml = Object.entries(recordData)
      .filter(([k]) => !k.startsWith('_'))
      .map(([k, v]) => `<tr><td style="padding:8px;border:1px solid #e4e4e7;font-weight:600;">${k}</td><td style="padding:8px;border:1px solid #e4e4e7;">${v ?? ''}</td></tr>`)
      .join('');
    rawHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${templateName}</title></head><body style="font-family:sans-serif;padding:32px;"><h1>${templateName}</h1><p>Generated by ${actionLabel} on ${new Date().toISOString()}</p><table style="width:100%;border-collapse:collapse;">${entriesHtml}</table></body></html>`;
  } else {
    rawHtml = interpolateTemplate(rawHtml, recordData);
  }

  try {
    const safeName = `${templateName.replace(/[^a-zA-Z0-9_-]/g, '_')}_${recordId || Date.now()}.html`;
    const uploaded = await DocumentService.uploadDocument({
      tenantId,
      fileBuffer: Buffer.from(rawHtml, 'utf-8'),
      originalFilename: safeName,
      mimeType: 'text/html',
      uploadedBy: 'Workflow Engine',
      classification: 'INTERNAL',
      documentType: 'OPERATIONAL_DOC',
      sourceType: 'RECORD',
      moduleId,
      recordId
    });

    await globalPrisma.generatedDocument.create({
      data: {
        tenantId,
        templateId: String(templateRef),
        templateVersion: 1,
        recordId: recordId || null,
        moduleId: moduleId || null,
        name: safeName,
        url: uploaded.url || `/api/documents/stream/${uploaded.id}`,
        status: 'Published',
        generatedBy: 'Workflow Engine',
        dataSnapshot: recordData as any,
        content: rawHtml
      }
    }).catch(() => {});

    return {
      success: true,
      documentId: uploaded.id,
      docUrl: uploaded.url || `/api/documents/stream/${uploaded.id}`,
      pages: 1
    };
  } catch (err: any) {
    throw new Error(`Document generation failed: ${err?.message || 'Storage upload error'}`);
  }
}

async function runUnifiedAIPrompt(
  tenantId: string,
  promptText: string,
  options?: { systemInstruction?: string; fallbackText?: string; feature?: string }
): Promise<string> {
  const startTime = Date.now();
  try {
    const client = await resolveTenantAIClient(tenantId, 'fast');
    const result = await executeAICompletion(client, {
      contents: [{ role: 'user', parts: [{ text: promptText }] }],
      systemInstruction: options?.systemInstruction
    });
    const text = result.text?.trim() || result.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    const usage = result.usageMetadata || {};
    logAIUsageMetric({
      tenantId,
      provider: client.provider,
      model: client.model,
      feature: options?.feature || 'workflow_action',
      promptTokens: usage.promptTokenCount || 0,
      completionTokens: usage.candidatesTokenCount || 0,
      latencyMs: Date.now() - startTime
    }).catch(() => {});
    if (text) return text;
    if (options?.fallbackText) return options.fallbackText;
    throw new Error('AI returned an empty response.');
  } catch (err: any) {
    console.warn('[WorkflowAction Unified AI] Completion error:', err?.message || err);
    if (options?.fallbackText) return options.fallbackText;
    throw new Error(`AI step failed: ${err?.message || 'Unknown AI gateway error'}`);
  }
}

export function parseRelativeDate(expr: string | undefined | null, baseDate = new Date()): Date {
  if (!expr || typeof expr !== 'string') return new Date(baseDate.getTime() + 24 * 60 * 60 * 1000);
  const trimmed = expr.trim();
  const lower = trimmed.toLowerCase();

  const directDate = new Date(trimmed);
  if (!isNaN(directDate.getTime()) && !/^[+-]?\d+\s*(day|hour|min|week|month)/i.test(trimmed) && !lower.startsWith('tomorrow')) {
    return directDate;
  }

  const result = new Date(baseDate.getTime());

  if (lower === 'tomorrow' || lower.startsWith('tomorrow at')) {
    result.setDate(result.getDate() + 1);
    const atMatch = lower.match(/at\s+(\d{1,2}):?(\d{2})?/);
    if (atMatch) {
      result.setHours(parseInt(atMatch[1], 10), atMatch[2] ? parseInt(atMatch[2], 10) : 0, 0, 0);
    } else {
      result.setHours(9, 0, 0, 0);
    }
    return result;
  }

  const relMatch = lower.match(/^([+-]?\d+)\s*(minute|min|hour|hr|day|week|month)s?(?:\s+at\s+(\d{1,2}):?(\d{2})?)?$/i);
  if (relMatch) {
    const amount = parseInt(relMatch[1], 10);
    const unit = relMatch[2].toLowerCase();
    const targetHour = relMatch[3] !== undefined ? parseInt(relMatch[3], 10) : null;
    const targetMin = relMatch[4] !== undefined ? parseInt(relMatch[4], 10) : 0;

    if (unit.startsWith('min')) {
      result.setMinutes(result.getMinutes() + amount);
    } else if (unit.startsWith('hour') || unit.startsWith('hr')) {
      result.setHours(result.getHours() + amount);
    } else if (unit.startsWith('day')) {
      result.setDate(result.getDate() + amount);
    } else if (unit.startsWith('week')) {
      result.setDate(result.getDate() + amount * 7);
    } else if (unit.startsWith('month')) {
      result.setMonth(result.getMonth() + amount);
    }

    if (targetHour !== null) {
      result.setHours(targetHour, targetMin, 0, 0);
    }
    return result;
  }

  return new Date(baseDate.getTime() + 24 * 60 * 60 * 1000);
}

export const ActionRegistry: Record<string, WorkflowAction> = {
  'CREATE_RECORD': {
    type: 'CREATE_RECORD',
    async execute(record, config, ctx) {
      const { tenantId, moduleId, recordData, db } = await resolveRecordContext(record, ctx);
      let targetModuleId = config.targetModuleId || moduleId;

      if (!config.targetModuleId && config.targetModule) {
        const ref = String(config.targetModule).trim();
        const mod = await db.module.findFirst({
          where: {
            tenantId,
            OR: [
              { id: ref },
              { slug: { equals: ref, mode: 'insensitive' } },
              { name: { equals: ref, mode: 'insensitive' } }
            ]
          },
          select: { id: true }
        });
        if (!mod) throw new Error(`CREATE_RECORD: Target module "${ref}" not found`);
        targetModuleId = mod.id;
      }

      if (!targetModuleId) {
        throw new Error('CREATE_RECORD: Target moduleId could not be resolved');
      }

      let rawPayload: Record<string, any> = {};
      if (config.payloadJson && typeof config.payloadJson === 'string') {
        try {
          rawPayload = JSON.parse(config.payloadJson);
        } catch (err) {
          throw new Error('CREATE_RECORD: Invalid payloadJson');
        }
      } else if (config.fields && typeof config.fields === 'object') {
        rawPayload = config.fields;
      }

      const targetData: Record<string, any> = {};
      for (const [k, v] of Object.entries(rawPayload)) {
        targetData[k] = typeof v === 'string' ? interpolateTemplate(v, recordData) : v;
      }

      const finalData = ctx?.generateKeysAndAutonumbers
        ? await ctx.generateKeysAndAutonumbers(targetModuleId, targetData, db)
        : targetData;

      const createdRecord = await db.record.create({
        data: {
          tenantId,
          moduleId: targetModuleId,
          status: finalData.status ? String(finalData.status) : 'New',
          data: finalData
        }
      });

      emitTenantUpdate(tenantId, 'record_created', createdRecord);
      if (ctx?.getMappedRecord) {
        const mapped = await ctx.getMappedRecord(createdRecord, targetModuleId, db);
        return { ...mapped, success: true, recordId: createdRecord.id, moduleId: targetModuleId };
      }
      return { success: true, recordId: createdRecord.id, moduleId: targetModuleId };
    }
  },
  'UPDATE_RECORD': {
    type: 'UPDATE_RECORD',
    async execute(record, config, ctx) {
      const { tenantId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
      const targetType = config.targetType || 'TRIGGERING';
      const targetRecordId =
        targetType === 'TRIGGERING'
          ? recordId
          : interpolateTemplate(config.recordId || '', recordData);

      if (!targetRecordId) {
        throw new Error('Could not resolve target record ID for UPDATE_RECORD');
      }

      const existing = await db.record.findFirst({
        where: { id: targetRecordId, tenantId }
      });
      if (!existing) {
        throw new Error(`Record with ID ${targetRecordId} not found in this workspace`);
      }

      const interpolatedFields: Record<string, any> = {};
      for (const [k, v] of Object.entries(config.fields || {})) {
        interpolatedFields[k] = typeof v === 'string' ? interpolateTemplate(v, recordData) : v;
      }

      const existingData = (existing.data as Record<string, any>) || {};
      const mergedData = { ...existingData, ...interpolatedFields };
      const finalData = ctx?.generateKeysAndAutonumbers
        ? await ctx.generateKeysAndAutonumbers(existing.moduleId, mergedData, db)
        : mergedData;

      const updated = await db.record.update({
        where: { id: existing.id },
        data: { data: finalData }
      });

      if (ctx?.getMappedRecord) {
        const mapped = await ctx.getMappedRecord(updated, existing.moduleId, db);
        return { ...mapped, success: true };
      }
      return { success: true, recordId: targetRecordId };
    }
  },
  'GET_RECORD': {
    type: 'GET_RECORD',
    async execute(record, config, ctx) {
      const { tenantId, recordData, db } = await resolveRecordContext(record, ctx);
      const targetModuleId = config.targetModuleId;
      const queryField = config.queryField;
      const queryValueRaw = config.queryValue;

      if (!targetModuleId || !queryField) {
        throw new Error('targetModuleId and queryField are required for GET_RECORD');
      }

      const queryValue = interpolateTemplate(queryValueRaw || '', recordData);
      const records = await db.record.findMany({
        where: { moduleId: targetModuleId, tenantId }
      });

      const match = records.find((r: any) => {
        const rData = (r.data as Record<string, any>) || {};
        return String(rData?.[queryField]) === String(queryValue);
      });

      if (!match) return null;
      if (ctx?.getMappedRecord) {
        return ctx.getMappedRecord(match, targetModuleId, db);
      }
      return { id: match.id, status: match.status, ...((match.data as Record<string, any>) || {}) };
    }
  },
  'SET_ASSIGNEE': {
    type: 'SET_ASSIGNEE',
    async execute(record, config, ctx) {
      const { recordId, recordData, db } = await resolveRecordContext(record, ctx);
      const targetType = config.targetType || 'TRIGGERING';
      const targetRecordId =
        targetType === 'TRIGGERING'
          ? recordId
          : interpolateTemplate(config.recordId || '', recordData);

      if (!targetRecordId) throw new Error('Could not resolve target record ID for SET_ASSIGNEE');

      const existing = await db.record.findUnique({ where: { id: targetRecordId } });
      if (!existing) throw new Error(`Record with ID ${targetRecordId} not found`);

      const assignmentType = config.assignmentType || 'USER';
      let chosenAssigneeId = '';

      if (assignmentType === 'USER') {
        chosenAssigneeId = interpolateTemplate(config.assigneeId || '', recordData);
      } else if (assignmentType === 'TEAM' || assignmentType === 'POSITION') {
        const teamId = config.teamId;
        const positionId = config.positionId;

        const members = await db.tenantMember.findMany({
          where: {
            tenantId: existing.tenantId,
            ...(assignmentType === 'TEAM' ? { teamId } : { positionId }),
            status: 'Active'
          }
        });

        if (members.length === 0) {
          console.warn(`[Action: SET_ASSIGNEE] No active members found for ${assignmentType} (${assignmentType === 'TEAM' ? teamId : positionId})`);
        } else {
          const memberIds = members.map((m: any) => m.id);
          const recentRecords = await db.record.findMany({
            where: { tenantId: existing.tenantId },
            orderBy: { updatedAt: 'desc' },
            take: 200
          });

          const memberLastAssignedMap: Record<string, number> = {};
          memberIds.forEach((mId: string) => {
            memberLastAssignedMap[mId] = 0;
          });

          for (const rec of recentRecords) {
            const rData = (rec.data as Record<string, any>) || {};
            const assId = rData.assigneeId;
            if (assId && memberIds.includes(assId) && memberLastAssignedMap[assId] === 0) {
              memberLastAssignedMap[assId] = rec.updatedAt.getTime();
            }
          }

          const recentAssignments = memberIds.map((mId: string) => ({
            memberId: mId,
            lastAssignedAt: memberLastAssignedMap[mId]
          }));
          recentAssignments.sort((a: any, b: any) => a.lastAssignedAt - b.lastAssignedAt);
          chosenAssigneeId = recentAssignments[0].memberId;
        }
      }

      const mergedData = { ...((existing.data as Record<string, any>) || {}) };
      if (chosenAssigneeId) {
        mergedData.assigneeId = chosenAssigneeId;
      }

      const finalData = ctx?.generateKeysAndAutonumbers
        ? await ctx.generateKeysAndAutonumbers(existing.moduleId, mergedData, db)
        : mergedData;

      const updated = await db.record.update({
        where: { id: targetRecordId },
        data: { data: finalData }
      });

      if (ctx?.getMappedRecord) {
        return ctx.getMappedRecord(updated, existing.moduleId, db);
      }
      return { success: true, assigneeId: chosenAssigneeId, recordId: targetRecordId };
    }
  },
  'ADD_PARTICIPANT': {
    type: 'ADD_PARTICIPANT',
    async execute(record, config, ctx) {
      const { tenantId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
      const targetType = config.targetType || 'TRIGGERING';
      const targetRecordId =
        targetType === 'TRIGGERING'
          ? recordId
          : interpolateTemplate(config.recordId || '', recordData);
      if (!targetRecordId) throw new Error('Could not resolve target record ID for ADD_PARTICIPANT');

      const existing = await db.record.findFirst({ where: { id: targetRecordId, tenantId } });
      if (!existing) throw new Error(`Record with ID ${targetRecordId} not found in this workspace`);

      const participantId = interpolateTemplate(config.participantId || config.assigneeId || '', recordData);
      if (!participantId) {
        return ctx?.getMappedRecord ? ctx.getMappedRecord(existing, existing.moduleId, db) : { success: true };
      }

      const mergedData = { ...((existing.data as Record<string, any>) || {}) };
      const currentP = Array.isArray(mergedData.participantIds) ? mergedData.participantIds : [];
      if (!currentP.includes(participantId)) {
        mergedData.participantIds = [...currentP, participantId];
        const updated = await db.record.update({ where: { id: existing.id }, data: { data: mergedData } });
        return ctx?.getMappedRecord
          ? ctx.getMappedRecord(updated, existing.moduleId, db)
          : { success: true, participantIds: mergedData.participantIds };
      }
      return ctx?.getMappedRecord
        ? ctx.getMappedRecord(existing, existing.moduleId, db)
        : { success: true, participantIds: currentP };
    }
  },
  'REMOVE_PARTICIPANT': {
    type: 'REMOVE_PARTICIPANT',
    async execute(record, config, ctx) {
      const { tenantId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
      const targetType = config.targetType || 'TRIGGERING';
      const targetRecordId =
        targetType === 'TRIGGERING'
          ? recordId
          : interpolateTemplate(config.recordId || '', recordData);
      if (!targetRecordId) throw new Error('Could not resolve target record ID for REMOVE_PARTICIPANT');

      const existing = await db.record.findFirst({ where: { id: targetRecordId, tenantId } });
      if (!existing) throw new Error(`Record with ID ${targetRecordId} not found in this workspace`);

      const participantId = interpolateTemplate(config.participantId || config.assigneeId || '', recordData);
      if (!participantId) {
        return ctx?.getMappedRecord ? ctx.getMappedRecord(existing, existing.moduleId, db) : { success: true };
      }

      const mergedData = { ...((existing.data as Record<string, any>) || {}) };
      const currentP = Array.isArray(mergedData.participantIds) ? mergedData.participantIds : [];
      mergedData.participantIds = currentP.filter((id: string) => id !== participantId);
      const updated = await db.record.update({ where: { id: existing.id }, data: { data: mergedData } });
      return ctx?.getMappedRecord
        ? ctx.getMappedRecord(updated, existing.moduleId, db)
        : { success: true, participantIds: mergedData.participantIds };
    }
  },
  'SEND_INTERNAL_PING': {
    type: 'SEND_INTERNAL_PING',
    async execute(record, config, ctx) {
      const { tenantId, recordData } = await resolveRecordContext(record, ctx);
      const interpolatedMsg = interpolateTemplate(config.message || 'Record notification triggered', recordData);
      const channel = interpolateTemplate(config.channel || 'general', recordData);
      const chatMsg = await postInternalChatMessage(tenantId, channel, interpolatedMsg, 'Aurora Notification');
      return { success: true, channel, message: interpolatedMsg, messageId: chatMsg?.id };
    }
  },
  'SLACK': {
    type: 'SLACK',
    async execute(record, config, ctx) {
      const { tenantId, moduleId, recordData, db } = await resolveRecordContext(record, ctx);
      const channel = config.channel || 'general';
      const message = interpolateTemplate(config.message || 'Workflow alert', recordData);

      let webhookUrl = config.webhookUrl || process.env.SLACK_WEBHOOK_URL;
      let externalDelivered = false;
      if (webhookUrl) {
        assertSafeOutboundUrl(webhookUrl);
        const resp = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel, text: message })
        });
        externalDelivered = resp.ok;
        await db.connectorLog.create({
          data: {
            tenantId,
            connectorId: 'slack_webhook',
            connectorName: 'Slack Webhook',
            moduleId: moduleId || null,
            payload: { channel, message },
            response: { status: resp.status },
            status: resp.ok ? 'SUCCESS' : 'ERROR',
            errorMessage: resp.ok ? null : `Slack returned HTTP ${resp.status}`
          }
        }).catch(() => {});
        if (!resp.ok) {
          throw new Error(`Slack webhook delivery failed with HTTP ${resp.status}`);
        }
      }

      await postInternalChatMessage(tenantId, channel, `[Slack #${channel}] ${message}`, 'Slack Bridge');
      return { success: true, channel, externalDelivered };
    }
  },
  'GENERATE_DOC': {
    type: 'GENERATE_DOC',
    async execute(record, config, ctx) {
      return generateDocumentFromAction(record, config, 'GENERATE_DOC', ctx);
    }
  },
  'PDF': {
    type: 'PDF',
    async execute(record, config, ctx) {
      return generateDocumentFromAction(record, config, 'PDF', ctx);
    }
  },
  'AI_AGENT': {
    type: 'AI_AGENT',
    async execute(record, config, ctx) {
      const { tenantId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
      let agentName = 'Aurora Operations Agent';
      let systemInstruction = 'You are an enterprise operations AI agent inside Aurora. Provide clear, concise, actionable analysis.';
      let requireHumanApproval = false;

      if (config.agentId && db.agentBlueprint) {
        const blueprint = await db.agentBlueprint.findFirst({
          where: { id: String(config.agentId), tenantId }
        }).catch(() => null);
        if (blueprint) {
          agentName = blueprint.name || agentName;
          if (blueprint.systemInstructions) systemInstruction = blueprint.systemInstructions;
          const guardrails = (blueprint.guardrails as any) || {};
          requireHumanApproval = Boolean(guardrails.requireHumanApproval);
        }
      }

      const task = interpolateTemplate(
        config.task || config.promptTemplate || 'Evaluate operational risk and recommended next steps',
        recordData
      );
      const safeRecord = redactSensitivePayload(recordData);
      const prompt = `Agent: ${agentName}\nTask: ${task}\nRecord JSON:\n${JSON.stringify(safeRecord, null, 2)}\nProvide a concise operational assessment.`;
      const analysis = await runUnifiedAIPrompt(tenantId, prompt, {
        systemInstruction,
        feature: 'workflow_ai_agent'
      });

      if (recordId && config.targetField && !requireHumanApproval) {
        const existing = await db.record.findFirst({ where: { id: recordId, tenantId } });
        if (existing) {
          await db.record.updateMany({
            where: { id: recordId, tenantId },
            data: { data: { ...((existing.data as any) || {}), [config.targetField]: analysis } }
          });
        }
      }
      return { success: true, agentName, requireHumanApproval, analysis };
    }
  },
  'AI_SUMMARIZE': {
    type: 'AI_SUMMARIZE',
    async execute(record, config, ctx) {
      const { tenantId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
      const safeRecord = redactSensitivePayload(recordData);
      const sourceText = config.sourceField
        ? String(safeRecord[config.sourceField] ?? JSON.stringify(safeRecord))
        : JSON.stringify(safeRecord);
      const prompt = `Summarize the following operational record content in 2-3 concise sentences:\n\n${sourceText}`;
      const summary = await runUnifiedAIPrompt(tenantId, prompt, {
        feature: 'workflow_ai_summarize'
      });

      if (recordId && config.targetField) {
        const existing = await db.record.findFirst({ where: { id: recordId, tenantId } });
        if (existing) {
          await db.record.updateMany({
            where: { id: recordId, tenantId },
            data: { data: { ...((existing.data as any) || {}), [config.targetField]: summary } }
          });
        }
      }
      return { success: true, summary };
    }
  },
  'SEND_EMAIL': {
    type: 'SEND_EMAIL',
    async execute(record, config, ctx) {
      const { tenantId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
      const to = interpolateTemplate(config.to || recordData.email || '', recordData);
      let subject = interpolateTemplate(config.subject || 'Aurora Operational Notification', recordData);
      let body = interpolateTemplate(config.body || '', recordData);

      // Resolve Content Studio Email Template when templateId is configured
      if (config.templateId) {
        try {
          const emailTmpl = await globalPrisma.documentTemplate.findFirst({
            where: { tenantId, id: String(config.templateId) }
          });
          if (emailTmpl) {
            let brandKit: any = null;
            if ((emailTmpl as any).brandKitId) {
              brandKit = await (globalPrisma as any).brandKit
                ?.findFirst({ where: { id: String((emailTmpl as any).brandKitId), tenantId } })
                .catch(() => null);
            }
            const rendered = renderTemplateServer(emailTmpl as any, {
              data: { record_id: recordId, 'record.id': recordId, ...recordData },
              evaluateConditions: true,
              brandKit,
              globalFont: (emailTmpl as any).fontFamily || undefined,
            });
            if (!config.subject && rendered.subject) subject = rendered.subject;
            if (rendered.html) body = rendered.html;
          }
        } catch (_) {}
      }

      let smtpSent = false;
      try {
        let account = await db.inboxAccount.findFirst({
          where: { tenantId }
        });
        if (!account && to) {
          account = await db.inboxAccount.create({
            data: {
              tenantId,
              name: 'Aurora System Outbox',
              email: process.env.SMTP_USER || 'notifications@aurora.internal',
              provider: 'IMAP',
              status: 'CONNECTED'
            }
          });
        }

        if (account) {
          const accConfig = (account.config as any) || {};
          if (accConfig.password || process.env.SMTP_PASS) {
            const client = new SmtpClient({
              email: account.email,
              password: accConfig.password || process.env.SMTP_PASS,
              ...autoDetectEmailSettings(account.email),
              ...(accConfig.smtpHost ? { smtpHost: accConfig.smtpHost, smtpPort: accConfig.smtpPort, smtpSecure: accConfig.smtpSecure } : {})
            });
            const sendRes = await client.sendEmail({
              from: account.email,
              fromName: account.name,
              to: to ? to.split(',').map(s => s.trim()) : ['recipient@aurora.internal'],
              subject,
              bodyHtml: body,
              bodyText: body.replace(/<[^>]+>/g, '')
            });
            smtpSent = sendRes.success;
          }

          const thread = await db.inboxThread.create({
            data: {
              tenantId,
              accountId: account.id,
              subject,
              snippet: body.replace(/<[^>]+>/g, '').slice(0, 140),
              folder: 'sent',
              isRead: true,
              status: 'OPEN',
              linkedRecords: recordId ? ([{ recordId }] as any) : ([] as any)
            }
          });

          await db.inboxMessage.create({
            data: {
              threadId: thread.id,
              senderName: account.name,
              senderEmail: account.email,
              toRecipients: [{ name: to || 'Recipient', address: to || 'recipient@aurora.internal' }] as any,
              subject,
              bodyText: body.replace(/<[^>]+>/g, ''),
              bodyHtml: body,
              snippet: body.replace(/<[^>]+>/g, '').slice(0, 140)
            }
          });
        }
      } catch (err) {
        console.warn('[Action: SEND_EMAIL] Persistence/SMTP warning:', err);
      }

      return { success: true, sent: true, simulated: !smtpSent, to, subject, smtpSent };
    }
  },
  'WEBHOOK': {
    type: 'WEBHOOK',
    async execute(record, config, ctx) {
      const { tenantId, moduleId, recordData, db } = await resolveRecordContext(record, ctx);
      const url = interpolateTemplate(config.url || '', recordData);
      if (!url) throw new Error('WEBHOOK action requires a destination URL.');
      assertSafeOutboundUrl(url);
      const safeUrl = sanitizeUrlForLog(url);
      const method = (config.method || 'POST').toUpperCase();
      let status = 200;
      let responseData: any = { delivered: true };

      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          ...(config.headers || {})
        };
        const bodyPayload = config.body
          ? (typeof config.body === 'string' ? interpolateTemplate(config.body, recordData) : JSON.stringify(config.body))
          : JSON.stringify(recordData);

        const res = await fetch(url, {
          method,
          headers,
          body: ['GET', 'HEAD'].includes(method) ? undefined : bodyPayload
        });
        status = res.status;
        const text = await res.text();
        try {
          responseData = JSON.parse(text);
        } catch {
          responseData = { raw: text.slice(0, 1000) };
        }

        await db.connectorLog.create({
          data: {
            tenantId,
            connectorId: 'workflow_webhook',
            connectorName: `Webhook (${method} ${safeUrl})`,
            moduleId: moduleId || null,
            payload: redactSensitivePayload(recordData) as any,
            response: responseData,
            status: res.ok ? 'SUCCESS' : 'ERROR',
            errorMessage: res.ok ? null : `HTTP ${status}`
          }
        }).catch(() => {});
        if (!res.ok) {
          throw new Error(`Webhook returned HTTP ${status}`);
        }
      } catch (err: any) {
        await db.connectorLog.create({
          data: {
            tenantId,
            connectorId: 'workflow_webhook',
            connectorName: `Webhook (${method} ${safeUrl})`,
            moduleId: moduleId || null,
            payload: redactSensitivePayload(recordData) as any,
            status: 'ERROR',
            errorMessage: err.message
          }
        }).catch(() => {});
        throw err;
      }

      return { success: true, status, response: responseData };
    }
  },
  'RUN_AUTOMATION': {
    type: 'RUN_AUTOMATION',
    async execute(record, config, ctx) {
      const { tenantId, recordData, db } = await resolveRecordContext(record, ctx);
      if (!config.automationId) {
        throw new Error('RUN_AUTOMATION requires an automationId.');
      }
      const automation = await db.automation.findFirst({
        where: { id: config.automationId, tenantId }
      });
      if (!automation) {
        throw new Error(`Automation ${config.automationId} not found in this workspace.`);
      }

      const inputs = config.inputs || {};
      const interpolatedInputs: Record<string, any> = {};
      for (const [key, val] of Object.entries(inputs)) {
        if (typeof val === 'string') {
          interpolatedInputs[key] = interpolateTemplate(val, recordData);
        } else {
          interpolatedInputs[key] = val;
        }
      }

      await AutomationEngine.runPipeline(automation, record, interpolatedInputs, 'WORKFLOW_NODE', db);
      return { success: true, automationId: automation.id };
    }
  },
  'RUN_TEST_SUITE': {
    type: 'RUN_TEST_SUITE',
    async execute(record, config, ctx) {
      const { tenantId, db } = await resolveRecordContext(record, ctx);
      const suiteId = config?.suiteId;
      if (!suiteId) {
        throw new Error('RUN_TEST_SUITE requires a suiteId.');
      }

      const suite = await db.testSuite.findFirst({
        where: { id: String(suiteId), tenantId },
        include: {
          testCases: {
            where: { status: 'ACTIVE' },
            orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
          },
        },
      });
      if (!suite) {
        throw new Error(`Test Suite ${suiteId} not found in this workspace.`);
      }

      const targetEnv = String(config?.environment || suite.environment || 'DEV');
      if (targetEnv === 'PROD' && !suite.prodSafe) {
        throw new Error('Blocked by Production Safety Guard: mark suite as Safe for Production before running against PROD.');
      }

      const { TestingService, testRunnerAdapter } = await import('../../services/testingService');
      if (suite.targetType === 'EXTERNAL_URL') {
        await TestingService.validateTargetUrl(suite.targetType, suite.baseUrl);
      }

      const run = await db.testRun.create({
        data: {
          tenantId,
          suiteId: suite.id,
          environment: targetEnv,
          triggerSource: 'API',
          runnerMode: testRunnerAdapter.mode,
          status: 'QUEUED',
          totalCases: suite.testCases.length,
          triggeredByName: 'Automation Runner',
        },
      });

      await testRunnerAdapter.executeRun({
        tenantId,
        runId: run.id,
        suite,
        testCases: suite.testCases,
        db,
      });

      const finished = await db.testRun.findFirst({ where: { id: run.id, tenantId } });
      return {
        success: finished?.status === 'PASSED',
        runId: run.id,
        status: finished?.status || 'FAILED',
        passedCases: finished?.passedCases ?? 0,
        failedCases: finished?.failedCases ?? 0,
        totalCases: finished?.totalCases ?? 0,
      };
    }
  },
  'GEMINI_PROMPT': {
    type: 'GEMINI_PROMPT',
    async execute(record, config, ctx) {
      const { tenantId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
      const prompt = interpolateTemplate(config.prompt || 'Analyze this record', recordData);
      const safeRecord = redactSensitivePayload(recordData);
      const fullPrompt = `${prompt}\n\nContext Record:\n${JSON.stringify(safeRecord, null, 2)}`;
      const responseText = await runUnifiedAIPrompt(tenantId, fullPrompt, {
        feature: 'workflow_ai_prompt'
      });

      if (recordId && config.targetField) {
        const existing = await db.record.findFirst({ where: { id: recordId, tenantId } });
        if (existing) {
          await db.record.updateMany({
            where: { id: recordId, tenantId },
            data: { data: { ...((existing.data as any) || {}), [config.targetField]: responseText } }
          });
        }
      }

      return { success: true, response: responseText };
    }
  },
  'GENERATE_PDF': {
    type: 'GENERATE_PDF',
    async execute(record, config, ctx) {
      return generateDocumentFromAction(record, config, 'GENERATE_PDF', ctx);
    }
  },
  'GOOGLE_SHEETS_SYNC': {
    type: 'GOOGLE_SHEETS_SYNC',
    async execute(record, config, ctx) {
      const { tenantId, moduleId, recordData, db } = await resolveRecordContext(record, ctx);
      const sheetId = config.sheetId || config.spreadsheetId || 'default-sheet';
      const webhookUrl = config.webhookUrl || process.env.GOOGLE_SHEETS_WEBHOOK_URL;
      if (!webhookUrl) {
        throw new Error('GOOGLE_SHEETS_SYNC requires a configured webhookUrl or Google Sheets Connector.');
      }
      assertSafeOutboundUrl(webhookUrl);

      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sheetId, row: redactSensitivePayload(recordData) })
      });

      await db.connectorLog.create({
        data: {
          tenantId,
          connectorId: 'google_sheets_sync',
          connectorName: `Google Sheets (${sheetId})`,
          moduleId: moduleId || null,
          payload: redactSensitivePayload(recordData) as any,
          response: { sheetId, status: resp.status, syncedAt: new Date().toISOString() },
          status: resp.ok ? 'SUCCESS' : 'ERROR',
          errorMessage: resp.ok ? null : `HTTP ${resp.status}`
        }
      }).catch(() => {});

      if (!resp.ok) {
        throw new Error(`Google Sheets sync failed with HTTP ${resp.status}`);
      }

      return { success: true, rowCount: 1, sheetId };
    }
  },
  'STRIPE_PAYMENT_LINK': {
    type: 'STRIPE_PAYMENT_LINK',
    async execute(record, config, ctx) {
      const { tenantId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
      const amount = Number(config.amount || recordData.amount || 1000);
      const currency = (config.currency || recordData.currency || 'AUD').toUpperCase();

      const tx = await db.paymentTransaction.create({
        data: {
          tenantId,
          transactionRef: `PAY-${Date.now().toString(36).toUpperCase()}`,
          channel: 'PORTAL',
          type: 'SALE',
          status: 'PENDING',
          grossAmount: amount / 100,
          netAmount: amount / 100,
          currency,
          paymentMethod: 'STRIPE_LINK',
          metadata: { recordId, generatedBy: 'WORKFLOW_ACTION' } as any
        }
      });
      const paymentLink = `${process.env.APP_URL || 'http://localhost:3000'}/public/pay/${tx.id}`;

      return { success: true, paymentLink, transactionId: tx.id, amount };
    }
  },
  'ROUTE_TO_MODULE': {
    type: 'ROUTE_TO_MODULE',
    async execute(record, config, ctx) {
      const { tenantId, db } = await resolveRecordContext(record, ctx);
      const targetModuleId = config.targetModuleId;
      if (!targetModuleId) throw new Error('ROUTE_TO_MODULE: targetModuleId config parameter is required');

      const targetModule = await db.module.findFirst({
        where: { id: targetModuleId, tenantId }
      });
      if (!targetModule) throw new Error(`ROUTE_TO_MODULE: Target module ${targetModuleId} not found in this workspace`);

      const fieldMapping = config.fieldMapping || {};
      const targetData: Record<string, any> = {};

      for (const [targetKey, sourceExpr] of Object.entries(fieldMapping)) {
        if (typeof sourceExpr === 'string' && sourceExpr.startsWith('{{') && sourceExpr.endsWith('}}')) {
          const path = sourceExpr.replace(/[{}]/g, '').trim();
          const parts = path.split('.');
          let current: any = record;
          for (const part of parts) {
            if (part === 'trigger' || part === 'record') continue;
            if (current === null || current === undefined) break;
            current = current[part];
          }
          targetData[targetKey] = current !== undefined ? current : '';
        } else {
          targetData[targetKey] = sourceExpr;
        }
      }
      // 1. Get workflow configuration
      let workflowState = null;
      const targetConfig = (targetModule.config || {}) as any;
      const workflow = targetConfig.workflow || (targetConfig.workflows && targetConfig.workflows[0]);
      
      const getStatusFromState = (state: any, wf: any, fallback: string): string => {
        if (!state || !wf) return fallback;
        const currentNode = wf.nodes.find((n: any) => n.id === state.currentNodeId);
        return currentNode ? currentNode.name : fallback;
      };

      if (workflow && workflow.nodes && workflow.nodes.length > 0) {
        const startNode = workflow.nodes.find((n: any) => n.type === 'START') || workflow.nodes[0];
        workflowState = {
          currentNodeId: startNode.id,
          activeNodeIds: [startNode.id],
          history: [{
            nodeId: startNode.id,
            timestamp: new Date().toISOString(),
            action: 'Initialized',
            triggeredBy: 'System Triage'
          }]
        };
      }

      // Resolve autonumber record keys if configured
      let recordKey = undefined;
      if (targetConfig.recordKeyPrefix) {
        const prefix = targetConfig.recordKeyPrefix;
        const suffix = targetConfig.recordKeySuffix || '';
        const nextNum = targetConfig.nextKeyNumber !== undefined ? Number(targetConfig.nextKeyNumber) : 1;
        recordKey = `${prefix}-${nextNum}${suffix}`;
        
        await globalPrisma.module.update({
          where: { id: targetModuleId },
          data: {
            config: {
              ...targetConfig,
              nextKeyNumber: nextNum + 1
            }
          }
        });
      }

      if (recordKey) {
        targetData._record_key = recordKey;
      }

      let createdRecord = await globalPrisma.record.create({
        data: {
          tenantId: targetModule.tenantId,
          moduleId: targetModuleId,
          status: workflowState ? getStatusFromState(workflowState, workflow, 'New') : 'New',
          data: targetData,
          workflowState: workflowState as any
        }
      });

      // 2. Evaluate workflow transitions
      if (workflow && workflowState) {
        try {
          const { WorkflowEngine } = await import('../../services/workflowEngine');
          const evaluatedState = await WorkflowEngine.evaluate(
            { id: createdRecord.id, ...targetData },
            workflow,
            workflowState,
            targetConfig.layout
          );

          if (
            evaluatedState.currentNodeId !== workflowState.currentNodeId ||
            JSON.stringify(evaluatedState.activeNodeIds) !== JSON.stringify(workflowState.activeNodeIds)
          ) {
            const finalStatus = getStatusFromState(evaluatedState, workflow, createdRecord.status);

            createdRecord = await globalPrisma.record.update({
              where: { id: createdRecord.id },
              data: {
                status: finalStatus,
                workflowState: evaluatedState as any
              }
            });
          }
        } catch (err) {
          console.error('[Action: ROUTE_TO_MODULE] Workflow transition evaluation failed:', err);
        }
      }

      console.log(`[Action: ROUTE_TO_MODULE] Route success: Created record ${createdRecord.id} in module ${targetModuleId}`);

      if (config.archiveSource && record.id) {
        await globalPrisma.record.update({
          where: { id: record.id },
          data: { status: 'Archived' }
        }).catch(err => {
          console.error('[Action: ROUTE_TO_MODULE] Failed to archive source record:', err);
        });
      }

      return { success: true, createdRecordId: createdRecord.id };
    }
  },
  'CREATE_REMINDER': {
    type: 'CREATE_REMINDER',
    async execute(record, config, ctx) {
      const { tenantId, moduleId, recordId, recordData } = await resolveRecordContext(record, ctx);
      const title = interpolateTemplate(config.title || 'Follow up on record', recordData);
      const description = config.description ? interpolateTemplate(config.description, recordData) : undefined;
      
      const dueExpr = config.dueOffset || config.dueAt || config.dueDate || '+1 day at 09:00';
      const interpolatedDueExpr = interpolateTemplate(dueExpr, recordData);
      const dueAt = parseRelativeDate(interpolatedDueExpr);

      let assignedToId = config.assignedTo ? interpolateTemplate(config.assignedTo, recordData) : '';
      let assignedToName = 'Assigned User';
      let assignedToEmail: string | undefined;

      if (!assignedToId || assignedToId.startsWith('{{')) {
        assignedToId = record.createdByMemberId || recordData.ownerId || recordData.assignedToId || '';
      }

      if (assignedToId) {
        try {
          const member = await globalPrisma.tenantMember.findFirst({
            where: { tenantId, OR: [{ id: assignedToId }, { userId: assignedToId }] }
          });
          if (member) {
            assignedToId = member.id;
            assignedToName = member.firstName ? `${member.firstName} ${member.familyName || ''}`.trim() : member.workEmail || 'User';
            assignedToEmail = member.workEmail || undefined;
          }
        } catch (_) {}
      }

      if (!assignedToId) {
        const firstMember = await globalPrisma.tenantMember.findFirst({ where: { tenantId } });
        if (firstMember) {
          assignedToId = firstMember.id;
          assignedToName = firstMember.firstName ? `${firstMember.firstName} ${firstMember.familyName || ''}`.trim() : 'User';
        } else {
          assignedToId = 'system';
        }
      }

      const reminder = await RemindersService.createReminder(tenantId, {
        title,
        description,
        dueAt,
        priority: config.priority || 'MEDIUM',
        assignedToId,
        assignedToName,
        assignedToEmail,
        createdById: 'SYSTEM_WORKFLOW',
        createdByName: 'Aurora Workflow Engine',
        notifyChannels: config.notifyChannels || ['IN_APP'],
        moduleId: moduleId || null,
        recordId: recordId || null,
        entityType: recordId ? 'RECORD' : (config.entityType || null),
        entityId: recordId || config.entityId || null,
        originWorkflowId: config.workflowId || null,
        originAutomationId: config.automationId || null
      });

      return { success: true, reminderId: reminder.id, dueAt: reminder.dueAt };
    }
  },
  'COMPLETE_REMINDER': {
    type: 'COMPLETE_REMINDER',
    async execute(record, config) {
      const { tenantId, recordId } = await resolveRecordContext(record);
      if (!recordId) return { success: true, count: 0 };

      const where: any = {
        tenantId,
        recordId,
        status: { in: ['PENDING', 'SNOOZED'] }
      };

      if (config.match === 'BY_TITLE' && config.titleContains) {
        where.title = { contains: config.titleContains, mode: 'insensitive' };
      }

      const matching = await (globalPrisma as any).universalReminder.findMany({ where });
      for (const rem of matching) {
        await RemindersService.toggleComplete(tenantId, rem.id);
      }

      return { success: true, completedCount: matching.length };
    }
  },
  'CREATE_NOTE': {
    type: 'CREATE_NOTE',
    async execute(record, config, ctx) {
      const { tenantId, moduleId, recordId, recordData } = await resolveRecordContext(record, ctx);
      const title = config.title ? interpolateTemplate(config.title, recordData) : undefined;
      const body = interpolateTemplate(config.body || config.content || 'Automated operational note', recordData);
      const color = config.color || 'zinc';
      const isPinned = Boolean(config.isPinned);

      const note = await NotesService.createNote(tenantId, {
        authorId: 'system-workflow',
        authorName: 'Workflow Engine',
        title,
        body,
        color,
        isPinned,
        moduleId: moduleId || null,
        recordId: recordId || null,
        entityType: recordId ? 'RECORD' : null,
        entityId: recordId || null,
        tags: config.tags || ['#workflow']
      });

      return { success: true, noteId: note.id };
    }
  },
  'PIN_RECORD_NOTE': {
    type: 'PIN_RECORD_NOTE',
    async execute(record, config, ctx) {
      const { tenantId, moduleId, recordId, recordData } = await resolveRecordContext(record, ctx);
      const title = config.title ? interpolateTemplate(config.title, recordData) : 'Important Notice';
      const body = interpolateTemplate(config.body || config.content || 'High priority alert pinned by system automation', recordData);
      const color = config.color || 'amber';

      const note = await NotesService.createNote(tenantId, {
        authorId: 'system-workflow',
        authorName: 'System Automation',
        title,
        body,
        color,
        isPinned: true,
        moduleId: moduleId || null,
        recordId: recordId || null,
        entityType: recordId ? 'RECORD' : null,
        entityId: recordId || null,
        tags: ['#pinned', '#alert']
      });

      return { success: true, noteId: note.id };
    }
  },
  'ALLOCATE_SERVICE_DESK_SESSION': {
    type: 'ALLOCATE_SERVICE_DESK_SESSION',
    async execute(record, config, ctx) {
      const { recordData, db } = await resolveRecordContext(record, ctx);
      const sessionId = interpolateTemplate(config.sessionId || recordData.id || '', recordData);
      const ownerType = config.ownerType || 'AI_AGENT';
      const ownerId = interpolateTemplate(config.ownerId || '', recordData);
      const ownerName = interpolateTemplate(config.ownerName || 'Assigned Specialist', recordData);

      if (sessionId && db.serviceDeskSession) {
        const updatedSession = await db.serviceDeskSession.update({
          where: { id: sessionId },
          data: {
            assignedOwnerType: ownerType,
            assignedOwnerId: ownerId || null,
            assignedOwnerName: ownerName,
            status: ownerType === 'AI_AGENT' ? 'ACTIVE_AI' : 'ACTIVE_HUMAN'
          }
        });
        return { success: true, sessionId: updatedSession.id, assignedOwnerType: ownerType, assignedOwnerId: ownerId };
      }
      return { success: true, sessionId, assignedOwnerType: ownerType, assignedOwnerId: ownerId, simulated: true };
    }
  },
  'SEND_SERVICE_DESK_MESSAGE': {
    type: 'SEND_SERVICE_DESK_MESSAGE',
    async execute(record, config, ctx) {
      const { tenantId, recordData, db } = await resolveRecordContext(record, ctx);
      const sessionId = interpolateTemplate(config.sessionId || recordData.id || '', recordData);
      const content = interpolateTemplate(config.message || '', recordData);
      const senderType = config.senderType || 'SYSTEM';
      const senderName = interpolateTemplate(config.senderName || 'Aurora Automation', recordData);

      if (sessionId && content && db.serviceDeskMessage) {
        const createdMsg = await db.serviceDeskMessage.create({
          data: {
            sessionId,
            tenantId,
            senderType,
            senderName,
            content,
            messageType: 'TEXT'
          }
        });
        return { success: true, messageId: createdMsg.id, sessionId, content };
      }
      return { success: true, sessionId, content, simulated: true };
    }
  },
  'CALL_CONNECTOR': {
    type: 'CALL_CONNECTOR',
    async execute(record, config, ctx) {
      const { tenantId, moduleId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
      const connectorId = config?.connectorId;
      if (!connectorId) {
        throw new Error('CALL_CONNECTOR workflow action requires connectorId.');
      }

      const rawPayload = config?.payload && typeof config.payload === 'object' ? config.payload : {};
      const resolvedPayload: Record<string, any> = {};
      for (const [k, v] of Object.entries(rawPayload)) {
        resolvedPayload[k] = typeof v === 'string' ? interpolateTemplate(v, recordData) : v;
      }

      const { executeConnectorRequest } = await import('../../services/connectorExecutionService');
      const connRes = await executeConnectorRequest({
        db,
        tenantId,
        connectorId: String(connectorId),
        actionId: config?.actionId,
        moduleId: config?.moduleId || moduleId,
        payload: resolvedPayload,
        source: 'workflow',
      });

      // Optionally write mapped response fields back to the record
      const outMappings = config?.outputMappings;
      if (recordId && outMappings && typeof outMappings === 'object' && connRes.data && typeof connRes.data === 'object') {
        const existingRec = await db.record.findFirst({ where: { id: recordId, tenantId } });
        if (existingRec) {
          const mergedData = { ...((existingRec.data as any) || {}) };
          let changed = false;
          for (const [srcKey, targetField] of Object.entries(outMappings)) {
            if (targetField && connRes.data[srcKey] !== undefined) {
              mergedData[String(targetField)] = connRes.data[srcKey];
              changed = true;
            }
          }
          if (changed) {
            await db.record.update({ where: { id: existingRec.id }, data: { data: mergedData } });
          }
        }
      }

      return {
        success: true,
        connectorId: connRes.connectorId,
        connectorName: connRes.connectorName,
        httpStatus: connRes.httpStatus,
        durationMs: connRes.durationMs,
        data: connRes.data,
      };
    }
  },
  'ROUTE_TO_QUEUE': {
    type: 'ROUTE_TO_QUEUE',
    async execute(record, config, ctx) {
      const { tenantId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
      if (!recordId) throw new Error('ROUTE_TO_QUEUE requires a triggering recordId.');
      const queueId = interpolateTemplate(config.queueId || '', recordData);
      const queueName = interpolateTemplate(config.queueName || config.queue || '', recordData);
      const priority = config.priority || undefined;

      const existing = await db.record.findFirst({ where: { id: recordId, tenantId } });
      if (!existing) throw new Error(`Record ${recordId} not found in this workspace.`);

      // Resolve target WorkQueue to apply configured Push Routing (ROUND_ROBIN / LEAST_LOADED)
      let targetQueue: any = null;
      const lookupKey = queueId || queueName;
      if (lookupKey) {
        try {
          targetQueue = await db.workQueue?.findFirst({
            where: {
              tenantId,
              OR: [{ id: lookupKey }, { slug: lookupKey }, { name: lookupKey }],
            },
          });
        } catch {
          // Graceful fallback to legacy workspaceSettings.queues if work_queues table not yet migrated
          try {
            const tenantRow = await db.tenant.findUnique({
              where: { id: tenantId },
              select: { workspaceSettings: true },
            });
            const legacyQueues: any[] = Array.isArray((tenantRow?.workspaceSettings as any)?.queues)
              ? (tenantRow!.workspaceSettings as any).queues
              : [];
            targetQueue =
              legacyQueues.find((q) => q.id === lookupKey || q.slug === lookupKey || q.name === lookupKey) ||
              null;
          } catch {
            targetQueue = null;
          }
        }
      }

      let resolvedAssigneeId: string | null = existing.assigneeId || null;
      const strategy = String(targetQueue?.routingStrategy || 'MANUAL').toUpperCase();
      if (
        targetQueue &&
        (strategy === 'ROUND_ROBIN' || strategy === 'LEAST_LOADED') &&
        (!resolvedAssigneeId || config.overrideAssignee)
      ) {
        try {
          const teamIds: string[] = Array.isArray(targetQueue.assignedTeamIds)
            ? targetQueue.assignedTeamIds
            : [];
          let eligibleMembers: Array<{ id: string }> = [];
          if (teamIds.length > 0 && db.teamMember) {
            const tms = await db.teamMember.findMany({
              where: { teamId: { in: teamIds } },
              select: { memberId: true },
            });
            const mIds = Array.from(new Set(tms.map((tm: any) => tm.memberId)));
            if (mIds.length > 0) {
              eligibleMembers = await db.tenantMember.findMany({
                where: { tenantId, id: { in: mIds }, status: 'ACTIVE' },
                select: { id: true },
                orderBy: { id: 'asc' },
              });
            }
          }
          if (eligibleMembers.length === 0) {
            eligibleMembers = await db.tenantMember.findMany({
              where: { tenantId, status: 'ACTIVE' },
              select: { id: true },
              orderBy: { id: 'asc' },
              take: 50,
            });
          }

          if (eligibleMembers.length > 0) {
            if (strategy === 'ROUND_ROBIN') {
              const idx = (Number(targetQueue.lastAssignedIndex) || 0) % eligibleMembers.length;
              resolvedAssigneeId = eligibleMembers[idx].id;
              const nextIdx = (idx + 1) % eligibleMembers.length;
              await db.workQueue?.update({
                where: { id: targetQueue.id },
                data: { lastAssignedIndex: nextIdx },
              }).catch(() => {});
            } else if (strategy === 'LEAST_LOADED') {
              const mIds = eligibleMembers.map((m) => m.id);
              const openRecs = await db.record.findMany({
                where: {
                  tenantId,
                  assigneeId: { in: mIds },
                  NOT: { status: { in: ['Completed', 'Closed', 'Resolved', 'Cancelled'] } },
                },
                select: { assigneeId: true },
              });
              const loads = new Map<string, number>();
              mIds.forEach((id) => loads.set(id, 0));
              openRecs.forEach((r: any) => {
                if (r.assigneeId) loads.set(r.assigneeId, (loads.get(r.assigneeId) || 0) + 1);
              });
              let bestId = mIds[0];
              let bestLoad = loads.get(bestId) ?? 0;
              for (const id of mIds) {
                const c = loads.get(id) ?? 0;
                if (c < bestLoad) {
                  bestLoad = c;
                  bestId = id;
                }
              }
              resolvedAssigneeId = bestId;
            }
          }
        } catch (routeErr) {
          console.warn('[ROUTE_TO_QUEUE] Push routing fallback:', routeErr);
        }
      }

      const mergedData = {
        ...((existing.data as Record<string, any>) || {}),
        ...(targetQueue?.id || queueId ? { queueId: targetQueue?.id || queueId } : {}),
        ...(targetQueue?.name || queueName ? { queueName: targetQueue?.name || queueName } : {}),
        ...(priority ? { priority } : {}),
        routedToQueueAt: new Date().toISOString()
      };
      await db.record.update({
        where: { id: existing.id },
        data: {
          data: mergedData,
          ...(resolvedAssigneeId ? { assigneeId: resolvedAssigneeId } : {}),
        },
      });
      emitTenantUpdate(tenantId, 'record_updated', { id: existing.id, moduleId: existing.moduleId });
      return {
        success: true,
        recordId: existing.id,
        queueId: targetQueue?.id || queueId,
        queueName: targetQueue?.name || queueName,
        priority,
        assigneeId: resolvedAssigneeId,
        routingStrategy: strategy,
      };
    }
  },
  'REQUEST_APPROVAL': {
    type: 'REQUEST_APPROVAL',
    async execute(record, config, ctx) {
      const { tenantId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
      if (!recordId) throw new Error('REQUEST_APPROVAL requires a triggering recordId.');
      const existing = await db.record.findFirst({ where: { id: recordId, tenantId } });
      if (!existing) throw new Error(`Record ${recordId} not found in this workspace.`);

      const currentState = (existing.workflowState as any) || { history: [] };
      const nextState = {
        ...currentState,
        status: 'WAITING_APPROVAL',
        currentNodeName: config.title || 'Approval Required',
        quorumRequired: Math.max(1, Number(config.quorumRequired) || 1),
        approvals: [],
        history: [
          ...(currentState.history || []),
          {
            nodeId: currentState.currentNodeId || 'approval_action',
            timestamp: new Date().toISOString(),
            action: 'Approval Requested',
            result: {
              status: 'WAITING_APPROVAL',
              approverRole: config.approverRole || null,
              approverUserId: config.approverUserId || null,
              slaHours: Number(config.slaHours) || 24
            }
          }
        ]
      };
      await db.record.update({
        where: { id: existing.id },
        data: { status: 'Pending Approval', workflowState: nextState as any }
      });
      emitTenantUpdate(tenantId, 'record_updated', { id: existing.id, moduleId: existing.moduleId });
      return { success: true, status: 'WAITING_APPROVAL', recordId: existing.id };
    }
  },
  'START_WORKFLOW': {
    type: 'START_WORKFLOW',
    async execute(record, config, ctx) {
      const { tenantId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
      const workflowId = config.workflowId;
      if (!workflowId) throw new Error('START_WORKFLOW requires a workflowId.');

      const wf = await db.workflow.findFirst({ where: { id: String(workflowId), tenantId } });
      if (!wf) throw new Error(`Workflow ${workflowId} not found in this workspace.`);

      const { WorkflowEngine } = await import('../../services/workflowEngine');
      const workflowDef = { id: wf.id, name: wf.name, nodes: (wf.nodes as any[]) || [], edges: (wf.edges as any[]) || [] };
      const evaluated = await WorkflowEngine.evaluate({ ...recordData, id: recordId, tenantId }, workflowDef);

      if (recordId) {
        const activeNode = workflowDef.nodes.find((n: any) => n.id === evaluated.currentNodeId);
        await db.record.updateMany({
          where: { id: recordId, tenantId },
          data: {
            workflowState: evaluated as any,
            ...(activeNode?.name ? { status: activeNode.name } : {})
          }
        });
      }
      return { success: true, workflowId: wf.id, currentNodeId: evaluated.currentNodeId };
    }
  },
  'TRANSITION_WORKFLOW': {
    type: 'TRANSITION_WORKFLOW',
    async execute(record, config, ctx) {
      const { tenantId, recordId, recordData, db } = await resolveRecordContext(record, ctx);
      if (!recordId) throw new Error('TRANSITION_WORKFLOW requires a triggering recordId.');
      const targetNodeId = config.targetNodeId || config.targetStage;
      if (!targetNodeId) throw new Error('TRANSITION_WORKFLOW requires a targetNodeId or targetStage.');

      const existing = await db.record.findFirst({ where: { id: recordId, tenantId } });
      if (!existing) throw new Error(`Record ${recordId} not found in this workspace.`);

      const wf = config.workflowId
        ? await db.workflow.findFirst({ where: { id: String(config.workflowId), tenantId } })
        : await db.workflow.findFirst({ where: { moduleId: existing.moduleId, tenantId, status: 'PUBLISHED' } });
      if (!wf) throw new Error('No active workflow found to transition.');

      const workflowDef = { id: wf.id, name: wf.name, nodes: (wf.nodes as any[]) || [], edges: (wf.edges as any[]) || [] };
      const targetNode = workflowDef.nodes.find((n: any) => n.id === targetNodeId || n.name === targetNodeId);
      if (!targetNode) throw new Error(`Target workflow stage "${targetNodeId}" not found.`);

      const prevState = (existing.workflowState as any) || { history: [] };
      const nextState = {
        ...prevState,
        currentNodeId: targetNode.id,
        activeNodeIds: [targetNode.id],
        history: [
          ...(prevState.history || []),
          { nodeId: targetNode.id, timestamp: new Date().toISOString(), action: 'Transitioned via Automation/Rule' }
        ]
      };
      const { WorkflowEngine } = await import('../../services/workflowEngine');
      const evaluated = await WorkflowEngine.evaluate({ ...recordData, id: existing.id, tenantId, moduleId: existing.moduleId }, workflowDef, nextState);
      const finalNode = workflowDef.nodes.find((n: any) => n.id === evaluated.currentNodeId);
      await db.record.update({
        where: { id: existing.id },
        data: { status: finalNode?.name || targetNode.name, workflowState: evaluated as any }
      });
      emitTenantUpdate(tenantId, 'record_updated', { id: existing.id, moduleId: existing.moduleId });
      return { success: true, recordId: existing.id, currentNodeId: evaluated.currentNodeId, status: finalNode?.name || targetNode.name };
    }
  }
};

/**
 * Legacy and alternate action type aliases mapped to their canonical shared ActionRegistry ID.
 */
export const ACTION_ALIASES: Record<string, string> = {
  UPDATE: 'UPDATE_RECORD',
  EMAIL: 'SEND_EMAIL',
  NOTIFY: 'SEND_INTERNAL_PING',
  PDF: 'GENERATE_PDF',
  GENERATE_DOC: 'GENERATE_PDF',
  INVOKE_AGENT: 'AI_AGENT',
  EXECUTE_CONNECTOR: 'CALL_CONNECTOR',
  AI_PROMPT: 'GEMINI_PROMPT',
};

// Keep legacy alias keys directly accessible on ActionRegistry for backwards compatibility
for (const [alias, canonical] of Object.entries(ACTION_ALIASES)) {
  if (!ActionRegistry[alias] && ActionRegistry[canonical]) {
    ActionRegistry[alias] = ActionRegistry[canonical];
  }
}

export function getCanonicalActionType(actionType: string): string {
  return ACTION_ALIASES[actionType] || actionType;
}

export function resolveAction(actionType?: string): WorkflowAction | undefined {
  if (!actionType) return undefined;
  return ActionRegistry[getCanonicalActionType(actionType)] || ActionRegistry[actionType];
}

