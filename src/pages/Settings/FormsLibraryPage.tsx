import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import {
  FileText,
  Plus,
  Search,
  Trash2,
  Eye,
  Layers,
  Share2,
  GitBranch,
  X,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

import { FormEntity } from '../../types/platform';
import { PageHeader } from '../../components/UI/PageHeader';
import { Button } from '../../components/UI/Primitives';
import { InContextBuilderModal } from '../../components/Builders/Common/InContextBuilderModal';
import { useStudioLifecycle } from '../../hooks/useStudioLifecycle';
import { BuilderLibraryGrid, BuilderLibraryCard, BuilderLibraryLoader } from '../../components/Builders/Common/BuilderLibraryCard';
import {
  DependencyDrawer,
  DependencyItem,
} from '../../components/Builders/Common/DependencyDrawer';
import { ShareEmbedModal } from '../../components/Builders/Common/ShareEmbedModal';
import { FormBuilder } from '../../components/Builders/FormBuilder/FormBuilder';
import { FormRenderer } from '../../components/Builders/FormBuilder/FormRenderer';
import { Modal } from '../../components/UI/TabsAndModal';
import { toast } from 'sonner';
import { API_BASE_URL } from '../../config';
import { usePlatform } from '../../hooks/usePlatform';
import { useAuth } from '../../hooks/useAuth';
import { TrashService } from '../../services/trashService';
import { DeleteConfirmationModal } from '../../components/Common/DeleteConfirmationModal';
import { EmptyState } from '../../components/UI/EmptyState';
import { NewFormModal, FormTemplateItem } from '../../components/Modals/NewFormModal';
import { builderCache } from '../../utils/builderCache';
import {
  getFormFieldCount,
  getUsageModeMeta,
  normalizeFormSchema,
} from '../../lib/formFieldUtils';

export const FormsLibraryPage: React.FC = () => {
  const { tenant, modules } = usePlatform();
  const { session } = useAuth();
  const token = session?.access_token;
  const cacheKey = `forms_${tenant?.id || 'default'}`;
  const [forms, setForms] = useState<FormEntity[]>(
    () => builderCache.get<FormEntity[]>(cacheKey) || []
  );
  const [sites, setSites] = useState<any[]>([]);
  const [loading, setLoading] = useState(() => !builderCache.has(cacheKey));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'global' | 'module'>('all');

  const [isNewFormModalOpen, setIsNewFormModalOpen] = useState(false);
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [isFormDirty, setIsFormDirty] = useState(false);
  const [selectedForm, setSelectedForm] = useState<FormEntity | null>(null);
  const [previewForm, setPreviewForm] = useState<FormEntity | null>(null);
  const [shareForm, setShareForm] = useState<FormEntity | null>(null);
  const [depForm, setDepForm] = useState<FormEntity | null>(null);

  const fetchForms = async () => {
    if (!builderCache.has(cacheKey)) {
      setLoading(true);
    }
    setLoadError(null);
    try {
      const headers: Record<string, string> = {
        'x-tenant-id': tenant?.id || '',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      const [res, sitesRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/forms`, { headers }),
        fetch(`${API_BASE_URL}/api/sites`, { headers }).catch((): Response | null => null),
      ]);
      if (res.ok) {
        const data = await res.json();
        const next = Array.isArray(data) ? data : [];
        setForms(next);
        builderCache.set(cacheKey, next);
      } else {
        const errBody = await res.json().catch(() => ({}));
        setLoadError(errBody.error || `Could not load forms (HTTP ${res.status}).`);
        if (!builderCache.has(cacheKey)) {
          setForms([]);
        }
      }
      if (sitesRes && sitesRes.ok) {
        const sitesData = await sitesRes.json();
        if (Array.isArray(sitesData)) setSites(sitesData);
      }
    } catch (err) {
      console.error('Failed to fetch forms:', err);
      setLoadError('Unable to reach the server. Please check your connection and try again.');
      if (!builderCache.has(cacheKey)) setForms([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchForms();
  }, [tenant?.id, token]);

  const location = useLocation();
  useEffect(() => {
    if (location.state?.draftArtifact) {
      const draft = location.state.draftArtifact;
      setSelectedForm({
        id: `form_${Date.now()}`,
        name: draft.name || 'Draft Form from Solution',
        description: draft.description || '',
        schema: draft.schema || draft,
        tenantId: tenant?.id || 't1',
        isGlobal: true,
        status: 'PUBLISHED',
        version: 1,
      });
      setIsBuilderOpen(true);
      toast.info('Loaded form draft from Solution Studio');
    }
  }, [location.state]);

  // Modal Handlers
  const handleSelectBlank = () => {
    setSelectedForm({
      id: '',
      tenantId: tenant?.id || 't1',
      name: 'Untitled Form',
      description: '',
      isGlobal: true,
      version: 1,
      status: 'PUBLISHED',
      schema: {
        usage: 'public_link',
        isMultistep: false,
        fields: [],
        steps: [{ id: 'step-1', title: 'Step 1', fields: [] }],
      },
    });
    setIsNewFormModalOpen(false);
    setIsBuilderOpen(true);
  };

  const handleSelectTemplate = (template: FormTemplateItem) => {
    const norm = normalizeFormSchema({
      name: template.name,
      description: template.description,
      isGlobal: true,
      usage: 'public_link',
      schema: template.schema,
    });
    setSelectedForm({
      id: '',
      tenantId: tenant?.id || 't1',
      name: norm.name,
      description: norm.description,
      isGlobal: true,
      version: 1,
      status: 'PUBLISHED',
      schema: norm as any,
    });
    setIsNewFormModalOpen(false);
    setIsBuilderOpen(true);
  };

  const handleSelectModule = (mod: any) => {
    const layout = mod.layout || mod.config?.layout || [];
    const norm = normalizeFormSchema(
      {
        name: `${mod.name} Form`,
        description: `Data intake form generated from ${mod.name} module.`,
        moduleId: mod.id,
        moduleName: mod.name,
        isGlobal: false,
        usage: 'workspace_create',
        schema: { layout },
      },
      mod.id
    );
    setSelectedForm({
      id: '',
      tenantId: tenant?.id || 't1',
      name: norm.name,
      description: norm.description,
      moduleId: mod.id,
      moduleName: mod.name,
      isGlobal: false,
      version: 1,
      status: 'PUBLISHED',
      schema: norm as any,
    });
    setIsNewFormModalOpen(false);
    setIsBuilderOpen(true);
  };

  const handleSelectAIGenerated = (generated: {
    name: string;
    description: string;
    schema: { layout: any[] };
  }) => {
    const norm = normalizeFormSchema({
      name: generated.name,
      description: generated.description,
      isGlobal: true,
      usage: 'public_link',
      schema: generated.schema,
    });
    setSelectedForm({
      id: '',
      tenantId: tenant?.id || 't1',
      name: norm.name,
      description: norm.description,
      isGlobal: true,
      version: 1,
      status: 'PUBLISHED',
      schema: norm as any,
    });
    setIsNewFormModalOpen(false);
    setIsBuilderOpen(true);
  };

  const [formToDelete, setFormToDelete] = useState<FormEntity | null>(null);
  const [deleteImpactWarnings, setDeleteImpactWarnings] = useState<string[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteClick = async (e: React.MouseEvent, form: FormEntity) => {
    e.stopPropagation();
    setDeleteImpactWarnings([]);
    setFormToDelete(form);
    if (form.id && tenant?.id) {
      try {
        const res = await fetch(`${API_BASE_URL}/api/forms/${form.id}/impact`, {
          headers: {
            'x-tenant-id': tenant.id,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        if (res.ok) {
          const impact = await res.json();
          if (Array.isArray(impact.warnings)) {
            setDeleteImpactWarnings(impact.warnings);
          }
        }
      } catch {
        // Non-blocking
      }
    }
  };

  const confirmDeleteForm = async () => {
    if (!formToDelete) return;
    const form = formToDelete;
    setIsDeleting(true);
    try {
      const delRes = await fetch(`${API_BASE_URL}/api/forms/${form.id}`, {
        method: 'DELETE',
        headers: {
          'x-tenant-id': tenant?.id || '',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!delRes.ok) {
        const errBody = await delRes.json().catch(() => ({}));
        throw new Error(errBody.error || 'Server refused to delete form');
      }
      if (tenant?.id) {
        await TrashService.softDelete({
          tenantId: tenant.id,
          itemType: 'FORM',
          itemId: form.id,
          title: form.name,
          subtitle: form.description || `Form: ${form.name}`,
          payload: form,
        }).catch(() => {});
      }
      toast.success('Form moved to Recycling Bin');
      setForms((prev) => {
        const next = prev.filter((f) => f.id !== form.id);
        builderCache.set(cacheKey, next);
        return next;
      });
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete form');
    } finally {
      setIsDeleting(false);
      setFormToDelete(null);
      setDeleteImpactWarnings([]);
    }
  };

  // Compute real dependency lineage for depForm
  const computedDependencies: DependencyItem[] = useMemo(() => {
    if (!depForm) return [];
    const items: DependencyItem[] = [];
    const norm = normalizeFormSchema(depForm);

    // 1. Check module association
    if (norm.moduleId) {
      const boundMod = (modules || []).find((m: any) => m.id === norm.moduleId);
      const usageMeta = getUsageModeMeta(norm.usage);
      items.push({
        id: `mod_${norm.moduleId}`,
        name: `${boundMod?.name || norm.moduleName || 'Module'} (${usageMeta.label})`,
        type: 'module',
      });
    }

    // 2. Check workspace pages with standalone-form widgets referencing this form
    (modules || [])
      .filter((m: any) => m.type === 'PAGE')
      .forEach((page: any) => {
        const widgets = page.widgets || page.config?.widgets || [];
        const hasRef = widgets.some(
          (w: any) =>
            w.properties?.formId === depForm.id || w.formId === depForm.id
        );
        if (hasRef) {
          items.push({
            id: `page_${page.id}`,
            name: `Workspace Page: ${page.name}`,
            type: 'workspace',
          });
        }
      });

    // 3. Check portal sites referencing this form
    sites.forEach((site: any) => {
      const pages = site.config?.pages || site.pages || [];
      const widgets = [
        ...(site.config?.widgets || []),
        ...pages.flatMap((p: any) => p.widgets || []),
      ];
      const hasRef =
        site.targetModuleId === norm.moduleId ||
        widgets.some((w: any) => w.formId === depForm.id || w.targetFormId === depForm.id);
      if (hasRef) {
        items.push({
          id: `site_${site.id}`,
          name: `Portal Site: ${site.name}`,
          type: 'site',
        });
      }
    });

    return items;
  }, [depForm, modules, sites]);

  const filteredForms = forms.filter((f) => {
    const matchesSearch =
      f.name.toLowerCase().includes(search.toLowerCase()) ||
      (f.description && f.description.toLowerCase().includes(search.toLowerCase())) ||
      (f.moduleName && f.moduleName.toLowerCase().includes(search.toLowerCase()));
    if (filter === 'global') return matchesSearch && f.isGlobal;
    if (filter === 'module') return matchesSearch && !f.isGlobal;
    return matchesSearch;
  });

  const formLifecycle = useStudioLifecycle({
    studioType: 'form',
    artifactId: isBuilderOpen && selectedForm?.id ? String(selectedForm.id) : null,
    artifactName: selectedForm?.name || 'Untitled Form',
    isDirty: isFormDirty,
    getSnapshot: () => selectedForm || {},
  });

  return (
    <div className="flex flex-col w-full relative min-h-[calc(100vh-4rem)] bg-zinc-50/50 dark:bg-zinc-950/50 overflow-y-auto">
      <PageHeader
        title="Forms"
        description="Unified enterprise hub for workspace record creation forms, quick action triggers, public intake links, and context-aware portal forms."
        actions={
          <Button
            onClick={() => setIsNewFormModalOpen(true)}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-md transition-all cursor-pointer"
          >
            <Plus size={16} />
            <span>Create Form</span>
          </Button>
        }
      />

      <div className="flex-1 px-6 lg:px-8 pt-6 pb-14 relative z-10 space-y-5">
        {loadError && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={fetchForms}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-500/30 font-medium flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw size={12} />
              Retry
            </button>
          </div>
        )}

        {/* Compact Search & Scope Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
            <input
              type="text"
              placeholder="Search forms..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-full sm:w-64 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg pl-8 pr-8 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all text-zinc-900 dark:text-zinc-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg w-full sm:w-auto">
            {[
              { id: 'all', label: 'All Forms' },
              { id: 'global', label: 'Standalone / Global' },
              { id: 'module', label: 'Module-Bound' },
            ].map((mode) => (
              <button
                key={mode.id}
                onClick={() => setFilter(mode.id as any)}
                className={`flex-1 sm:flex-initial px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  filter === mode.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Form Cards Grid */}
        {loading ? (
          <BuilderLibraryLoader icon={FileText} label="Loading forms..." />
        ) : filteredForms.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={search ? 'No forms match your search' : 'No forms created yet'}
            description={
              search
                ? 'Try searching for a different keyword or clear your search query.'
                : 'Create a blank form, start from a template, or build a workspace/public form bound to any module.'
            }
            action={{
              label: 'Create Form',
              onClick: () => setIsNewFormModalOpen(true),
            }}
          />
        ) : (
          <BuilderLibraryGrid>
            {filteredForms.map((form) => {
              const norm = normalizeFormSchema(form);
              const usageMeta = getUsageModeMeta(norm.usage);
              const fieldCount = getFormFieldCount(form);

              return (
                <BuilderLibraryCard
                  key={form.id}
                  icon={<FileText size={16} />}
                  title={form.name}
                  description={norm.description || usageMeta.description}
                  badge={
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                        form.isGlobal
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                      }`}
                    >
                      {form.isGlobal ? 'Standalone' : form.moduleName || 'Module'}
                    </span>
                  }
                  meta={
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                      {usageMeta.shortLabel}
                    </span>
                  }
                  actions={
                    <>
                      <button
                        type="button"
                        onClick={() => setPreviewForm(form)}
                        className="p-1 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors cursor-pointer"
                        title="Interactive Preview"
                      >
                        <Eye size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareForm(form)}
                        className="p-1 rounded-md text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors cursor-pointer"
                        title="Share & Embed Link"
                      >
                        <Share2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDepForm(form)}
                        className="p-1 rounded-md text-zinc-400 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-500/10 transition-colors cursor-pointer"
                        title="View Usage Lineage"
                      >
                        <GitBranch size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteClick(e, form)}
                        className="p-1 rounded-md text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                        title="Delete Form"
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  }
                  footerLeft={
                    <span className="inline-flex items-center gap-1">
                      <Layers size={11} />
                      {fieldCount} {fieldCount === 1 ? 'field' : 'fields'}
                      {norm.isMultistep ? ` · ${norm.steps.length} steps` : ''}
                    </span>
                  }
                  onClick={() => {
                    setSelectedForm(form);
                    setIsBuilderOpen(true);
                  }}
                />
              );
            })}
          </BuilderLibraryGrid>
        )}
      </div>

      {/* Creation Modal */}
      <NewFormModal
        isOpen={isNewFormModalOpen}
        onClose={() => setIsNewFormModalOpen(false)}
        onSelectBlank={handleSelectBlank}
        onSelectTemplate={handleSelectTemplate}
        onSelectModule={handleSelectModule}
        onSelectAIGenerated={handleSelectAIGenerated}
      />

      {/* Unified Form Builder Modal */}
      <InContextBuilderModal
        isOpen={isBuilderOpen}
        onClose={() => {
          setIsBuilderOpen(false);
          setIsFormDirty(false);
          setSelectedForm(null);
        }}
        isDirty={isFormDirty}
        onDiscardAndExit={() => {
          setIsFormDirty(false);
          setIsBuilderOpen(false);
          setSelectedForm(null);
        }}
        title={selectedForm?.name || 'Untitled Form'}
        builderName="Form Studio"
        builderIcon={FileText}
        backLabel="Back to Forms"
        builderContext={{ mode: 'global' }}
        lifecycle={isBuilderOpen ? formLifecycle : undefined}
        artifactDetails={{
          artifactType: 'Form',
          name: selectedForm?.name || '',
          description: selectedForm?.description || '',
          placeholder: 'Untitled Form',
          promptOnLaunch: Boolean(isBuilderOpen && selectedForm && !selectedForm.id),
          onCancelCreate: () => {
            setIsBuilderOpen(false);
            setIsFormDirty(false);
            setSelectedForm(null);
          },
          onUpdate: ({ name: nextName, description: nextDesc }) => {
            setSelectedForm((prev) =>
              prev ? { ...prev, name: nextName, description: nextDesc } : prev
            );
            setIsFormDirty(true);
          },
        }}
      >
        <FormBuilder
          initialForm={selectedForm || undefined}
          hostManagedDetails={true}
          onDirtyChange={setIsFormDirty}
          onNameChange={(nextName) =>
            setSelectedForm((prev) => (prev ? { ...prev, name: nextName } : prev))
          }
          builderContext={{
            mode: 'global',
            onCancel: () => {
              setIsBuilderOpen(false);
              setIsFormDirty(false);
              setSelectedForm(null);
            },
            onSaveSuccess: () => {
              setIsFormDirty(false);
              setIsBuilderOpen(false);
              fetchForms();
            },
          }}
        />
      </InContextBuilderModal>

      {/* Live Interactive Preview Modal */}
      {previewForm && (() => {
        const linkedMod = (modules || []).find((m: any) => m.id === previewForm.moduleId);
        const modLayout = linkedMod?.layout || linkedMod?.config?.layout || [];
        return (
          <Modal
            isOpen={Boolean(previewForm)}
            onClose={() => setPreviewForm(null)}
            title={`Preview: ${previewForm.name}`}
            size="lg"
          >
            <div className="py-2">
              <FormRenderer form={previewForm} moduleLayout={modLayout} isPreviewMode={true} />
            </div>
          </Modal>
        );
      })()}

      {/* Share / Export Code Snippet Modal */}
      {shareForm && (
        <ShareEmbedModal
          isOpen={Boolean(shareForm)}
          onClose={() => setShareForm(null)}
          entityName={shareForm.name}
          entityId={shareForm.id}
          moduleId={shareForm.moduleId}
          entityType="Form"
        />
      )}

      {/* Real Dependency Lineage Drawer */}
      {depForm && (
        <DependencyDrawer
          isOpen={Boolean(depForm)}
          onClose={() => setDepForm(null)}
          entityName={depForm.name}
          entityType="Form"
          dependencies={computedDependencies}
        />
      )}

      <DeleteConfirmationModal
        isOpen={Boolean(formToDelete)}
        onClose={() => {
          setFormToDelete(null);
          setDeleteImpactWarnings([]);
        }}
        onConfirm={confirmDeleteForm}
        title="Delete Form"
        description={
          deleteImpactWarnings.length > 0
            ? `Impact warning: ${deleteImpactWarnings.join(' ')} Are you sure you want to move this form to the Recycling Bin?`
            : 'Are you sure you want to delete this form? It will be moved to the Recycling Bin.'
        }
        itemName={formToDelete?.name}
        isDeleting={isDeleting}
      />
    </div>
  );
};
