# Aurora Workspace Agent Guidelines

## Always Keep AI Features in Sync (Mandatory Plan Checklist)

Whenever a change, feature addition, or studio audit may impact **any AI feature** in Aurora, **proactively include updating the relevant AI surfaces as a dedicated task in your implementation plan and execute it by default** — do not wait for the user to prompt you to update AI features. Always assume the user wants Aurora's AI capabilities kept completely up to date with every platform change.

### AI Surfaces Checklist
When modifying studios, builders, modules, records, permissions, actions, or platform capabilities, check and update all applicable items:

1. **Builder Schema Contracts & Capabilities:**
   - `server/services/builderSchemaContracts.ts`
   - `server/generated/builderCapabilities.json`
2. **Sidebar AI Assistant Playbooks & Grounding:**
   - `server/services/studioPlaybooks.ts` (`buildActiveEntityContextBlock` & `AURORA_CORE_SUBSYSTEMS_SUMMARY`)
   - `src/types/activeContext.ts` (`EntityDomain` & `STUDIO_ENTITY_DOMAINS`)
   - `StudioAICopilotDrawer` `entityContext` payload in the affected studio
3. **Agent Tools & One-Click Apply Flows:**
   - `server/services/antigravityAgent.ts` (tool declarations & `executeAgentTool` handlers, including `propose_*` and `manage_*` tools)
   - `src/components/WorkspaceApps/CompactAIAssistantView.tsx` (starter prompts and `aurora:apply_*` proposal cards)
   - Corresponding `window.addEventListener('aurora:apply_*', ...)` listener in the studio UI
4. **Other AI Features (when relevant):**
   - `server/services/sharedAuroraReadTools.ts`, `server/services/kpiAgentTools.ts`, `server/services/documentAiService.ts`
   - `server/lib/aiPermissions.ts` and `src/types/aiGovernance.ts` (if adding/changing AI feature gates)
   - Agent Studio / AI workflow actions (`AI_AGENT`, `AI_PROMPT`, `AI_SUMMARIZE`) and Solution Builder AI orchestrator
