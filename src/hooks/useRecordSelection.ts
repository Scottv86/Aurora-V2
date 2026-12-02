import { useState, useMemo, useCallback } from 'react';

export interface UseRecordSelectionReturn<T> {
  selectedIds: (string | number)[];
  selectedSet: Set<string | number>;
  selectedItems: T[];
  selectedCount: number;
  isSelected: (id: string | number) => boolean;
  toggleRecord: (id: string | number) => void;
  selectRecord: (id: string | number) => void;
  deselectRecord: (id: string | number) => void;
  selectRange: (
    anchorId: string | number,
    targetId: string | number,
    orderedIds?: (string | number)[],
    additive?: boolean
  ) => void;
  selectAll: () => void;
  clearSelection: () => void;
  setSelectedIds: React.Dispatch<React.SetStateAction<(string | number)[]>>;
  isAllSelected: boolean;
  isSomeSelected: boolean;
}

export function useRecordSelection<T extends { id?: string | number }>(
  records: T[] = [],
  getId: (record: T) => string | number = (r) => r.id!
): UseRecordSelectionReturn<T> {
  const [selectedIds, setSelectedIds] = useState<(string | number)[]>([]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const selectedItems = useMemo(() => {
    return records.filter(r => {
      const id = getId(r);
      return id !== undefined && selectedSet.has(id);
    });
  }, [records, selectedSet, getId]);

  const isSelected = useCallback(
    (id: string | number) => selectedSet.has(id),
    [selectedSet]
  );

  const toggleRecord = useCallback((id: string | number) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  }, []);

  const selectRecord = useCallback((id: string | number) => {
    setSelectedIds(prev => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const deselectRecord = useCallback((id: string | number) => {
    setSelectedIds(prev => prev.filter(x => x !== id));
  }, []);

  const selectRange = useCallback((
    anchorId: string | number,
    targetId: string | number,
    orderedIds?: (string | number)[],
    additive = false
  ) => {
    const ids = orderedIds ?? records
      .map(r => getId(r))
      .filter((id): id is string | number => id !== undefined);
    const anchorIdx = ids.indexOf(anchorId);
    const targetIdx = ids.indexOf(targetId);

    if (anchorIdx === -1 || targetIdx === -1) {
      setSelectedIds(prev => (additive ? (prev.includes(targetId) ? prev : [...prev, targetId]) : [targetId]));
      return;
    }

    const start = Math.min(anchorIdx, targetIdx);
    const end = Math.max(anchorIdx, targetIdx);
    const rangeIds = ids.slice(start, end + 1);

    setSelectedIds(prev => {
      if (!additive) return rangeIds;
      const merged = new Set(prev);
      rangeIds.forEach(id => merged.add(id));
      return Array.from(merged);
    });
  }, [records, getId]);

  const selectAll = useCallback(() => {
    setSelectedIds(
      records
        .map(r => getId(r))
        .filter((id): id is string | number => id !== undefined)
    );
  }, [records, getId]);

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
  }, []);

  const selectedCount = selectedIds.length;
  const isAllSelected = records.length > 0 && selectedCount >= records.length;
  const isSomeSelected = selectedCount > 0 && !isAllSelected;

  return {
    selectedIds,
    selectedSet,
    selectedItems,
    selectedCount,
    isSelected,
    toggleRecord,
    selectRecord,
    deselectRecord,
    selectRange,
    selectAll,
    clearSelection,
    setSelectedIds,
    isAllSelected,
    isSomeSelected
  };
}
