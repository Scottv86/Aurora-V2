import { useState } from 'react';
import { Sparkles, Cpu, ArrowRight } from 'lucide-react';
import { AuroraSpinner } from '../../components/UI/Primitives';
import { executeServerCompletion } from '../../services/aiService';
import { PLATFORM_MODULES } from '../../config/platformModules';
import { toast } from 'sonner';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
} from '../../components/UI/AuroraModal';

interface PageAIBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLayoutGenerated: (widgets: any[]) => void;
  modules: any[];
}

export const PageAIBuilderModal = ({ isOpen, onClose, onLayoutGenerated, modules }: PageAIBuilderModalProps) => {
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;

    setIsGenerating(true);
    try {
      // Catalog of modules present in the system
      const moduleCatalog = modules
        .filter((m: any) => {
          if (m.type === 'PAGE') return false;
          const isPlatform = PLATFORM_MODULES.some(pm => pm.id === m.id || pm.id === m.templateId || pm.name === m.name || pm.slug === m.templateId);
          if (isPlatform) return false;
          if (m.isGlobal || m.isIntakeTriage || m.config?.isIntakeTriage) return false;
          return true;
        })
        .map((m: any) => ({ id: m.id, name: m.name, category: m.category }));

      const systemInstruction = `You are Aurora AI, the visual builder assistant for a business workspace platform.
A user wants to design a workspace dashboard/page layouts for: "${prompt}".

The workspace contains the following data modules (use their exact IDs if you reference them in widgets):
${JSON.stringify(moduleCatalog, null, 2)}

Recommend a grid layout consisting of widgets.
- "accessible-modules": Renders a launchpad directory of all modules accessible to the current user. Properties can include "displayStyle" ("cards", "tiles", "list", "grouped"), "columns" (2, 3, 4). Width (w) should be 12.
- "stats-grid": Displays overview statistics of cases and workloads. Width (w) should be 12.
- "active-workflows": Renders progress summaries of active workflows. Width (w) should be 12.
- "work-queue": Renders the user's personal actionable inbox list. Width (w) should be 12.
- "module-table": Renders a data list for a chosen custom module. Must include "moduleId" in properties. Width (w) can be 6, 8, or 12.
- "module-creator": Renders a form to submit entries to a chosen custom module. Must include "moduleId" in properties. Width (w) can be 6 or 12.
- "rich-text": Displays styled noticeboard text. Must include "content" (HTML string) in properties. Width (w) can be 6 or 12.
- "chart": Renders line/bar volume chart of record creation rates. Must include "moduleId" and "chartType" ("bar" or "line") in properties. Width (w) can be 6 or 12.

Arrange the layout cleanly, putting widgets next to each other by setting their widths (w) logically (e.g. two half-width widgets "w: 6" side-by-side).

Provide your response strictly in structured JSON format with a root "widgets" array.`;

      const responseText = await executeServerCompletion(
        `Generate page layout for: "${prompt}"`,
        systemInstruction,
        'application/json',
        'gemini-2.5-flash',
        'ai:page_builder'
      );

      const jsonStr = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(jsonStr);
      if (parsed && Array.isArray(parsed.widgets) && parsed.widgets.length > 0) {
        const cleanWidgets = parsed.widgets.map((w: any) => ({
          ...w,
          id: `${w.type}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`
        }));
        onLayoutGenerated(cleanWidgets);
        setPrompt('');
        toast.success("AI generated page layout successfully!");
        onClose();
      } else {
        toast.error("Could not parse layout from AI response. Please try again.");
      }
    } catch (err: any) {
      console.error("AI Page generation error:", err);
      toast.error(err.message || "Failed to generate page layout.");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <AuroraModal
      isOpen={isOpen}
      onClose={isGenerating ? () => {} : onClose}
      closeOnBackdropClick={!isGenerating}
      className="max-w-lg"
    >
      <AuroraModalHeader
        title="AI Page Layout Architect"
        subtitle="Describe your desired workspace page and Aurora AI will arrange the grid layout"
        icon={<Sparkles size={18} />}
        tone="indigo"
        onClose={onClose}
        closeDisabled={isGenerating}
      />

      <div className="p-6 space-y-4">
        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
          Describe how you want this workspace page structured. Tell us what lists, charts, noticeboards, or stats you want to display, and Aurora AI will arrange the grid layout.
        </p>

        <textarea
          placeholder="e.g. I need a citizen dashboard showing summary metrics, a side-by-side split layout with a support ticket submission form on the left, and a list of active support tickets on the right, followed by a volume chart showing ticket filings."
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          className="w-full h-32 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl p-3 text-xs text-zinc-900 dark:text-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none resize-none leading-relaxed"
          disabled={isGenerating}
        />
      </div>

      <AuroraModalFooter>
        <button
          type="button"
          onClick={onClose}
          disabled={isGenerating}
          className={AURORA_MODAL_CANCEL_BTN}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleGenerate}
          disabled={!prompt.trim() || isGenerating}
          className={AURORA_MODAL_PRIMARY_BTN}
        >
          {isGenerating ? <AuroraSpinner size={14} /> : <Cpu size={14} />}
          <span>{isGenerating ? 'Generating...' : 'Generate Layout'}</span>
          {!isGenerating && <ArrowRight size={14} />}
        </button>
      </AuroraModalFooter>
    </AuroraModal>
  );
};
