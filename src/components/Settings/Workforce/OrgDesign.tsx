import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  usePositions,
  Position,
  PositionNumberingConfig,
  computeNextPositionNumber,
} from '../../../hooks/usePositions';
import { Table } from '../../UI/Table';
import { Modal } from '../../UI/TabsAndModal';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_SELECT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  CONFIGURE_TABLE_WRAP,
  ConfigureCardHeader,
} from '../ConfigurePrimitives';
import { cn } from '../../../lib/utils';
import {
  Search,
  Users,
  ChevronRight,
  Plus,
  Briefcase,
  X,
  Sparkles,
  Hash,
  AlertCircle,
} from 'lucide-react';

interface OrgDesignProps {
  isModalOpen: boolean;
  onCloseModal: () => void;
  searchQuery?: string;
  onSearchChange?: (val: string) => void;
  activeFilter?: string;
  onAddPosition?: () => void;
}

export const OrgDesign = ({ 
  isModalOpen, 
  onCloseModal, 
  searchQuery = '', 
  onSearchChange, 
  activeFilter = 'all',
  onAddPosition 
}: OrgDesignProps) => {
  const navigate = useNavigate();
  const {
    positions,
    loading,
    numberingConfig,
    createPosition,
    updateNumberingConfig,
    fetchNextPositionNumber,
  } = usePositions();
  const [newPosition, setNewPosition] = useState({
    positionNumber: '',
    title: '',
    description: '',
    parentId: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isNumberingModalOpen, setIsNumberingModalOpen] = useState(false);
  const [draftNumbering, setDraftNumbering] = useState<PositionNumberingConfig>(numberingConfig);
  const [isSavingNumbering, setIsSavingNumbering] = useState(false);

  // Keep draft numbering synced when modal opens or tenant config loads
  useEffect(() => {
    setDraftNumbering(numberingConfig);
  }, [numberingConfig]);

  // Pre-fill next generated position number when Create Position modal opens
  useEffect(() => {
    if (!isModalOpen) return;
    let active = true;
    const localNext = computeNextPositionNumber(positions, numberingConfig);
    setNewPosition({
      positionNumber: localNext,
      title: '',
      description: '',
      parentId: '',
    });
    fetchNextPositionNumber().then((serverNext) => {
      if (!active || !serverNext) return;
      setNewPosition((prev) =>
        prev.positionNumber === localNext || !prev.positionNumber
          ? { ...prev, positionNumber: serverNext }
          : prev
      );
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isModalOpen]);

  const trimmedPositionNumber = newPosition.positionNumber.trim();
  const isDuplicatePositionNumber = useMemo(() => {
    if (!trimmedPositionNumber) return false;
    const lower = trimmedPositionNumber.toLowerCase();
    return positions.some(p => p.positionNumber.trim().toLowerCase() === lower);
  }, [positions, trimmedPositionNumber]);

  const numberingPreview = useMemo(
    () => computeNextPositionNumber(positions, draftNumbering),
    [positions, draftNumbering]
  );

  const handleGenerateNumber = async () => {
    setIsGenerating(true);
    try {
      const next = await fetchNextPositionNumber();
      setNewPosition(prev => ({ ...prev, positionNumber: next }));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveNumbering = async () => {
    setIsSavingNumbering(true);
    try {
      const result = await updateNumberingConfig(draftNumbering);
      setIsNumberingModalOpen(false);
      if (isModalOpen && result?.nextNumber) {
        setNewPosition(prev => ({ ...prev, positionNumber: result.nextNumber }));
      }
    } finally {
      setIsSavingNumbering(false);
    }
  };

  const columns = [
    {
      header: 'ID',
      accessor: (p: Position) => (
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-700 dark:text-indigo-300 font-mono text-[11px] font-medium tabular-nums">
            {p.positionNumber}
          </span>
        </div>
      )
    },
    {
      header: 'Title',
      accessor: (p: Position) => (
        <div className="flex flex-col">
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{p.title}</span>
          {p.parentTitle && (
            <div className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
              <ChevronRight size={11} /> Reports to {p.parentTitle}
            </div>
          )}
        </div>
      )
    },
    {
      header: 'Members',
      accessor: (p: Position) => (
        <div className="flex items-center gap-2">
          <Users size={13} className="text-zinc-400 dark:text-zinc-500" />
          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400 tabular-nums">
            {p.occupantCount} {p.occupantCount === 1 ? 'member' : 'members'}
          </span>
        </div>
      )
    },
    {
      header: 'Description',
      accessor: (p: Position) => (
        <span className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
          {p.description || 'No description'}
        </span>
      )
    }
  ];

  const canSubmit = Boolean(
    newPosition.title.trim() &&
    trimmedPositionNumber &&
    !isDuplicatePositionNumber &&
    !isSubmitting
  );

  const handleCreate = async () => {
    if (!canSubmit) return;
    setIsSubmitting(true);
    try {
      await createPosition({
        ...newPosition,
        positionNumber: trimmedPositionNumber,
        title: newPosition.title.trim(),
      });
      onCloseModal();
      setNewPosition({ positionNumber: '', title: '', description: '', parentId: '' });
    } catch (err) {
      // toast handled in hook
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredPositions = positions.filter(p => {
    // Phase 1: Contextual Filters
    let matchesFilter = true;
    if (activeFilter === 'filled') matchesFilter = p.occupantCount > 0;
    if (activeFilter === 'open') matchesFilter = p.occupantCount === 0;

    // Phase 2: Search Query
    const query = searchQuery.toLowerCase();
    const matchesSearch = !query || 
      p.title.toLowerCase().includes(query) || 
      (p.description && p.description.toLowerCase().includes(query)) ||
      p.positionNumber.toLowerCase().includes(query);

    return matchesFilter && matchesSearch;
  });

  return (
    <div className="space-y-4">
      <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
        <ConfigureCardHeader
          icon={<Briefcase size={16} />}
          tone="indigo"
          title={
            <span className="inline-flex items-center gap-2">
              <span>Positions &amp; roles</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 tabular-nums">
                {filteredPositions.length}
              </span>
            </span>
          }
          description="Define job titles, reporting lines, and headcount slots across your organization."
          actions={
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64 group">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 group-focus-within:text-indigo-500 transition-colors pointer-events-none"
                  size={14}
                />
                <input
                  type="text"
                  placeholder="Search positions..."
                  value={searchQuery}
                  onChange={(e) => onSearchChange?.(e.target.value)}
                  className={cn(CONFIGURE_INPUT, 'pl-9 pr-8')}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange?.('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraftNumbering(numberingConfig);
                  setIsNumberingModalOpen(true);
                }}
                title="Configure position ID numbering format"
                className={cn(CONFIGURE_SECONDARY_BTN, 'shrink-0 gap-1.5')}
              >
                <Hash size={13} />
                <span className="hidden sm:inline">Numbering</span>
              </button>
            </div>
          }
        />

        {filteredPositions.length === 0 && !loading ? (
          <div className="flex flex-col items-center justify-center py-14 px-6 text-center bg-zinc-50/60 dark:bg-zinc-950/40 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
            <div className="h-12 w-12 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Briefcase size={22} />
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {searchQuery ? 'No matching positions' : 'No positions found'}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                {searchQuery
                  ? `No positions matched "${searchQuery}". Try adjusting your keywords or filters.`
                  : 'Define positions in your organization to assign staff, map hierarchy, and plan headcounts.'}
              </p>
            </div>
            {onAddPosition && !searchQuery && (
              <button type="button" onClick={onAddPosition} className={CONFIGURE_PRIMARY_BTN}>
                <Plus size={14} /> Create Position
              </button>
            )}
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange?.('')}
                className={CONFIGURE_SECONDARY_BTN}
              >
                Reset search
              </button>
            )}
          </div>
        ) : (
          <div className={CONFIGURE_TABLE_WRAP}>
            <Table
              data={filteredPositions}
              columns={columns}
              loading={loading}
              pagination={true}
              onRowClick={(p) => navigate(`/workspace/settings/workforce/positions/${p.id}`)}
              className="bg-transparent dark:bg-transparent border-none shadow-none"
            />
          </div>
        )}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={onCloseModal}
        title="Create Position"
        footer={
          <>
            <button type="button" className={CONFIGURE_SECONDARY_BTN} onClick={onCloseModal}>
              Cancel
            </button>
            <button
              type="button"
              className={cn(CONFIGURE_PRIMARY_BTN, !canSubmit && 'opacity-50 cursor-not-allowed')}
              onClick={handleCreate}
              disabled={!canSubmit}
            >
              {isSubmitting ? 'Creating...' : 'Create Position'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Position ID
                </label>
                <button
                  type="button"
                  onClick={handleGenerateNumber}
                  disabled={isGenerating}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer disabled:opacity-50"
                  title="Generate next available position ID"
                >
                  <Sparkles size={11} />
                  {isGenerating ? 'Generating...' : 'Generate'}
                </button>
              </div>
              <input
                type="text"
                placeholder={`e.g. ${computeNextPositionNumber(positions, numberingConfig)}`}
                value={newPosition.positionNumber}
                onChange={(e) => setNewPosition(prev => ({ ...prev, positionNumber: e.target.value }))}
                className={cn(
                  CONFIGURE_INPUT,
                  'font-mono',
                  isDuplicatePositionNumber && 'border-red-400 dark:border-red-500/70 focus:border-red-500 focus:ring-red-500/20'
                )}
              />
              {isDuplicatePositionNumber ? (
                <p className="flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400">
                  <AlertCircle size={12} className="shrink-0" />
                  <span>Position ID &ldquo;{trimmedPositionNumber}&rdquo; already exists.</span>
                </p>
              ) : (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Enter manually or generate.{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setDraftNumbering(numberingConfig);
                      setIsNumberingModalOpen(true);
                    }}
                    className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    Configure prefix
                  </button>
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Title
              </label>
              <input
                type="text"
                placeholder="e.g. Senior Software Engineer"
                value={newPosition.title}
                onChange={(e) => setNewPosition(prev => ({ ...prev, title: e.target.value }))}
                className={CONFIGURE_INPUT}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Description
            </label>
            <input
              type="text"
              placeholder="Key responsibilities and position requirements..."
              value={newPosition.description}
              onChange={(e) => setNewPosition(prev => ({ ...prev, description: e.target.value }))}
              className={CONFIGURE_INPUT}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Reporting line (optional)
            </label>
            <select
              className={CONFIGURE_SELECT}
              value={newPosition.parentId}
              onChange={(e) => setNewPosition(prev => ({ ...prev, parentId: e.target.value }))}
            >
              <option value="">No reporting line</option>
              {positions.map(p => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.positionNumber})
                </option>
              ))}
            </select>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={isNumberingModalOpen}
        onClose={() => setIsNumberingModalOpen(false)}
        title="Position Numbering Format"
        footer={
          <>
            <button
              type="button"
              className={CONFIGURE_SECONDARY_BTN}
              onClick={() => setIsNumberingModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={cn(CONFIGURE_PRIMARY_BTN, isSavingNumbering && 'opacity-50 cursor-not-allowed')}
              onClick={handleSaveNumbering}
              disabled={isSavingNumbering}
            >
              {isSavingNumbering ? 'Saving...' : 'Save Format'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Configure the default format used when generating position IDs for this organization. Users can still enter custom IDs manually.
          </p>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Prefix
              </label>
              <input
                type="text"
                maxLength={20}
                placeholder="e.g. POS-"
                value={draftNumbering.prefix}
                onChange={(e) => setDraftNumbering(prev => ({ ...prev, prefix: e.target.value }))}
                className={cn(CONFIGURE_INPUT, 'font-mono')}
              />
              <p className="text-[11px] text-zinc-400">Leave blank for numbers only</p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Digit padding
              </label>
              <select
                value={draftNumbering.padding}
                onChange={(e) => setDraftNumbering(prev => ({ ...prev, padding: Number(e.target.value) }))}
                className={CONFIGURE_SELECT}
              >
                <option value={0}>None (1, 2, 3)</option>
                <option value={2}>2 digits (01)</option>
                <option value={3}>3 digits (001)</option>
                <option value={4}>4 digits (0001)</option>
                <option value={5}>5 digits (00001)</option>
                <option value={6}>6 digits (000001)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Start number
              </label>
              <input
                type="number"
                min={1}
                max={9999999}
                value={draftNumbering.startNumber}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setDraftNumbering(prev => ({
                    ...prev,
                    startNumber: Number.isFinite(val) && val >= 1 ? val : 1,
                  }));
                }}
                className={cn(CONFIGURE_INPUT, 'font-mono tabular-nums')}
              />
            </div>
          </div>

          <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800">
            <span className="text-xs text-zinc-600 dark:text-zinc-400">Next generated ID</span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-700 dark:text-indigo-300 font-mono text-xs font-semibold tabular-nums">
              {numberingPreview}
            </span>
          </div>

          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Changes only apply to newly generated position IDs. Existing positions keep their current IDs.
          </p>
        </div>
      </Modal>
    </div>
  );
};
