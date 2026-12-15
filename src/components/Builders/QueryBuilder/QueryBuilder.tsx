import React, { useState, useEffect, useRef, useMemo } from 'react';
import * as LucideIcons from 'lucide-react';
import {
  Database,
  Play,
  Plus,
  Trash2,
  ChevronRight,
  ChevronDown,
  Table as TableIcon,
  Columns as ColumnsIcon,
  Key as KeyIcon,
  Link2,
  ArrowRight,
  Search,
  Sliders,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Download,
  Sparkles,
  Maximize2,
  Minimize2,
  Tag,
  Code,
  ShieldCheck,
  Split,
  X,
  History,
  BarChart3,
  BookmarkPlus,
  Users,
  Plug,
  Eye,
  EyeOff,
  Wand2,
  Clock,
  FileJson,
  LayoutGrid,
} from 'lucide-react';
import { toast } from 'sonner';
import { AuroraSpinner } from '../../UI/Primitives';
import { usePlatform } from '../../../hooks/usePlatform';
import { useAuth } from '../../../hooks/useAuth';
import { API_BASE_URL } from '../../../config';
import { supabase } from '../../../lib/supabase';
import { cn, flattenFields } from '../../../lib/utils';
import { UnsavedChangesModal } from '../../Common/UnsavedChangesModal';
import {
  SavedQueryEntity,
  QueryParameter,
  QueryColumnConfig,
  ColumnDisplayType,
  QueryStatus,
  QueryAuthoringMode,
  VisualQueryConfig,
  QueryVersionSnapshot,
  QueryExecutionHistoryItem,
  SqlSnippet,
} from '../../../types/queryBuilder';
import { SqlEditor, SqlEditorHandle } from './SqlEditor';
import { VisualQueryBuilder } from './VisualQueryBuilder';
import { QueryQuickChart } from './QueryQuickChart';
import { QueryVersionsModal } from './QueryVersionsModal';
import { JsonViewerModal, FieldMetaInfo } from './JsonViewerModal';
import { JsonCellRenderer } from './JsonCellRenderer';
import { ReferencingRecordPopover } from '../../UI/ReferencingRecordPopover';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { useStudioLifecycle } from '../../../hooks/useStudioLifecycle';
import { BuilderOverlayShell, useBuilderExit } from '../Common/BuilderOverlayShell';
import {
  useArtifactDetailsGuard,
  StudioArtifactDetailsValues,
} from '../Common/StudioArtifactDetailsModal';
import { StudioAICopilotDrawer, StudioAIContextPayload } from '../Common/StudioAICopilotDrawer';
import { DependencyDrawer, DependencyItem } from '../Common/DependencyDrawer';
import { formatSql } from '../../../utils/sqlFormatter';

interface QueryBuilderProps {
  initialQuery?: SavedQueryEntity | null;
  onClose: () => void;
  onSaveSuccess?: (saved: SavedQueryEntity) => void;
  draftMode?: boolean;
  onDirtyChange?: (isDirty: boolean) => void;
}

interface ColumnSchema {
  name: string;
  type: string;
  nullable?: boolean;
  isPrimary?: boolean;
  label?: string;
  foreignKey?: { targetTable: string; targetColumn: string };
}

interface TableSchema {
  id?: string;
  name: string;
  displayName?: string;
  columns: ColumnSchema[];
  foreignKeys?: Record<string, { targetTable: string; targetColumn: string }>;
}

interface SchemaData {
  physicalTables: TableSchema[];
  customModules: TableSchema[];
  foreignKeyMap?: Record<string, { targetTable: string; targetColumn: string }>;
  columnToFkMap?: Record<string, { targetTable: string; targetColumn: string }>;
}

interface DisplayColumn {
  id: string;
  baseCol: string;
  subKey?: string;
  rawKey?: string;
  label: string;
  slug?: string;
  isVirtual: boolean;
}

const QUERY_ICON_CHOICES = [
  'Database', 'Table', 'BarChart3', 'PieChart', 'TrendingUp', 'Layers', 'Users', 'Building2',
  'Search', 'Filter', 'Sliders', 'FileText', 'ClipboardList', 'Activity', 'Zap', 'Sparkles',
  'Headphones', 'ShoppingBag', 'CreditCard', 'Clock', 'Target', 'ShieldCheck', 'Globe', 'Plug',
];

const PEOPLE_ORG_TABLES = new Set(['parties', 'persons', 'organizations', 'party_relationships']);

const DEFAULT_VISUAL_CONFIG: VisualQueryConfig = {
  sourceType: 'table',
  sourceName: 'records',
  selectedFields: ['id', 'status', 'created_at', 'updated_at'],
  filters: [],
  filterConjunction: 'AND',
  groupBy: [],
  aggregations: [],
  orderByField: 'created_at',
  orderByDirection: 'DESC',
  limit: 50,
};

export const QueryBuilder: React.FC<QueryBuilderProps> = ({
  initialQuery,
  onClose,
  onSaveSuccess,
  draftMode = false,
  onDirtyChange,
}) => {
  const { tenant, modules = [] } = usePlatform();
  const { session, user } = useAuth();
  const tenantId = tenant?.id || '';

  const getAuthToken = async () => {
    const { data: sessData } = await supabase.auth.getSession();
    return sessData?.session?.access_token || session?.access_token || localStorage.getItem('aurora_token') || '';
  };

  // Metadata State
  const [queryId, setQueryId] = useState<string>(initialQuery?.id || '');
  const [name, setName] = useState<string>(initialQuery?.name || 'Untitled Query');
  const [iconName, setIconName] = useState<string>(initialQuery?.iconName || 'Database');
  const [isIconPickerOpen, setIsIconPickerOpen] = useState(false);
  const [description, setDescription] = useState<string>(initialQuery?.description || '');
  const [category, setCategory] = useState<string>(initialQuery?.category || 'General');
  const [tags, setTags] = useState<string[]>(Array.isArray(initialQuery?.tags) ? initialQuery!.tags : []);
  const [newTagInput, setNewTagInput] = useState('');
  const [status, setStatus] = useState<QueryStatus>(initialQuery?.status || 'DRAFT');
  const [cacheTtl, setCacheTtl] = useState<number>(initialQuery?.cacheTtlSeconds || 0);
  const [isSearchEnabled, setIsSearchEnabled] = useState<boolean>(Boolean(initialQuery?.isSearchEnabled));
  const [allowedRoleIds, setAllowedRoleIds] = useState<string[]>(
    Array.isArray(initialQuery?.allowedRoleIds) ? initialQuery!.allowedRoleIds : []
  );

  // Authoring Mode & Visual Config
  const initialSearchCfg = (initialQuery?.searchConfig || {}) as Record<string, any>;
  const [queryMode, setQueryMode] = useState<QueryAuthoringMode>(
    initialSearchCfg.queryMode === 'visual' ? 'visual' : 'sql'
  );
  const [visualConfig, setVisualConfig] = useState<VisualQueryConfig>(
    initialSearchCfg.visualConfig || DEFAULT_VISUAL_CONFIG
  );

  // External Connector Binding
  const [connectorId, setConnectorId] = useState<string>(initialSearchCfg.connectorId || '');
  const [connectorEndpoint, setConnectorEndpoint] = useState<string>(initialSearchCfg.connectorEndpoint || '');
  const [availableConnectors, setAvailableConnectors] = useState<Array<{ id: string; name: string; provider?: string }>>([]);
  const [availableRoles, setAvailableRoles] = useState<Array<{ id: string; name: string }>>([]);

  // SQL State
  const [sqlQuery, setSqlQuery] = useState<string>(
    initialQuery?.sql ||
      `-- Write a read-only SQL query or switch to Visual Builder above\nSELECT\n  id,\n  status,\n  created_at,\n  updated_at\nFROM records\nORDER BY created_at DESC\nLIMIT 50;`
  );

  // Parameters State (fix: never inject phantom :status when initialQuery explicitly has [])
  const [parameters, setParameters] = useState<QueryParameter[]>(
    Array.isArray(initialQuery?.parameters) ? initialQuery!.parameters : []
  );
  const [testParamValues, setTestParamValues] = useState<Record<string, any>>(() => {
    const init: Record<string, any> = {};
    if (Array.isArray(initialQuery?.parameters)) {
      initialQuery!.parameters.forEach((p) => {
        init[p.name] = p.defaultValue ?? '';
      });
    }
    return init;
  });

  // Output Columns State
  const [columnsConfig, setColumnsConfig] = useState<QueryColumnConfig[]>(
    Array.isArray(initialQuery?.columnsConfig) ? initialQuery!.columnsConfig : []
  );

  // Versions, History, Dependencies, Snippets, AI Copilot
  const [versions, setVersions] = useState<QueryVersionSnapshot[]>(
    Array.isArray(initialSearchCfg.versions) ? initialSearchCfg.versions : []
  );
  const [executionHistory, setExecutionHistory] = useState<QueryExecutionHistoryItem[]>(
    Array.isArray(initialSearchCfg.executionHistory) ? initialSearchCfg.executionHistory : []
  );
  const [snippets, setSnippets] = useState<SqlSnippet[]>([]);
  const [isVersionsModalOpen, setIsVersionsModalOpen] = useState(false);
  const [isRestoringVersion, setIsRestoringVersion] = useState(false);
  const [isDepDrawerOpen, setIsDepDrawerOpen] = useState(false);
  const [dependencies, setDependencies] = useState<DependencyItem[]>([]);
  const [isAICopilotOpen, setIsAICopilotOpen] = useState(false);
  const [showTechSecurity, setShowTechSecurity] = useState(false);

  // Dirty Tracking
  const [isDirty, setIsDirty] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);

  const serializedQueryState = useMemo(
    () =>
      JSON.stringify({
        name,
        iconName,
        description,
        category,
        tags,
        sqlQuery,
        parameters,
        columnsConfig,
        cacheTtl,
        isSearchEnabled,
        allowedRoleIds,
        queryMode,
        visualConfig,
        connectorId,
        connectorEndpoint,
      }),
    [
      name,
      iconName,
      description,
      category,
      tags,
      sqlQuery,
      parameters,
      columnsConfig,
      cacheTtl,
      isSearchEnabled,
      allowedRoleIds,
      queryMode,
      visualConfig,
      connectorId,
      connectorEndpoint,
    ]
  );

  const baselineSnapshotRef = useRef<string | null>(null);
  const lastQueryIdRef = useRef<string | undefined>(initialQuery?.id);

  useEffect(() => {
    if (baselineSnapshotRef.current === null || lastQueryIdRef.current !== initialQuery?.id) {
      baselineSnapshotRef.current = serializedQueryState;
      lastQueryIdRef.current = initialQuery?.id;
      setIsDirty(false);
      return;
    }
    setIsDirty(serializedQueryState !== baselineSnapshotRef.current);
  }, [serializedQueryState, initialQuery?.id]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  // Schema Explorer State (tables collapsed by default for clean Google UI)
  const [schema, setSchema] = useState<SchemaData>({ physicalTables: [], customModules: [] });
  const [schemaLoading, setSchemaLoading] = useState(true);
  const [schemaSearch, setSchemaSearch] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    modules: true,
    people: false,
    platform: false,
    snippets: false,
  });
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({});

  // Layout Tabs
  const [leftTab, setLeftTab] = useState<'schema' | 'params' | 'settings'>('schema');
  const [bottomTab, setBottomTab] = useState<'results' | 'columns' | 'history' | 'security'>('results');
  const [resultsViewMode, setResultsViewMode] = useState<'table' | 'chart'>('table');
  const [bottomPaneHeight, setBottomPaneHeight] = useState<number>(300);
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 50;

  // Execution State
  const [executing, setExecuting] = useState(false);
  const [hasExecuted, setHasExecuted] = useState(false);
  const [results, setResults] = useState<any[]>([]);
  const [rowCount, setRowCount] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const [durationMs, setDurationMs] = useState(0);
  const [advisories, setAdvisories] = useState<string[]>([]);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Refs
  const sqlEditorRef = useRef<SqlEditorHandle>(null);

  // Referencing Record Popover State
  const [popoverState, setPopoverState] = useState<{
    isOpen: boolean;
    targetTable: string;
    targetColumn: string;
    value: string | number;
    anchorRect: DOMRect | null;
  }>({
    isOpen: false,
    targetTable: '',
    targetColumn: 'id',
    value: '',
    anchorRect: null,
  });

  // JSON Blobs & Column Unpacker State
  const [inspectingJson, setInspectingJson] = useState<{
    isOpen: boolean;
    columnName: string;
    data: any;
    rowIndex?: number;
  } | null>(null);
  const [unpackedColumns, setUnpackedColumns] = useState<Record<string, { enabled: boolean; selectedKeys?: string[] }>>({});
  const [activeUnpackDropdown, setActiveUnpackDropdown] = useState<string | null>(null);
  const [unpackSearchFilter, setUnpackSearchFilter] = useState('');

  // Load Schema, Snippets, Connectors, and Roles
  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;

    const loadWorkspaceContext = async () => {
      try {
        setSchemaLoading(true);
        const activeToken = await getAuthToken();
        const headers = { Authorization: `Bearer ${activeToken}`, 'x-tenant-id': tenantId };

        const [schemaRes, snippetsRes, connectorsRes, rolesRes] = await Promise.all([
          fetch(`${API_BASE_URL}/api/query-explorer/schema`, { headers }),
          fetch(`${API_BASE_URL}/api/saved-queries/snippets`, { headers }).catch(() => null),
          fetch(`${API_BASE_URL}/api/connectors`, { headers }).catch(() => null),
          fetch(`${API_BASE_URL}/api/permissions/groups`, { headers }).catch(() => null),
        ]);

        if (cancelled) return;

        if (schemaRes.ok) {
          const data = await schemaRes.json();
          setSchema({
            physicalTables: data.physicalTables || [],
            customModules: data.customModules || [],
            foreignKeyMap: data.foreignKeyMap || {},
            columnToFkMap: data.columnToFkMap || {},
          });
        }

        if (snippetsRes && snippetsRes.ok) {
          const sData = await snippetsRes.json();
          if (Array.isArray(sData)) setSnippets(sData);
        }

        if (connectorsRes && connectorsRes.ok) {
          const cData = await connectorsRes.json();
          const list = Array.isArray(cData) ? cData : cData?.connectors || [];
          setAvailableConnectors(
            list
              .filter((c: any) => c.isActive !== false)
              .map((c: any) => ({ id: c.id, name: c.name, provider: c.provider || c.connectorType }))
          );
        }

        if (rolesRes && rolesRes.ok) {
          const rData = await rolesRes.json();
          const list = Array.isArray(rData) ? rData : rData?.groups || rData?.roles || [];
          setAvailableRoles(list.map((r: any) => ({ id: r.id || r.name, name: r.name })));
        }
      } catch (err) {
        console.error('Failed to load query studio context:', err);
      } finally {
        if (!cancelled) setSchemaLoading(false);
      }
    };

    loadWorkspaceContext();
    return () => {
      cancelled = true;
    };
  }, [tenantId, session?.access_token]);

  // Field Dictionary for friendly JSON unpacking
  const fieldDictionary = useMemo<Record<string, FieldMetaInfo>>(() => {
    const dict: Record<string, FieldMetaInfo> = {};
    const systemFields: FieldMetaInfo[] = [
      { id: 'id', label: 'Record ID', name: 'id', type: 'UUID' },
      { id: '_record_key', label: 'Record Key', name: 'record_key', type: 'TEXT' },
      { id: 'assigneeId', label: 'Assignee', name: 'assignee_id', type: 'USER' },
      { id: 'status', label: 'Status', name: 'status', type: 'BADGE' },
      { id: 'created_at', label: 'Created At', name: 'created_at', type: 'TIMESTAMP' },
      { id: 'updated_at', label: 'Updated At', name: 'updated_at', type: 'TIMESTAMP' },
      { id: 'module_id', label: 'Module ID', name: 'module_id', type: 'UUID' },
    ];
    systemFields.forEach((f) => {
      dict[f.id] = f;
      if (f.name) dict[f.name] = f;
    });

    if (Array.isArray(modules)) {
      modules.forEach((mod: any) => {
        const layoutFields = flattenFields(mod.layout || mod.config?.layout || mod.fields || []);
        layoutFields.forEach((f: any) => {
          if (!f) return;
          const info: FieldMetaInfo = {
            id: f.id || f.name,
            label: f.label || f.name || f.id,
            name: f.name || (f.label ? f.label.toLowerCase().replace(/[^a-z0-9_]/g, '_') : f.id),
            type: f.type || 'text',
            moduleName: mod.name,
          };
          if (f.id) dict[f.id] = info;
          if (f.name) dict[f.name] = info;
        });
      });
    }

    (schema.customModules || []).forEach((mod) => {
      (mod.columns || []).forEach((col) => {
        if (!dict[col.name]) {
          dict[col.name] = {
            id: col.name,
            label: col.label || col.name,
            name: col.name,
            type: col.type,
            moduleName: mod.displayName || mod.name,
          };
        }
      });
    });

    return dict;
  }, [modules, schema.customModules]);

  // Identify active table from SQL for FK hints
  const activeTable = useMemo(() => {
    const match = sqlQuery.match(/(?:from|join)\s+["']?([a-zA-Z0-9_ ]+)["']?/i);
    if (!match) return null;
    const tblName = match[1].trim().toLowerCase();
    return (
      schema.physicalTables.find((t) => t.name.toLowerCase() === tblName) ||
      schema.customModules.find(
        (m) => m.name.toLowerCase() === tblName || m.name.toLowerCase().replace(/\s+/g, '_') === tblName
      ) ||
      null
    );
  }, [sqlQuery, schema]);

  const getColumnMeta = (columnName: string): ColumnSchema => {
    const colLower = columnName.toLowerCase();
    if (activeTable) {
      const found = activeTable.columns.find((c) => c.name.toLowerCase() === colLower);
      if (found) return found;
      if (activeTable.foreignKeys?.[columnName]) {
        return { name: columnName, type: 'text', foreignKey: activeTable.foreignKeys[columnName] };
      }
    }
    if (activeTable && schema.foreignKeyMap?.[`${activeTable.name}.${columnName}`]) {
      return { name: columnName, type: 'text', foreignKey: schema.foreignKeyMap[`${activeTable.name}.${columnName}`] };
    }
    if (schema.columnToFkMap?.[columnName]) {
      return { name: columnName, type: 'text', foreignKey: schema.columnToFkMap[columnName] };
    }
    return { name: columnName, type: 'text', isPrimary: colLower === 'id' };
  };

  // Detect JSON columns in results
  const jsonColumnMeta = useMemo(() => {
    if (results.length === 0) return {};
    const meta: Record<string, { isJson: boolean; keys: string[] }> = {};
    Object.keys(results[0]).forEach((col) => {
      let isJson = false;
      const keySet = new Set<string>();
      for (const row of results.slice(0, 50)) {
        const val = row[col];
        if (val !== null && typeof val === 'object') {
          isJson = true;
          if (!Array.isArray(val)) Object.keys(val).forEach((k) => keySet.add(k));
        } else if (typeof val === 'string' && (val.trim().startsWith('{') || val.trim().startsWith('['))) {
          try {
            const parsed = JSON.parse(val);
            if (parsed && typeof parsed === 'object') {
              isJson = true;
              if (!Array.isArray(parsed)) Object.keys(parsed).forEach((k) => keySet.add(k));
            }
          } catch {}
        }
      }
      if (isJson) meta[col] = { isJson: true, keys: Array.from(keySet) };
    });
    return meta;
  }, [results]);

  const displayColumns = useMemo<DisplayColumn[]>(() => {
    if (results.length === 0) return [];
    const cols: DisplayColumn[] = [];
    Object.keys(results[0]).forEach((col) => {
      cols.push({ id: col, baseCol: col, label: col, isVirtual: false });
      const unpackConfig = unpackedColumns[col];
      const colMeta = jsonColumnMeta[col];
      if (unpackConfig?.enabled && colMeta && colMeta.keys.length > 0) {
        const activeKeys =
          unpackConfig.selectedKeys && unpackConfig.selectedKeys.length > 0 ? unpackConfig.selectedKeys : colMeta.keys;
        activeKeys.forEach((k) => {
          const fieldMeta = fieldDictionary[k];
          cols.push({
            id: `${col}.${k}`,
            baseCol: col,
            subKey: k,
            rawKey: k,
            label: fieldMeta?.label || k,
            slug: fieldMeta?.name || k,
            isVirtual: true,
          });
        });
      }
    });
    return cols;
  }, [results, unpackedColumns, jsonColumnMeta, fieldDictionary]);

  const toggleUnpackColumn = (colName: string) => {
    setUnpackedColumns((prev) => {
      const current = prev[colName];
      const colMeta = jsonColumnMeta[colName];
      if (current?.enabled) {
        return { ...prev, [colName]: { ...current, enabled: false } };
      }
      return {
        ...prev,
        [colName]: { enabled: true, selectedKeys: current?.selectedKeys || colMeta?.keys || [] },
      };
    });
  };

  const toggleSubKey = (colName: string, subKey: string) => {
    setUnpackedColumns((prev) => {
      const current = prev[colName];
      const allKeys = jsonColumnMeta[colName]?.keys || [];
      const currentSelected = current?.selectedKeys || allKeys;
      const newSelected = currentSelected.includes(subKey)
        ? currentSelected.filter((k) => k !== subKey)
        : [...currentSelected, subKey];
      return { ...prev, [colName]: { enabled: true, selectedKeys: newSelected } };
    });
  };

  const handlePromoteToSql = (colName: string, path: string[], asAlias: string) => {
    const expr =
      path.length === 1
        ? `${colName}->>'${path[0]}'`
        : `${colName}->${path
            .slice(0, -1)
            .map((p) => `'${p}'`)
            .join('->')}->>'${path[path.length - 1]}'`;
    const cleanAlias = asAlias.replace(/[^a-zA-Z0-9_]/g, '_');
    const sqlFragment = `${expr} AS ${cleanAlias}`;
    if (sqlQuery.includes(expr)) {
      toast.info(`'${expr}' is already in your query`);
      return;
    }
    const fromMatch = sqlQuery.match(/\bFROM\b/i);
    if (fromMatch && fromMatch.index !== undefined) {
      const beforeFrom = sqlQuery.slice(0, fromMatch.index).trimEnd();
      const afterFrom = sqlQuery.slice(fromMatch.index);
      const separator = beforeFrom.endsWith(',') ? '\n  ' : ',\n  ';
      setSqlQuery(`${beforeFrom}${separator}${sqlFragment}\n${afterFrom}`);
      setQueryMode('sql');
      toast.success(`Added ${cleanAlias} to SELECT clause`);
    }
  };

  // Fixed: uses imperative SqlEditorHandle so clicking tables/columns/snippets actually inserts!
  const insertTextAtCursor = (text: string) => {
    if (queryMode !== 'sql') {
      setQueryMode('sql');
      setTimeout(() => sqlEditorRef.current?.insertAtCursor(text), 40);
      return;
    }
    sqlEditorRef.current?.insertAtCursor(text);
  };

  // Execute query via secure server-side parameter binding
  const handleRunQuery = async (overrideSql?: string) => {
    const queryToRun = typeof overrideSql === 'string' ? overrideSql : sqlQuery;
    if (!connectorId && !queryToRun.trim()) {
      toast.error('Please enter a query before running.');
      return;
    }

    setExecuting(true);
    setQueryError(null);
    setAdvisories([]);
    setCurrentPage(1);
    const startTime = Date.now();

    try {
      const activeToken = await getAuthToken();
      let res: Response;

      if (connectorId && queryId && !isDirty) {
        res = await fetch(`${API_BASE_URL}/api/saved-queries/${queryId}/execute`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`,
            'x-tenant-id': tenantId,
          },
          body: JSON.stringify({ parameters: testParamValues, skipCache: true }),
        });
      } else if (connectorId) {
        res = await fetch(`${API_BASE_URL}/api/saved-queries/test-connector`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`,
            'x-tenant-id': tenantId,
          },
          body: JSON.stringify({
            connectorId,
            connectorEndpoint,
            parameters: testParamValues,
          }),
        });
      } else {
        res = await fetch(`${API_BASE_URL}/api/query-explorer/query`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`,
            'x-tenant-id': tenantId,
          },
          body: JSON.stringify({
            query: queryToRun,
            parameters: testParamValues,
            parameterDefs: parameters,
          }),
        });
      }

      const data = await res.json();
      const duration = Number(data.durationMs || Date.now() - startTime);
      setDurationMs(duration);

      if (!res.ok) {
        throw new Error(data.error || 'Query execution failed.');
      }

      const rows = Array.isArray(data.rows) ? data.rows : [];
      setResults(rows);
      setRowCount(rows.length);
      setTruncated(Boolean(data.truncated));
      setAdvisories(Array.isArray(data.advisories) ? data.advisories : []);
      setHasExecuted(true);
      setBottomTab('results');

      // Append to local execution history immediately
      setExecutionHistory((prev) =>
        [
          {
            id: `run_${Date.now()}`,
            executedAt: new Date().toISOString(),
            durationMs: duration,
            rowCount: rows.length,
            status: 'success' as const,
            actorEmail: user?.email || 'You',
          },
          ...prev,
        ].slice(0, 20)
      );

      if (rows.length === 0) {
        toast.info(`Completed in ${duration}ms (0 records returned)`);
      } else {
        toast.success(`Returned ${rows.length} records in ${duration}ms`);
      }

      // Auto-populate output columnsConfig
      if (rows.length > 0) {
        const detectedKeys = Object.keys(rows[0]);
        setColumnsConfig((prev) => {
          const existingMap = new Map(prev.map((c) => [c.name, c]));
          return detectedKeys.map((k) => {
            if (existingMap.has(k)) return existingMap.get(k)!;
            let guessedType: ColumnDisplayType = 'text';
            const sampleVal = rows[0][k];
            if (typeof sampleVal === 'number') guessedType = 'number';
            else if (typeof sampleVal === 'boolean') guessedType = 'boolean';
            else if (sampleVal !== null && typeof sampleVal === 'object') guessedType = 'json';
            else if (k.toLowerCase().includes('date') || k.toLowerCase().includes('created') || k.toLowerCase().includes('updated'))
              guessedType = 'date';
            else if (k.toLowerCase().includes('status') || k.toLowerCase().includes('priority'))
              guessedType = 'badge';
            return {
              name: k,
              label: k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
              type: guessedType,
              visible: true,
            };
          });
        });
      }
    } catch (err: any) {
      setQueryError(err.message || 'An error occurred while running the query.');
      setBottomTab('results');
      toast.error(err.message || 'Query failed');
    } finally {
      setExecuting(false);
    }
  };

  // Keyboard shortcut Cmd/Ctrl + Enter
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handleRunQuery();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sqlQuery, testParamValues, parameters, connectorId, connectorEndpoint]);

  // Listen for 1-click "Apply to Queries Studio" events from the unified AI Copilot
  useEffect(() => {
    const handleApplyAiProposal = (evt: Event) => {
      const detail = (evt as CustomEvent).detail || {};
      if (detail.sql && typeof detail.sql === 'string') {
        setQueryMode('sql');
        setSqlQuery(detail.sql);
      }
      if (detail.name && typeof detail.name === 'string') {
        setName(detail.name);
      }
      if (detail.description && typeof detail.description === 'string') {
        setDescription(detail.description);
      }
      if (Array.isArray(detail.parameters)) {
        const normalized: QueryParameter[] = detail.parameters.map((p: any, idx: number) => ({
          id: p.id || `param_${Date.now()}_${idx}`,
          name: String(p.name || `param_${idx + 1}`).replace(/[^a-zA-Z0-9_]/g, ''),
          label: String(p.label || p.name || `Parameter ${idx + 1}`),
          type: p.type || 'string',
          defaultValue: p.defaultValue ?? '',
          required: Boolean(p.required),
        }));
        setParameters(normalized);
        setTestParamValues((prev) => {
          const next = { ...prev };
          normalized.forEach((p) => {
            if (next[p.name] === undefined) next[p.name] = p.defaultValue ?? '';
          });
          return next;
        });
      }
      toast.success(detail.summary ? `Applied AI update: ${detail.summary}` : 'Applied SQL proposal to editor');
    };
    window.addEventListener('aurora:apply_query_changes', handleApplyAiProposal);
    return () => window.removeEventListener('aurora:apply_query_changes', handleApplyAiProposal);
  }, []);

  const detailsGuard = useArtifactDetailsGuard('Query', name);

  // Save Query
  const handleSave = async (publishStatus?: QueryStatus, override?: StudioArtifactDetailsValues) => {
    if (!override) {
      const ok = detailsGuard.ensureNamed(publishStatus === 'PUBLISHED' ? 'publishing' : 'saving', (vals) => {
        void handleSave(publishStatus, vals);
      });
      if (!ok) return;
    }
    const effectiveName = (override?.name ?? name).trim();
    const effectiveDescription = (override?.description ?? description).trim();
    if (!effectiveName) {
      toast.error('Please enter a query name.');
      return;
    }

    setIsSaving(true);
    const targetStatus = publishStatus || status;

    const mergedSearchConfig = {
      ...initialSearchCfg,
      queryMode,
      visualConfig: queryMode === 'visual' ? visualConfig : initialSearchCfg.visualConfig || null,
      connectorId: connectorId || null,
      connectorEndpoint: connectorId ? connectorEndpoint : null,
      ...(isSearchEnabled
        ? {
            defaultLayout: 'table',
            pageSize: 25,
            allowExport: true,
            allowPersonalPresets: true,
            enableInstantSearch: true,
            exposedControls: parameters.map((p) => ({
              id: p.id,
              parameterName: p.name,
              fieldKey: p.name,
              label: p.label || p.name,
              controlType: p.type === 'user_id' ? 'user' : p.type === 'date_range' ? 'date_preset' : 'text',
              defaultValue: p.defaultValue,
            })),
          }
        : {}),
    };

    const payload: Partial<SavedQueryEntity> = {
      id: queryId || undefined,
      tenantId,
      name: effectiveName,
      description: effectiveDescription,
      category,
      tags,
      iconName,
      sql: sqlQuery,
      parameters,
      columnsConfig,
      status: targetStatus,
      cacheTtlSeconds: cacheTtl,
      isSearchEnabled,
      allowedRoleIds,
      searchConfig: mergedSearchConfig,
    };

    try {
      if (draftMode) {
        const draftSaved = { ...payload, id: queryId || `query_${Date.now()}` } as SavedQueryEntity;
        baselineSnapshotRef.current = serializedQueryState;
        setIsDirty(false);
        toast.success(`Query "${draftSaved.name}" updated in Solution draft.`);
        onSaveSuccess?.(draftSaved);
        onClose();
        return;
      }

      const activeToken = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/saved-queries`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`,
          'x-tenant-id': tenantId,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to save query');
      }

      const savedData: SavedQueryEntity = await res.json();
      setQueryId(savedData.id);
      setStatus(savedData.status);
      if (Array.isArray(savedData.searchConfig?.versions)) {
        setVersions(savedData.searchConfig!.versions);
      }
      baselineSnapshotRef.current = serializedQueryState;
      setIsDirty(false);
      toast.success(targetStatus === 'PUBLISHED' ? 'Query published successfully' : 'Draft saved');
      onSaveSuccess?.(savedData);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save query');
    } finally {
      setIsSaving(false);
    }
  };

  // Load Dependencies ("Where Used")
  const handleOpenWhereUsed = async () => {
    setIsDepDrawerOpen(true);
    if (!queryId || draftMode) {
      setDependencies([]);
      return;
    }
    try {
      const activeToken = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/saved-queries/${queryId}/dependencies`, {
        headers: { Authorization: `Bearer ${activeToken}`, 'x-tenant-id': tenantId },
      });
      if (res.ok) {
        const data = await res.json();
        setDependencies(Array.isArray(data.dependencies) ? data.dependencies : []);
      }
    } catch {
      setDependencies([]);
    }
  };

  // Restore Version
  const handleRestoreVersion = async (v: QueryVersionSnapshot) => {
    if (!queryId) return;
    setIsRestoringVersion(true);
    try {
      const activeToken = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/saved-queries/${queryId}/versions/${v.id}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${activeToken}`, 'x-tenant-id': tenantId },
      });
      if (!res.ok) throw new Error('Failed to restore version');
      setSqlQuery(v.sql);
      if (Array.isArray(v.parameters)) setParameters(v.parameters);
      if (Array.isArray(v.columnsConfig)) setColumnsConfig(v.columnsConfig);
      if (v.queryMode) setQueryMode(v.queryMode);
      if (v.visualConfig) setVisualConfig(v.visualConfig);
      setIsVersionsModalOpen(false);
      toast.success(`Restored version ${v.tag}`);
    } catch (err: any) {
      toast.error(err.message || 'Could not restore version');
    } finally {
      setIsRestoringVersion(false);
    }
  };

  // Save current SQL as reusable snippet
  const handleSaveAsSnippet = async () => {
    if (!sqlQuery.trim()) return;
    const snippetName = window.prompt('Name for this reusable SQL snippet:', `${name} snippet`);
    if (!snippetName || !snippetName.trim()) return;
    try {
      const activeToken = await getAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/saved-queries/snippets`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`,
          'x-tenant-id': tenantId,
        },
        body: JSON.stringify({ name: snippetName.trim(), sql: sqlQuery.trim() }),
      });
      if (!res.ok) throw new Error('Failed to save snippet');
      const created = await res.json();
      setSnippets((prev) => [created, ...prev]);
      toast.success(`Saved snippet "${created.name}"`);
    } catch (err: any) {
      toast.error(err.message || 'Could not save snippet');
    }
  };

  // Fixed JSON-safe CSV & JSON Export
  const exportToCSV = () => {
    if (!results.length) return;
    const headers = Object.keys(results[0]);
    const csvRows = [
      headers.join(','),
      ...results.map((row) =>
        headers
          .map((h) => {
            const val = row[h];
            if (val === null || val === undefined) return '';
            const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
            return `"${str.replace(/"/g, '""')}"`;
          })
          .join(',')
      ),
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported results to CSV');
  };

  const exportToJSON = () => {
    if (!results.length) return;
    const blob = new Blob([JSON.stringify(results, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported results to JSON');
  };

  // Parameter helpers
  const handleAddParameter = () => {
    const newParam: QueryParameter = {
      id: `param_${Date.now()}`,
      name: `param_${parameters.length + 1}`,
      label: `Parameter ${parameters.length + 1}`,
      type: 'string',
      defaultValue: '',
      required: false,
    };
    setParameters((prev) => [...prev, newParam]);
    setTestParamValues((prev) => ({ ...prev, [newParam.name]: '' }));
    setLeftTab('params');
    toast.info(`Added :${newParam.name}`);
  };

  const handleAddTag = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && newTagInput.trim()) {
      e.preventDefault();
      if (!tags.includes(newTagInput.trim())) {
        setTags([...tags, newTagInput.trim()]);
      }
      setNewTagInput('');
    }
  };

  // Bottom pane resize
  const handleStartBottomResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = bottomPaneHeight;
    const onMove = (moveEvent: MouseEvent) => {
      setBottomPaneHeight(Math.max(140, Math.min(window.innerHeight - 220, startHeight - (moveEvent.clientY - startY))));
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  // Open referencing record table
  const handleOpenTableFromReference = (targetTable: string, targetColumn: string, value: string | number) => {
    const isCustom = schema.customModules.some((m) => m.name === targetTable);
    const safeTable = targetTable.includes(' ') || isCustom ? `"${targetTable}"` : targetTable;
    const newSql = `SELECT * FROM ${safeTable} WHERE "${targetColumn}" = '${String(value).replace(/'/g, "''")}' LIMIT 50;`;
    setQueryMode('sql');
    setSqlQuery(newSql);
    setBottomTab('results');
    handleRunQuery(newSql);
  };

  // Unified AI Copilot Context Payload
  const aiEntityContext = useMemo<StudioAIContextPayload>(
    () => ({
      domain: 'query',
      id: queryId || 'new-query',
      title: name || 'Untitled Query',
      status,
      activeTab: queryMode,
      keyAttributes: {
        sql: sqlQuery,
        parameters,
        columnsCount: columnsConfig.length,
        lastError: queryError,
        availableModules: schema.customModules.map((m) => m.displayName || m.name).slice(0, 25),
        availableTables: schema.physicalTables.map((t) => t.name).slice(0, 30),
        parameterSyntax: 'Use PostgreSQL colon parameters like :status or :tenantId',
      },
    }),
    [queryId, name, status, queryMode, sqlQuery, parameters, columnsConfig.length, queryError, schema]
  );

  // Split physical tables into People & Organisations vs Platform Tables
  const { peopleOrgTables, otherPlatformTables } = useMemo(() => {
    const q = schemaSearch.trim().toLowerCase();
    const filterTable = (t: TableSchema) =>
      !q || t.name.toLowerCase().includes(q) || t.columns.some((c) => c.name.toLowerCase().includes(q));
    return {
      peopleOrgTables: schema.physicalTables.filter((t) => PEOPLE_ORG_TABLES.has(t.name) && filterTable(t)),
      otherPlatformTables: schema.physicalTables.filter((t) => !PEOPLE_ORG_TABLES.has(t.name) && filterTable(t)),
    };
  }, [schema.physicalTables, schemaSearch]);

  const filteredCustomModules = useMemo(() => {
    const q = schemaSearch.trim().toLowerCase();
    return schema.customModules.filter(
      (m) =>
        !q ||
        (m.displayName || m.name).toLowerCase().includes(q) ||
        m.columns.some((c) => c.name.toLowerCase().includes(q) || (c.label && c.label.toLowerCase().includes(q)))
    );
  }, [schema.customModules, schemaSearch]);

  // Pagination for Results Table
  const totalPages = Math.max(1, Math.ceil(results.length / rowsPerPage));
  const paginatedResults = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return results.slice(start, start + rowsPerPage);
  }, [results, currentPage]);

  const HeaderIconComp = (iconName && (LucideIcons as any)[iconName]) || Database;
  const latestVersionTag = versions[0]?.tag || 'v1';

  const { isVisible, triggerExit, handleExitComplete } = useBuilderExit(onClose);
  const requestClose = () => {
    if (isDirty) setShowUnsavedConfirm(true);
    else if (draftMode) onClose();
    else triggerExit(onClose);
  };

  const renderSchemaTableItem = (table: TableSchema, isModule: boolean) => {
    const key = `${isModule ? 'mod' : 'tbl'}-${table.name}`;
    const isExpanded = Boolean(expandedTables[key]) || Boolean(schemaSearch.trim());
    const insertIdent = isModule ? `"${table.displayName || table.name}"` : table.name;

    return (
      <div key={key} className="space-y-0.5">
        <div className="flex items-center gap-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 group px-1.5 py-1">
          <button
            type="button"
            onClick={() => setExpandedTables((prev) => ({ ...prev, [key]: !prev[key] }))}
            className="p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
          >
            {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>
          <button
            type="button"
            onClick={() => insertTextAtCursor(insertIdent)}
            className="flex-1 flex items-center justify-between text-left min-w-0 cursor-pointer"
            title={`Click to insert ${insertIdent} at cursor`}
          >
            <span
              className={cn(
                'text-xs font-medium truncate',
                isModule ? 'text-purple-700 dark:text-purple-300' : 'text-indigo-700 dark:text-indigo-300 font-mono'
              )}
            >
              {table.displayName || table.name}
            </span>
            <span className="text-[10px] text-zinc-400 dark:text-zinc-500 ml-1 shrink-0">{table.columns.length}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const previewSql = `SELECT * FROM ${insertIdent} LIMIT 50;`;
              setQueryMode('sql');
              setSqlQuery(previewSql);
              handleRunQuery(previewSql);
            }}
            className="opacity-0 group-hover:opacity-100 p-1 rounded text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-opacity cursor-pointer"
            title="Preview 50 rows"
          >
            <Play size={10} className="fill-current" />
          </button>
        </div>

        {isExpanded && (
          <div className="pl-5 space-y-0.5 pb-1">
            {table.columns.map((col) => (
              <button
                key={col.name}
                type="button"
                onClick={() => insertTextAtCursor(col.name)}
                className="w-full flex items-center justify-between px-2 py-0.5 rounded text-[11px] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 cursor-pointer"
                title={`Insert ${col.name}`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {col.isPrimary && <KeyIcon size={10} className="text-amber-500 shrink-0" />}
                  <span className="font-mono truncate">{col.name}</span>
                </div>
                <span className="text-[9px] text-zinc-400 dark:text-zinc-500 uppercase font-mono shrink-0">
                  {col.type}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  const lifecycle = useStudioLifecycle({
    studioType: 'query',
    artifactId: initialQuery?.id || null,
    artifactName: name || 'Untitled Query',
    isDirty,
    readOnly: draftMode,
    getSnapshot: () => ({
      name,
      description,
      sql: sqlQuery,
      visualConfig,
      parameters,
    }),
    onApplySnapshot: (snap: any) => {
      if (!snap) return;
      if (snap.name) setName(snap.name);
      if (snap.description !== undefined) setDescription(snap.description);
      if (typeof snap.sql === 'string') setSqlQuery(snap.sql);
      if (snap.visualConfig) setVisualConfig(snap.visualConfig);
      if (Array.isArray(snap.parameters)) setParameters(snap.parameters);
    },
    onPersistDraft: async () => {
      await handleSave('DRAFT');
    },
  });

  const studioContent = (
    <div className="flex flex-col w-full h-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden font-sans selection:bg-indigo-500/20 selection:text-indigo-700 dark:selection:text-indigo-200">
      {/* Module Studio-Aligned Top Bar */}
      <BuilderTopBar
        compact={draftMode}
        builderName={draftMode ? '' : 'Queries Studio'}
        lifecycle={draftMode ? undefined : lifecycle}
        builderIconNode={
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsIconPickerOpen((v) => !v)}
              className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
              title="Change query icon"
            >
              <HeaderIconComp size={15} />
            </button>
            {isIconPickerOpen && (
              <div className="absolute left-0 mt-1.5 w-60 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl p-2 z-50 grid grid-cols-6 gap-1">
                {QUERY_ICON_CHOICES.map((ic) => {
                  const IcComp = (LucideIcons as any)[ic];
                  if (!IcComp) return null;
                  return (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => {
                        setIconName(ic);
                        setIsIconPickerOpen(false);
                      }}
                      title={ic}
                      className={cn(
                        'w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors',
                        iconName === ic
                          ? 'bg-indigo-600 text-white'
                          : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      )}
                    >
                      <IcComp size={15} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        }
        onClose={draftMode ? undefined : requestClose}
        isDirty={isDirty}
        artifactDetails={{
          artifactType: 'Query',
          name,
          description,
          placeholder: 'Untitled Query',
          promptOnLaunch: !initialQuery?.id && !draftMode,
          onCancelCreate: () => triggerExit(onClose),
          onUpdate: ({ name: nextName, description: nextDesc }) => {
            setName(nextName);
            setDescription(nextDesc);
          },
          externalOpen: detailsGuard.isGuardOpen,
          externalPromptMessage: detailsGuard.guardPromptMessage,
          onExternalConfirm: detailsGuard.handleGuardConfirm,
          onExternalClose: detailsGuard.handleGuardClose,
        }}
        leftExtra={
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={cn(
                'px-2 py-0.5 text-[10px] font-semibold rounded-full border uppercase tracking-wider',
                status === 'PUBLISHED'
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30'
              )}
            >
              {status === 'PUBLISHED' ? 'Published' : 'Draft'}
            </span>
            {!draftMode && queryId && (
              <button
                type="button"
                onClick={() => setIsVersionsModalOpen(true)}
                className="hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="View version history"
              >
                <History size={11} />
                <span>{latestVersionTag}</span>
              </button>
            )}
          </div>
        }
        center={
          !connectorId ? (
            <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => setQueryMode('visual')}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer',
                  queryMode === 'visual'
                    ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                )}
              >
                <LayoutGrid size={12} />
                <span>Visual</span>
              </button>
              <button
                type="button"
                onClick={() => setQueryMode('sql')}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer',
                  queryMode === 'sql'
                    ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                )}
              >
                <Code size={12} />
                <span>SQL</span>
              </button>
            </div>
          ) : undefined
        }
        right={
          <>
            <button
              type="button"
              onClick={() => handleRunQuery()}
              disabled={executing}
              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              {executing ? <AuroraSpinner size={13} /> : <Play size={13} className="fill-current" />}
              <span>{executing ? 'Running...' : 'Run'}</span>
              <span className="hidden xl:inline-block text-[10px] px-1 py-0.5 rounded bg-white/80 dark:bg-zinc-900/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/20">
                ⌘↵
              </span>
            </button>

            {!draftMode && queryId && (
              <button
                type="button"
                onClick={handleOpenWhereUsed}
                className="h-8 hidden lg:inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="View where this query is used across Aurora"
              >
                <Link2 size={13} />
                <span className="hidden 2xl:inline">Where Used</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsAICopilotOpen((v) => !v)}
              className={cn(
                'h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                isAICopilotOpen
                  ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              )}
              title="Open AI Assistant"
            >
              <Sparkles size={14} className="text-indigo-500" />
              <span className="hidden xl:inline">AI</span>
            </button>

            {!draftMode && (
              <button
                type="button"
                onClick={() => handleSave('DRAFT')}
                disabled={isSaving || !isDirty}
                className="h-8 hidden sm:inline-flex items-center px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
              >
                Save Draft
              </button>
            )}
          </>
        }
        onSave={() => handleSave(draftMode ? 'DRAFT' : 'PUBLISHED')}
        isSaving={isSaving}
      />

      {/* Main Workspace Area + Docked AI Copilot Drawer */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* Left Sidebar */}
        <aside className="w-80 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col shrink-0">
          <div className="h-11 flex items-center border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 px-1.5 gap-0.5 shrink-0">
            {[
              { id: 'schema', label: 'Data', icon: Database },
              { id: 'params', label: 'Parameters', icon: Sliders, count: parameters.length },
              { id: 'settings', label: 'Settings', icon: Tag },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLeftTab(t.id as any)}
                  className={cn(
                    'flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer',
                    leftTab === t.id
                      ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-2xs font-semibold'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  )}
                >
                  <Icon size={13} />
                  <span>{t.label}</span>
                  {typeof t.count === 'number' && t.count > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-indigo-500 text-[9px] font-bold text-white">
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {/* 1. DATA SOURCES & SNIPPETS TAB */}
            {leftTab === 'schema' && (
              <div className="space-y-3">
                <div className="relative">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={schemaSearch}
                    onChange={(e) => setSchemaSearch(e.target.value)}
                    placeholder="Search modules, tables, fields..."
                    className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-8 pr-7 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-indigo-500"
                  />
                  {schemaSearch && (
                    <button
                      type="button"
                      onClick={() => setSchemaSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {schemaLoading ? (
                  <div className="flex items-center justify-center py-8 text-zinc-500 text-xs gap-2">
                    <AuroraSpinner size={14} />
                    <span>Loading workspace data...</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {/* Workspace Modules */}
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setExpandedGroups((p) => ({ ...p, modules: !p.modules }))}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold bg-zinc-50/70 dark:bg-zinc-950/40 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          {expandedGroups.modules ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          <Layers size={13} className="text-purple-600 dark:text-purple-400" />
                          <span>Modules ({filteredCustomModules.length})</span>
                        </span>
                      </button>
                      {expandedGroups.modules && (
                        <div className="p-1.5 space-y-0.5 border-t border-zinc-200 dark:border-zinc-800">
                          {filteredCustomModules.length === 0 ? (
                            <p className="text-[11px] text-zinc-400 px-2 py-2">No modules found.</p>
                          ) : (
                            filteredCustomModules.map((m) => renderSchemaTableItem(m, true))
                          )}
                        </div>
                      )}
                    </div>

                    {/* People & Organisations */}
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setExpandedGroups((p) => ({ ...p, people: !p.people }))}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold bg-zinc-50/70 dark:bg-zinc-950/40 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          {expandedGroups.people ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          <Users size={13} className="text-emerald-600 dark:text-emerald-400" />
                          <span>People &amp; Organisations ({peopleOrgTables.length})</span>
                        </span>
                      </button>
                      {expandedGroups.people && (
                        <div className="p-1.5 space-y-0.5 border-t border-zinc-200 dark:border-zinc-800">
                          {peopleOrgTables.map((t) => renderSchemaTableItem(t, false))}
                        </div>
                      )}
                    </div>

                    {/* Platform Tables */}
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setExpandedGroups((p) => ({ ...p, platform: !p.platform }))}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold bg-zinc-50/70 dark:bg-zinc-950/40 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          {expandedGroups.platform ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          <TableIcon size={13} className="text-indigo-600 dark:text-indigo-400" />
                          <span>Platform Tables ({otherPlatformTables.length})</span>
                        </span>
                      </button>
                      {expandedGroups.platform && (
                        <div className="p-1.5 space-y-0.5 border-t border-zinc-200 dark:border-zinc-800 max-h-72 overflow-y-auto">
                          {otherPlatformTables.map((t) => renderSchemaTableItem(t, false))}
                        </div>
                      )}
                    </div>

                    {/* Reusable SQL Snippets */}
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setExpandedGroups((p) => ({ ...p, snippets: !p.snippets }))}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold bg-zinc-50/70 dark:bg-zinc-950/40 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          {expandedGroups.snippets ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          <BookmarkPlus size={13} className="text-amber-600 dark:text-amber-400" />
                          <span>SQL Snippets ({snippets.length})</span>
                        </span>
                      </button>
                      {expandedGroups.snippets && (
                        <div className="p-2 space-y-1.5 border-t border-zinc-200 dark:border-zinc-800">
                          {snippets.length === 0 ? (
                            <p className="text-[11px] text-zinc-400 px-1">
                              Save reusable SQL fragments from the editor toolbar.
                            </p>
                          ) : (
                            snippets.map((sn) => (
                              <button
                                key={sn.id}
                                type="button"
                                onClick={() => insertTextAtCursor(sn.sql)}
                                className="w-full text-left p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer"
                                title="Click to insert snippet at cursor"
                              >
                                <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                                  {sn.name}
                                </div>
                                <div className="text-[10px] font-mono text-zinc-400 truncate mt-0.5">{sn.sql}</div>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2. PARAMETERS TAB */}
            {leftTab === 'params' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    Parameters
                  </span>
                  <button
                    type="button"
                    onClick={handleAddParameter}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-xs font-medium cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>Add Parameter</span>
                  </button>
                </div>

                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Use <code className="text-indigo-600 dark:text-indigo-300 bg-zinc-100 dark:bg-zinc-800 px-1 py-0.5 rounded">:variable_name</code> in your query to safely pass dynamic values at runtime.
                </p>

                {parameters.length === 0 ? (
                  <div className="text-center py-8 border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                    <Sliders size={18} className="mx-auto text-zinc-400 mb-2" />
                    <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">No parameters yet</p>
                    <p className="text-[11px] text-zinc-500 mt-1">
                      Add filters like status, date range, or current user.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {parameters.map((param) => (
                      <div
                        key={param.id}
                        className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-2 relative"
                      >
                        <button
                          type="button"
                          onClick={() => setParameters((prev) => prev.filter((p) => p.id !== param.id))}
                          className="absolute right-2.5 top-2.5 text-zinc-400 hover:text-rose-500 p-1 cursor-pointer"
                          title="Remove parameter"
                        >
                          <Trash2 size={12} />
                        </button>

                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-zinc-500">Variable Name</label>
                          <div className="flex items-center gap-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 h-7">
                            <span className="text-indigo-600 dark:text-indigo-400 font-mono text-xs font-bold">:</span>
                            <input
                              type="text"
                              value={param.name}
                              onChange={(e) => {
                                const newName = e.target.value.replace(/[^a-zA-Z0-9_]/g, '');
                                setParameters((prev) => prev.map((p) => (p.id === param.id ? { ...p, name: newName } : p)));
                              }}
                              className="bg-transparent text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none w-full"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-zinc-500">Display Label</label>
                            <input
                              type="text"
                              value={param.label}
                              onChange={(e) =>
                                setParameters((prev) =>
                                  prev.map((p) => (p.id === param.id ? { ...p, label: e.target.value } : p))
                                )
                              }
                              className="h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs w-full focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-medium text-zinc-500">Type</label>
                            <select
                              value={param.type}
                              onChange={(e) =>
                                setParameters((prev) =>
                                  prev.map((p) => (p.id === param.id ? { ...p, type: e.target.value as any } : p))
                                )
                              }
                              className="h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs w-full focus:outline-none focus:border-indigo-500"
                            >
                              <option value="string">Text</option>
                              <option value="number">Number</option>
                              <option value="boolean">Yes / No</option>
                              <option value="date">Date</option>
                              <option value="date_range">Date Range</option>
                              <option value="user_id">Current User</option>
                              <option value="module_record">Module Record ID</option>
                            </select>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-zinc-500">Default Value</label>
                          <input
                            type={param.type === 'number' ? 'number' : param.type === 'date' ? 'date' : 'text'}
                            value={param.defaultValue ?? ''}
                            onChange={(e) => {
                              const newDef = e.target.value;
                              setParameters((prev) =>
                                prev.map((p) => (p.id === param.id ? { ...p, defaultValue: newDef } : p))
                              );
                              setTestParamValues((prev) => ({ ...prev, [param.name]: newDef }));
                            }}
                            placeholder={param.type === 'user_id' ? 'Defaults to signed-in user' : 'Optional default'}
                            className="h-7 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 text-xs font-mono w-full focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 3. SETTINGS, CONNECTORS & ACCESS CONTROL TAB */}
            {leftTab === 'settings' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Description</label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                    placeholder="Explain what data this query returns and where it is used..."
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 text-xs focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 text-xs focus:outline-none focus:border-indigo-500"
                  >
                    <option value="General">General</option>
                    <option value="Sales & Revenue">Sales &amp; Revenue</option>
                    <option value="Customer Support">Customer Support</option>
                    <option value="Workforce">Workforce &amp; HR</option>
                    <option value="Operations">Operations</option>
                    <option value="Executive KPI">Executive KPI</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Data Connection</label>
                  <div className="flex items-center gap-1.5">
                    <Plug size={13} className="text-zinc-400 shrink-0" />
                    <select
                      value={connectorId}
                      onChange={(e) => setConnectorId(e.target.value)}
                      className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-2.5 text-xs focus:outline-none focus:border-indigo-500"
                    >
                      <option value="">Aurora Workspace (PostgreSQL)</option>
                      {availableConnectors.map((c) => (
                        <option key={c.id} value={c.id}>
                          Connector: {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Result Caching</label>
                  <select
                    value={cacheTtl}
                    onChange={(e) => setCacheTtl(Number(e.target.value))}
                    className="w-full h-9 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 text-xs focus:outline-none focus:border-indigo-500"
                  >
                    <option value={0}>Always fresh (No caching)</option>
                    <option value={60}>Cache for 1 minute</option>
                    <option value={300}>Cache for 5 minutes (Recommended for dashboards)</option>
                    <option value={1800}>Cache for 30 minutes</option>
                    <option value={3600}>Cache for 1 hour</option>
                  </select>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40">
                  <div>
                    <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200">Self-Service Search</p>
                    <p className="text-[11px] text-zinc-500">Expose in the Searches directory</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={isSearchEnabled}
                    onChange={(e) => setIsSearchEnabled(e.target.checked)}
                    className="rounded border-zinc-300 text-indigo-600 cursor-pointer"
                  />
                </div>

                {/* Role-Based Access */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Who Can Run This Query
                  </label>
                  <p className="text-[11px] text-zinc-500">
                    Leave empty to allow all workspace members, or restrict to specific roles.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {availableRoles.length === 0 ? (
                      <span className="text-[11px] text-zinc-400">All workspace members (default)</span>
                    ) : (
                      availableRoles.map((r) => {
                        const selected = allowedRoleIds.includes(r.id) || allowedRoleIds.includes(r.name);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() =>
                              setAllowedRoleIds((prev) =>
                                selected ? prev.filter((x) => x !== r.id && x !== r.name) : [...prev, r.name]
                              )
                            }
                            className={cn(
                              'px-2 py-1 rounded-lg text-[11px] border transition-colors cursor-pointer',
                              selected
                                ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300 font-medium'
                                : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                            )}
                          >
                            {r.name}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Tags</label>
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    {tags.map((t) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs flex items-center gap-1"
                      >
                        #{t}
                        <button
                          type="button"
                          onClick={() => setTags(tags.filter((item) => item !== t))}
                          className="hover:text-rose-500 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={newTagInput}
                    onChange={(e) => setNewTagInput(e.target.value)}
                    onKeyDown={handleAddTag}
                    placeholder="Type tag and press Enter..."
                    className="w-full h-8 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 text-xs focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Center Authoring + Results Area */}
        <main className="flex-1 flex flex-col overflow-hidden min-w-0 bg-zinc-50 dark:bg-zinc-950">
          {/* Unified Single 44px (h-11) Toolbar — aligns pixel-for-pixel with left sidebar tabs & AI Copilot */}
          <div className="h-11 px-4 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0 flex-1 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1.5 text-xs shrink-0">
                {connectorId ? (
                  <>
                    <Plug size={13} className="text-indigo-600 dark:text-indigo-400" />
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">Connector Query</span>
                  </>
                ) : queryMode === 'visual' ? (
                  <>
                    <LayoutGrid size={13} className="text-indigo-600 dark:text-indigo-400" />
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">Visual Builder</span>
                  </>
                ) : (
                  <>
                    <Code size={13} className="text-indigo-600 dark:text-indigo-400" />
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">SQL Editor</span>
                    {parameters.length === 0 && (
                      <span className="text-[11px] text-zinc-400 hidden md:inline">
                        · Autocomplete ready (Tab to insert)
                      </span>
                    )}
                  </>
                )}
              </div>

              {parameters.length > 0 && (
                <>
                  <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                      <Sliders size={11} className="text-indigo-500" />
                      <span>Params:</span>
                    </span>
                    {parameters.map((p) => (
                      <div
                        key={p.id}
                        className="h-6 flex items-center gap-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-md px-2 text-[11px] shrink-0"
                      >
                        <span className="font-mono text-zinc-500">:{p.name}=</span>
                        {p.type === 'boolean' ? (
                          <input
                            type="checkbox"
                            checked={Boolean(testParamValues[p.name])}
                            onChange={(e) => setTestParamValues((prev) => ({ ...prev, [p.name]: e.target.checked }))}
                          />
                        ) : p.type === 'user_id' ? (
                          <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                            {user?.email || 'Current User'}
                          </span>
                        ) : (
                          <input
                            type={p.type === 'number' ? 'number' : p.type === 'date' ? 'date' : 'text'}
                            value={testParamValues[p.name] ?? ''}
                            onChange={(e) => setTestParamValues((prev) => ({ ...prev, [p.name]: e.target.value }))}
                            placeholder={p.defaultValue || 'value'}
                            className="bg-transparent font-mono text-[11px] focus:outline-none w-20"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {!connectorId && queryMode === 'sql' && (
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSqlQuery((prev) => formatSql(prev));
                    toast.success('SQL formatted');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <Wand2 size={12} className="text-indigo-500" />
                  <span>Format</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveAsSnippet}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <BookmarkPlus size={12} />
                  <span>Save Snippet</span>
                </button>
              </div>
            )}
          </div>

          {/* Authoring Surface: External Connector, Visual Builder, or SQL Editor */}
          {connectorId ? (
            <div className="flex-1 p-6 overflow-y-auto">
              <div className="max-w-2xl mx-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Plug size={16} className="text-indigo-600 dark:text-indigo-400" />
                  <h3 className="text-sm font-semibold">External Connector Query</h3>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Specify the relative API path or endpoint to query through your connected service. Parameters like{' '}
                  <code className="font-mono">:status</code> will be safely URL-encoded.
                </p>
                <input
                  type="text"
                  value={connectorEndpoint}
                  onChange={(e) => setConnectorEndpoint(e.target.value)}
                  placeholder="/v1/orders?status=:status"
                  className="w-full h-10 px-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          ) : queryMode === 'visual' ? (
            <VisualQueryBuilder
              config={visualConfig}
              onChange={(nextCfg, compiledSql) => {
                setVisualConfig(nextCfg);
                setSqlQuery(compiledSql);
              }}
              customModules={schema.customModules}
              physicalTables={schema.physicalTables}
              onSwitchToSql={() => setQueryMode('sql')}
            />
          ) : (
            <div className="flex-1 flex flex-col min-h-[150px] relative">
              <div className="flex-1 relative flex overflow-hidden">
                <SqlEditor
                  ref={sqlEditorRef}
                  value={sqlQuery}
                  onChange={setSqlQuery}
                  parameters={parameters}
                  tables={schema.physicalTables}
                  customModules={schema.customModules}
                  onRun={() => handleRunQuery()}
                />
              </div>
            </div>
          )}

          {/* Resizer Handle */}
          <div
            onMouseDown={handleStartBottomResize}
            onDoubleClick={() => setBottomPaneHeight(300)}
            className="h-2 bg-zinc-100 dark:bg-zinc-950 border-y border-zinc-200 dark:border-zinc-800 hover:bg-indigo-500/20 transition-colors cursor-row-resize select-none shrink-0 flex items-center justify-center"
            title="Drag to resize output pane"
          >
            <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
          </div>

          {/* Bottom Output Dock */}
          <div
            style={{ height: bottomPaneHeight }}
            className="flex flex-col bg-white dark:bg-zinc-900 shrink-0 overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-1.5 bg-zinc-50/70 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800 text-xs shrink-0">
              <div className="flex items-center gap-1">
                {[
                  { id: 'results', label: `Results (${rowCount})`, icon: TableIcon },
                  { id: 'columns', label: `Columns (${columnsConfig.length})`, icon: ColumnsIcon },
                  { id: 'history', label: 'History', icon: History },
                  { id: 'security', label: 'Security & Access', icon: ShieldCheck },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setBottomTab(tab.id as any)}
                      className={cn(
                        'flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer',
                        bottomTab === tab.id
                          ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-2xs font-semibold'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                      )}
                    >
                      <Icon size={13} />
                      <span>{tab.label}</span>
                      {tab.id === 'results' && durationMs > 0 && (
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono">
                          {durationMs}ms
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                {results.length > 0 && bottomTab === 'results' && (
                  <>
                    <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setResultsViewMode('table')}
                        className={cn(
                          'px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer',
                          resultsViewMode === 'table'
                            ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                            : 'text-zinc-500'
                        )}
                      >
                        Table
                      </button>
                      <button
                        type="button"
                        onClick={() => setResultsViewMode('chart')}
                        className={cn(
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer',
                          resultsViewMode === 'chart'
                            ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-2xs'
                            : 'text-zinc-500'
                        )}
                      >
                        <BarChart3 size={11} />
                        <span>Chart</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={exportToCSV}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 text-[11px] text-zinc-700 dark:text-zinc-200 cursor-pointer"
                    >
                      <Download size={12} />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={exportToJSON}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-50 text-[11px] text-zinc-700 dark:text-zinc-200 cursor-pointer"
                    >
                      <FileJson size={12} />
                      <span>JSON</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setBottomPaneHeight((prev) => (prev < 420 ? 520 : 280))}
                  className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 rounded-lg cursor-pointer"
                  title={bottomPaneHeight < 420 ? 'Expand results' : 'Restore height'}
                >
                  {bottomPaneHeight < 420 ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
                </button>
              </div>
            </div>

            {/* Bottom Dock Content */}
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {bottomTab === 'results' && (
                <>
                  {advisories.length > 0 && !queryError && (
                    <div className="px-4 py-1.5 bg-amber-50 dark:bg-amber-500/10 border-b border-amber-200/70 dark:border-amber-500/20 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2 shrink-0">
                      <AlertTriangle size={12} />
                      <span>{advisories.join(' · ')}</span>
                    </div>
                  )}

                  {executing ? (
                    <div className="flex-1 flex items-center justify-center gap-2 text-xs text-zinc-500">
                      <AuroraSpinner size={16} />
                      <span>Running query...</span>
                    </div>
                  ) : queryError ? (
                    <div className="p-5 flex items-start justify-between gap-4 bg-rose-50/70 dark:bg-rose-500/10 m-4 rounded-xl border border-rose-200 dark:border-rose-500/30">
                      <div className="flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
                        <AlertTriangle size={16} className="text-rose-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold">Unable to run query</p>
                          <p className="mt-1 font-mono text-[11px]">{queryError}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsAICopilotOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium shrink-0 cursor-pointer"
                      >
                        <Sparkles size={12} />
                        <span>Fix with AI</span>
                      </button>
                    </div>
                  ) : !hasExecuted ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 text-xs gap-2">
                      <Play size={20} className="opacity-40" />
                      <span>Click Run (⌘↵) to preview live workspace results</span>
                    </div>
                  ) : results.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 text-xs gap-1">
                      <CheckCircle2 size={20} className="text-emerald-500 opacity-70" />
                      <span>Query succeeded — 0 records returned.</span>
                    </div>
                  ) : resultsViewMode === 'chart' ? (
                    <QueryQuickChart rows={results} />
                  ) : (
                    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                      <div className="flex-1 min-h-0 overflow-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="sticky top-0 bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 z-10">
                            <tr>
                              {displayColumns.map((col) => {
                                const colMeta = jsonColumnMeta[col.baseCol];
                                const isJson = !col.isVirtual && colMeta?.isJson;
                                const isUnpacked = unpackedColumns[col.baseCol]?.enabled;
                                const availableKeys = colMeta?.keys || [];
                                const meta = getColumnMeta(col.baseCol);

                                return (
                                  <th key={col.id} className="px-3.5 py-2 whitespace-nowrap font-mono text-[11px]">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="inline-flex items-center gap-1">
                                        {meta.isPrimary && <KeyIcon size={10} className="text-amber-500" />}
                                        {meta.foreignKey && <Link2 size={10} className="text-emerald-500" />}
                                        <span className={cn(col.isVirtual && 'text-indigo-600 dark:text-indigo-400')}>
                                          {col.label}
                                        </span>
                                      </span>
                                      {isJson && availableKeys.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => toggleUnpackColumn(col.baseCol)}
                                          className="px-1.5 py-0.5 rounded text-[10px] font-sans font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 cursor-pointer"
                                        >
                                          <Split size={9} className="inline mr-1" />
                                          {isUnpacked ? 'Collapse' : `Unpack (${availableKeys.length})`}
                                        </button>
                                      )}
                                      {col.isVirtual && col.subKey && (
                                        <button
                                          type="button"
                                          onClick={() => handlePromoteToSql(col.baseCol, [col.subKey!], col.slug || col.subKey!)}
                                          className="px-1 py-0.2 rounded text-[9px] bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 cursor-pointer"
                                          title="Add to SQL SELECT"
                                        >
                                          + SQL
                                        </button>
                                      )}
                                    </div>
                                  </th>
                                );
                              })}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                            {paginatedResults.map((row, rIdx) => (
                              <tr key={rIdx} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                                {displayColumns.map((col) => {
                                  if (col.isVirtual && col.subKey) {
                                    let rawVal = row[col.baseCol];
                                    if (typeof rawVal === 'string') {
                                      try {
                                        rawVal = JSON.parse(rawVal);
                                      } catch {}
                                    }
                                    const subVal = rawVal?.[col.subKey];
                                    return (
                                      <td
                                        key={col.id}
                                        className="px-3.5 py-2 whitespace-nowrap font-mono text-[11px] bg-indigo-50/20 dark:bg-indigo-950/10"
                                      >
                                        {subVal === null || subVal === undefined ? (
                                          <span className="text-zinc-400 italic">null</span>
                                        ) : typeof subVal === 'object' ? (
                                          <JsonCellRenderer
                                            value={subVal}
                                            columnName={`${col.baseCol}.${col.subKey}`}
                                            rowIndex={rIdx}
                                            fieldDictionary={fieldDictionary}
                                            onInspect={(c, v, idx) =>
                                              setInspectingJson({ isOpen: true, columnName: c, data: v, rowIndex: idx })
                                            }
                                          />
                                        ) : (
                                          String(subVal)
                                        )}
                                      </td>
                                    );
                                  }

                                  const val = row[col.baseCol];
                                  const isColJson = jsonColumnMeta[col.baseCol]?.isJson;
                                  const meta = getColumnMeta(col.baseCol);
                                  const isFk = !isColJson && val !== null && val !== undefined && typeof val !== 'object' && Boolean(meta.foreignKey);

                                  return (
                                    <td key={col.id} className="px-3.5 py-2 whitespace-nowrap font-mono text-[11px]">
                                      {val === null || val === undefined ? (
                                        <span className="text-zinc-400 italic">null</span>
                                      ) : isColJson || typeof val === 'object' ? (
                                        <JsonCellRenderer
                                          value={val}
                                          columnName={col.baseCol}
                                          rowIndex={rIdx}
                                          fieldDictionary={fieldDictionary}
                                          onInspect={(c, v, idx) =>
                                            setInspectingJson({ isOpen: true, columnName: c, data: v, rowIndex: idx })
                                          }
                                        />
                                      ) : (
                                        <div className="flex items-center gap-1.5">
                                          <span className="truncate max-w-[260px]" title={String(val)}>
                                            {String(val)}
                                          </span>
                                          {isFk && meta.foreignKey && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setPopoverState({
                                                  isOpen: true,
                                                  targetTable: meta.foreignKey!.targetTable,
                                                  targetColumn: meta.foreignKey!.targetColumn || 'id',
                                                  value: val,
                                                  anchorRect: e.currentTarget.getBoundingClientRect(),
                                                });
                                              }}
                                              className="p-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-indigo-600 cursor-pointer"
                                              title="View referenced record"
                                            >
                                              <ArrowRight size={10} />
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Pagination Footer */}
                      {results.length > rowsPerPage && (
                        <div className="px-4 py-1.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 flex items-center justify-between text-[11px] text-zinc-500 shrink-0">
                          <span>
                            Showing {(currentPage - 1) * rowsPerPage + 1}–{Math.min(currentPage * rowsPerPage, results.length)} of{' '}
                            {results.length} records{truncated ? ' (capped at 1,000)' : ''}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={currentPage <= 1}
                              onClick={() => setCurrentPage((p) => p - 1)}
                              className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
                            >
                              Prev
                            </button>
                            <span>
                              Page {currentPage} / {totalPages}
                            </span>
                            <button
                              type="button"
                              disabled={currentPage >= totalPages}
                              onClick={() => setCurrentPage((p) => p + 1)}
                              className="px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 disabled:opacity-40 cursor-pointer"
                            >
                              Next
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* OUTPUT COLUMNS TAB (Clean Table with Visible Toggle & Boolean Type) */}
              {bottomTab === 'columns' && (
                <div className="flex-1 min-h-0 overflow-auto p-4">
                  {columnsConfig.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-zinc-500 text-xs gap-2">
                      <ColumnsIcon size={20} className="opacity-40" />
                      <span>Run the query to automatically detect output columns</span>
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                      <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                        <tr>
                          <th className="px-3 py-2 w-16">Visible</th>
                          <th className="px-3 py-2">Source Column</th>
                          <th className="px-3 py-2">Display Label</th>
                          <th className="px-3 py-2">Format Type</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                        {columnsConfig.map((col, idx) => (
                          <tr key={col.name}>
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setColumnsConfig((prev) =>
                                    prev.map((c, i) => (i === idx ? { ...c, visible: !c.visible } : c))
                                  )
                                }
                                className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 cursor-pointer"
                                title={col.visible ? 'Hide column' : 'Show column'}
                              >
                                {col.visible ? <Eye size={14} className="text-indigo-600" /> : <EyeOff size={14} />}
                              </button>
                            </td>
                            <td className="px-3 py-2 font-mono text-indigo-600 dark:text-indigo-300 font-medium">
                              {col.name}
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="text"
                                value={col.label}
                                onChange={(e) =>
                                  setColumnsConfig((prev) =>
                                    prev.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c))
                                  )
                                }
                                className="h-7 px-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs w-48 focus:outline-none focus:border-indigo-500"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <select
                                value={col.type}
                                onChange={(e) =>
                                  setColumnsConfig((prev) =>
                                    prev.map((c, i) =>
                                      i === idx ? { ...c, type: e.target.value as ColumnDisplayType } : c
                                    )
                                  )
                                }
                                className="h-7 px-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
                              >
                                <option value="text">Text</option>
                                <option value="number">Number</option>
                                <option value="currency">Currency</option>
                                <option value="boolean">Yes / No (Boolean)</option>
                                <option value="date">Date / Time</option>
                                <option value="badge">Status Badge</option>
                                <option value="avatar">User</option>
                                <option value="link">Record Link</option>
                                <option value="json">JSON</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* EXECUTION HISTORY TAB */}
              {bottomTab === 'history' && (
                <div className="flex-1 min-h-0 overflow-auto p-4 space-y-2">
                  {executionHistory.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-zinc-500 text-xs gap-2">
                      <Clock size={20} className="opacity-40" />
                      <span>No recent runs recorded yet</span>
                    </div>
                  ) : (
                    executionHistory.map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <CheckCircle2 size={14} className="text-emerald-500" />
                          <span className="font-medium text-zinc-800 dark:text-zinc-200">
                            {h.rowCount} records returned
                          </span>
                          <span className="text-zinc-400">·</span>
                          <span className="font-mono text-[11px] text-zinc-500">{h.durationMs}ms</span>
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {h.actorEmail ? `${h.actorEmail} · ` : ''}
                          {new Date(h.executedAt).toLocaleString()}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* SECURITY & ACCESS TAB (Plain English) */}
              {bottomTab === 'security' && (
                <div className="flex-1 min-h-0 overflow-auto p-4 space-y-3 text-xs">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold">
                    <ShieldCheck size={16} />
                    <span>Workspace Isolation &amp; Read-Only Protection Active</span>
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl">
                    Every query runs in strict read-only mode scoped exclusively to{' '}
                    <strong>{tenant?.name || 'your workspace'}</strong>. Data modifications, credential tables, and
                    cross-workspace access are automatically blocked at the database layer.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowTechSecurity((v) => !v)}
                    className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    {showTechSecurity ? 'Hide technical details' : 'Show technical details'}
                  </button>
                  {showTechSecurity && (
                    <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] text-zinc-600 dark:text-zinc-400 space-y-1">
                      <div>Transaction Mode: SET TRANSACTION READ ONLY (10s timeout)</div>
                      <div>Parameter Binding: PostgreSQL positional $1..$n (server-side)</div>
                      <div>RLS Context: app.current_tenant_id = {tenantId}</div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </main>

        {/* Unified Docked AI Copilot Drawer */}
        <StudioAICopilotDrawer
          isOpen={isAICopilotOpen}
          onClose={() => setIsAICopilotOpen(false)}
          entityContext={aiEntityContext}
        />
      </div>

      {showUnsavedConfirm && (
        <UnsavedChangesModal
          isOpen={showUnsavedConfirm}
          entityName="query"
          isSaving={isSaving}
          onSaveAndExit={async () => {
            await handleSave();
            setIsDirty(false);
            setShowUnsavedConfirm(false);
            onClose();
          }}
          onDiscardAndExit={() => {
            setIsDirty(false);
            setShowUnsavedConfirm(false);
            onClose();
          }}
          onCancel={() => setShowUnsavedConfirm(false)}
        />
      )}

      {inspectingJson && (
        <JsonViewerModal
          isOpen={inspectingJson.isOpen}
          columnName={inspectingJson.columnName}
          data={inspectingJson.data}
          rowIndex={inspectingJson.rowIndex}
          fieldDictionary={fieldDictionary}
          onClose={() => setInspectingJson(null)}
          onPromoteToSql={(col, path, alias) => handlePromoteToSql(col, path, alias)}
        />
      )}

      <QueryVersionsModal
        isOpen={isVersionsModalOpen}
        onClose={() => setIsVersionsModalOpen(false)}
        queryName={name}
        versions={versions}
        currentSql={sqlQuery}
        onRestore={handleRestoreVersion}
        isRestoring={isRestoringVersion}
      />

      <DependencyDrawer
        isOpen={isDepDrawerOpen}
        onClose={() => setIsDepDrawerOpen(false)}
        entityName={name}
        entityType="Query"
        dependencies={dependencies}
      />

      <ReferencingRecordPopover
        isOpen={popoverState.isOpen}
        onClose={() => setPopoverState((prev) => ({ ...prev, isOpen: false }))}
        targetTable={popoverState.targetTable}
        targetColumn={popoverState.targetColumn}
        value={popoverState.value}
        anchorRect={popoverState.anchorRect}
        onOpenTable={handleOpenTableFromReference}
      />
    </div>
  );

  if (draftMode) return studioContent;

  return (
    <BuilderOverlayShell
      isOpen={isVisible}
      onBackdropClick={requestClose}
      onEscape={showUnsavedConfirm ? undefined : requestClose}
      onExitComplete={handleExitComplete}
      loaderLabel="Loading Queries Studio..."
      loaderIcon={Database}
    >
      {studioContent}
    </BuilderOverlayShell>
  );
};

export default QueryBuilder;
