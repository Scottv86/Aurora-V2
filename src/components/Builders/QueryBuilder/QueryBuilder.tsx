import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Database,
  Play,
  ArrowLeft,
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
  Info,
  Split,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, AuroraSpinner } from '../../UI/Primitives';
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
  QueryStatus 
} from '../../../types/queryBuilder';
import { SqlEditor } from './SqlEditor';
import { JsonViewerModal, FieldMetaInfo } from './JsonViewerModal';
import { JsonCellRenderer } from './JsonCellRenderer';
import { ReferencingRecordPopover } from '../../UI/ReferencingRecordPopover';
import { BuilderTopBar } from '../Common/BuilderTopBar';
import { BuilderOverlayShell, useBuilderExit } from '../Common/BuilderOverlayShell';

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

export const QueryBuilder: React.FC<QueryBuilderProps> = ({
  initialQuery,
  onClose,
  onSaveSuccess,
  draftMode = false,
  onDirtyChange
}) => {
  const { tenant, modules = [] } = usePlatform();
  const { session } = useAuth();
  const token = (import.meta as any).env.VITE_DEV_TOKEN || session?.access_token || localStorage.getItem('aurora_token') || 'dev-token';
  const tenantId = tenant?.id || 't1';

  // Metadata State
  const [queryId, setQueryId] = useState<string>(initialQuery?.id || '');
  const [name, setName] = useState<string>(initialQuery?.name || 'Untitled Query View');
  const [description, setDescription] = useState<string>(initialQuery?.description || '');
  const [category, setCategory] = useState<string>(initialQuery?.category || 'General');
  const [tags, setTags] = useState<string[]>(initialQuery?.tags || ['analytics']);
  const [newTagInput, setNewTagInput] = useState('');
  const [status, setStatus] = useState<QueryStatus>(initialQuery?.status || 'DRAFT');
  const [cacheTtl, setCacheTtl] = useState<number>(initialQuery?.cacheTtlSeconds || 0);
  const [isSearchEnabled, setIsSearchEnabled] = useState<boolean>((initialQuery as any)?.isSearchEnabled || false);
  const [isDirty, setIsDirty] = useState(false);
  // SQL & Mode State
  const [sqlQuery, setSqlQuery] = useState<string>(
    initialQuery?.sql || 
`-- Define your dataset query below. Use :param_name for dynamic variables.
SELECT 
  id,
  status,
  created_at,
  updated_at
FROM records
WHERE status = :status
ORDER BY created_at DESC
LIMIT 50;`
  );

  // Parameters State
  const [parameters, setParameters] = useState<QueryParameter[]>(
    initialQuery?.parameters?.length 
      ? initialQuery.parameters 
      : [
          {
            id: 'param_status',
            name: 'status',
            label: 'Record Status',
            type: 'string',
            defaultValue: 'active',
            required: true,
            description: 'Filter records by active/archived status'
          }
        ]
  );
  const [testParamValues, setTestParamValues] = useState<Record<string, any>>(() => {
    const initialValues: Record<string, any> = {};
    if (initialQuery?.parameters) {
      initialQuery.parameters.forEach(p => {
        initialValues[p.name] = p.defaultValue ?? '';
      });
    } else {
      initialValues['status'] = 'active';
    }
    return initialValues;
  });

  // Output Columns State
  const [columnsConfig, setColumnsConfig] = useState<QueryColumnConfig[]>(
    initialQuery?.columnsConfig || []
  );

  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);

  // Track query builder modifications via baseline snapshot comparison
  const serializedQueryState = useMemo(() => JSON.stringify({
    name, description, category, tags, sqlQuery, parameters, columnsConfig, cacheTtl
  }), [name, description, category, tags, sqlQuery, parameters, columnsConfig, cacheTtl]);
  const baselineQuerySnapshotRef = React.useRef<string | null>(null);
  const lastQueryIdRef = React.useRef<string | undefined>(initialQuery?.id);

  useEffect(() => {
    if (baselineQuerySnapshotRef.current === null || lastQueryIdRef.current !== initialQuery?.id) {
      baselineQuerySnapshotRef.current = serializedQueryState;
      lastQueryIdRef.current = initialQuery?.id;
      setIsDirty(false);
      return;
    }
    setIsDirty(serializedQueryState !== baselineQuerySnapshotRef.current);
  }, [serializedQueryState, initialQuery?.id]);

  // Schema state
  const [schema, setSchema] = useState<SchemaData>({ physicalTables: [], customModules: [] });
  const [schemaLoading, setSchemaLoading] = useState(true);
  const [schemaSearch, setSchemaSearch] = useState('');
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    'tables-folder': true,
    'modules-folder': true,
  });

  // Active Left / Bottom Tabs
  const [leftTab, setLeftTab] = useState<'schema' | 'params' | 'settings'>('schema');
  const [bottomTab, setBottomTab] = useState<'results' | 'columns' | 'explain'>('results');
  const [bottomPaneHeight, setBottomPaneHeight] = useState<number>(300);
  const [hasExecuted, setHasExecuted] = useState<boolean>(false);

  // Draggable Resizer for Bottom Results Pane
  const handleStartBottomResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = bottomPaneHeight;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaY = moveEvent.clientY - startY;
      const newHeight = Math.max(120, Math.min(window.innerHeight - 200, startHeight - deltaY));
      setBottomPaneHeight(newHeight);
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  // Execution State
  const [executing, setExecuting] = useState(false);
  const [results, setResults] = useState<any[]>([]);
  const [rowCount, setRowCount] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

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
    anchorRect: null
  });

  // Identify active table from SQL query
  const activeTable = useMemo(() => {
    const match = sqlQuery.match(/(?:from|into|update)\s+["']?([a-zA-Z0-9_]+)["']?/i);
    if (!match) return null;
    const tblName = match[1].toLowerCase();
    return schema.physicalTables.find(t => t.name.toLowerCase() === tblName) ||
           schema.customModules.find(m => m.name.toLowerCase() === tblName || m.name.toLowerCase().replace(/\s+/g, '_') === tblName) || null;
  }, [sqlQuery, schema]);

  // Helper to resolve column metadata, primary key, and foreign key relations
  const getColumnMeta = (columnName: string): ColumnSchema => {
    const colLower = columnName.toLowerCase();
    
    // 1. Check active table definitions
    if (activeTable) {
      const found = activeTable.columns.find(c => c.name.toLowerCase() === colLower);
      if (found) return found;
      if (activeTable.foreignKeys && activeTable.foreignKeys[columnName]) {
        return {
          name: columnName,
          type: 'text',
          foreignKey: activeTable.foreignKeys[columnName]
        };
      }
    }

    // 2. Check global foreignKeyMap by table.column
    if (activeTable && schema.foreignKeyMap) {
      const directFk = schema.foreignKeyMap[`${activeTable.name}.${columnName}`];
      if (directFk) {
        return {
          name: columnName,
          type: 'text',
          foreignKey: directFk
        };
      }
    }

    // 3. Check global columnToFkMap fallback (e.g. session_id -> antigravity_sessions)
    if (schema.columnToFkMap && schema.columnToFkMap[columnName]) {
      return {
        name: columnName,
        type: 'text',
        foreignKey: schema.columnToFkMap[columnName]
      };
    }

    // 4. Heuristic inference for columns ending in _id
    if (colLower.endsWith('_id') && colLower !== 'id') {
      const baseName = colLower.slice(0, -3);
      const candidateTable = schema.physicalTables.find(t => 
        t.name.toLowerCase() === baseName || 
        t.name.toLowerCase() === `${baseName}s` ||
        t.name.toLowerCase() === `antigravity_${baseName}s` ||
        t.name.toLowerCase().includes(baseName)
      );
      if (candidateTable) {
        return {
          name: columnName,
          type: 'text',
          foreignKey: { targetTable: candidateTable.name, targetColumn: 'id' }
        };
      }
    }

    return {
      name: columnName,
      type: 'text',
      isPrimary: colLower === 'id'
    };
  };

  // JSON Blobs & Column Unpacker State
  const [inspectingJson, setInspectingJson] = useState<{
    isOpen: boolean;
    columnName: string;
    data: any;
    rowIndex?: number;
  } | null>(null);

  const [unpackedColumns, setUnpackedColumns] = useState<Record<string, {
    enabled: boolean;
    selectedKeys?: string[];
  }>>({});
  const [activeUnpackDropdown, setActiveUnpackDropdown] = useState<string | null>(null);
  const [unpackSearchFilter, setUnpackSearchFilter] = useState('');

  // Comprehensive Field Dictionary that maps field IDs and names to Human Labels, Slugs, and Types
  const fieldDictionary = useMemo<Record<string, FieldMetaInfo>>(() => {
    const dict: Record<string, FieldMetaInfo> = {};

    // 1. Common system record fields
    const systemFields: FieldMetaInfo[] = [
      { id: 'id', label: 'Record ID', name: 'id', type: 'UUID' },
      { id: '_record_key', label: 'Record Key', name: 'record_key', type: 'TEXT' },
      { id: 'assigneeId', label: 'Assignee', name: 'assignee_id', type: 'USER' },
      { id: 'status', label: 'Status', name: 'status', type: 'BADGE' },
      { id: 'created_at', label: 'Created At', name: 'created_at', type: 'TIMESTAMP' },
      { id: 'updated_at', label: 'Updated At', name: 'updated_at', type: 'TIMESTAMP' },
      { id: 'module_id', label: 'Module ID', name: 'module_id', type: 'UUID' }
    ];
    systemFields.forEach(f => {
      dict[f.id] = f;
      if (f.name) dict[f.name] = f;
    });

    // 2. Extract fields from all tenant modules via usePlatform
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
            moduleName: mod.name
          };

          if (f.id) dict[f.id] = info;
          if (f.name) dict[f.name] = info;
        });
      });
    }

    // 3. Extract columns from schema.customModules (from /api/query-explorer/schema)
    if (schema.customModules && Array.isArray(schema.customModules)) {
      schema.customModules.forEach((mod: TableSchema) => {
        if (Array.isArray(mod.columns)) {
          mod.columns.forEach((col: ColumnSchema) => {
            if (!dict[col.name]) {
              dict[col.name] = {
                id: col.name,
                label: col.label || col.name,
                name: col.name,
                type: col.type,
                moduleName: mod.displayName || mod.name
              };
            }
          });
        }
      });
    }

    return dict;
  }, [modules, schema.customModules]);

  // Analyze results to discover which columns are JSON/JSONB blobs and what top-level keys they contain
  const jsonColumnMeta = useMemo(() => {
    if (results.length === 0) return {};
    const meta: Record<string, { isJson: boolean; keys: string[] }> = {};
    const baseCols = Object.keys(results[0]);

    baseCols.forEach(col => {
      let isJson = false;
      const keySet = new Set<string>();

      for (const row of results.slice(0, 100)) {
        const val = row[col];
        if (val !== null && typeof val === 'object') {
          isJson = true;
          if (!Array.isArray(val)) {
            Object.keys(val).forEach(k => keySet.add(k));
          }
        } else if (typeof val === 'string' && (val.trim().startsWith('{') || val.trim().startsWith('['))) {
          try {
            const parsed = JSON.parse(val);
            if (parsed && typeof parsed === 'object') {
              isJson = true;
              if (!Array.isArray(parsed)) {
                Object.keys(parsed).forEach(k => keySet.add(k));
              }
            }
          } catch {
            // not json
          }
        }
      }

      if (isJson) {
        meta[col] = { isJson: true, keys: Array.from(keySet) };
      }
    });

    return meta;
  }, [results]);

  // Computed columns including unpacked virtual columns
  const displayColumns = useMemo<DisplayColumn[]>(() => {
    if (results.length === 0) return [];
    const baseCols = Object.keys(results[0]);
    const cols: DisplayColumn[] = [];

    baseCols.forEach(col => {
      cols.push({
        id: col,
        baseCol: col,
        label: col,
        isVirtual: false
      });

      const unpackConfig = unpackedColumns[col];
      const colMeta = jsonColumnMeta[col];
      if (unpackConfig?.enabled && colMeta && colMeta.keys.length > 0) {
        const activeKeys: string[] = unpackConfig.selectedKeys && unpackConfig.selectedKeys.length > 0
          ? unpackConfig.selectedKeys
          : colMeta.keys;

        activeKeys.forEach((k: string) => {
          const fieldMeta = fieldDictionary[k];
          cols.push({
            id: `${col}.${k}`,
            baseCol: col,
            subKey: k,
            rawKey: k,
            label: fieldMeta?.label || k,
            slug: fieldMeta?.name || (fieldMeta?.label ? fieldMeta.label.toLowerCase().replace(/[^a-z0-9_]/g, '_') : k),
            isVirtual: true
          });
        });
      }
    });

    return cols;
  }, [results, unpackedColumns, jsonColumnMeta, fieldDictionary]);

  const toggleUnpackColumn = (colName: string) => {
    setUnpackedColumns(prev => {
      const current = prev[colName];
      const colMeta = jsonColumnMeta[colName];
      if (current?.enabled) {
        return {
          ...prev,
          [colName]: { ...current, enabled: false }
        };
      } else {
        return {
          ...prev,
          [colName]: {
            enabled: true,
            selectedKeys: current?.selectedKeys || (colMeta ? colMeta.keys : [])
          }
        };
      }
    });
  };

  const toggleSubKey = (colName: string, subKey: string) => {
    setUnpackedColumns(prev => {
      const current = prev[colName];
      const colMeta = jsonColumnMeta[colName];
      const allKeys = colMeta ? colMeta.keys : [];
      const currentSelected = current?.selectedKeys || allKeys;

      const newSelected = currentSelected.includes(subKey)
        ? currentSelected.filter((k: string) => k !== subKey)
        : [...currentSelected, subKey];

      return {
        ...prev,
        [colName]: {
          enabled: true,
          selectedKeys: newSelected
        }
      };
    });
  };

  // Promote a JSON path into the SQL SELECT statement
  const handlePromoteToSql = (colName: string, path: string[], asAlias: string) => {
    let expr = '';
    if (path.length === 1) {
      expr = `${colName}->>'${path[0]}'`;
    } else {
      const leading = path.slice(0, -1).map(p => `'${p}'`).join('->');
      const last = path[path.length - 1];
      expr = `${colName}->${leading}->>'${last}'`;
    }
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
      const updated = `${beforeFrom}${separator}${sqlFragment}\n${afterFrom}`;
      setSqlQuery(updated);
      toast.success(`Added ${sqlFragment} to SQL SELECT clause`);
    } else {
      setSqlQuery(prev => `${prev}\n-- Added column:\nSELECT ${sqlFragment}`);
      toast.success(`Added ${sqlFragment} to query`);
    }
  };

  // DOM Refs
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Load Database Schema
  useEffect(() => {
    const fetchSchema = async () => {
      try {
        setSchemaLoading(true);
        const { data: sessData } = await supabase.auth.getSession();
        const activeToken = sessData?.session?.access_token || token;
        const res = await fetch(`${API_BASE_URL}/api/query-explorer/schema`, {
          headers: {
            'Authorization': `Bearer ${activeToken}`,
            'x-tenant-id': tenantId
          }
        });
        if (res.ok) {
          const data = await res.json();
          setSchema({
            physicalTables: data.physicalTables || [],
            customModules: data.customModules || [],
            foreignKeyMap: data.foreignKeyMap || {},
            columnToFkMap: data.columnToFkMap || {}
          });
        }
      } catch (err) {
        console.error('Failed to load schema:', err);
      } finally {
        setSchemaLoading(false);
      }
    };

    fetchSchema();
  }, [token, tenant?.id]);

  // Open table from referenced record popover
  const handleOpenTableFromReference = (targetTable: string, targetColumn: string, value: string | number) => {
    const isCustom = schema.customModules.some(m => m.name === targetTable);
    const safeTableName = targetTable.includes(' ') || isCustom ? `"${targetTable}"` : targetTable;
    const newQuery = `SELECT * FROM ${safeTableName} WHERE "${targetColumn}" = '${value}' LIMIT 50;`;
    
    setSqlQuery(newQuery);
    setBottomTab('results');
    toast.success(`Loaded referencing record from public.${targetTable}`);

    handleRunQuery(newQuery);
  };

  // Insert column/table name at cursor
  const insertTextAtCursor = (text: string) => {
    if (!textareaRef.current) return;
    const start = textareaRef.current.selectionStart;
    const end = textareaRef.current.selectionEnd;
    const current = sqlQuery;
    const next = current.substring(0, start) + text + current.substring(end);
    setSqlQuery(next);
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(start + text.length, start + text.length);
      }
    }, 0);
  };

  // Interpolate Parameters for execution
  const buildExecutableQuery = () => {
    let executableSql = sqlQuery;

    // Automatically bind :tenantId if present in SQL
    executableSql = executableSql.replace(/:tenantId\b/g, `'${tenantId}'`);

    parameters.forEach(p => {
      const val = testParamValues[p.name] !== undefined ? testParamValues[p.name] : (p.defaultValue ?? '');
      const escapedName = p.name.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
      const regex = new RegExp(`:${escapedName}\\b`, 'g');
      if (p.type === 'number') {
        const numVal = Number(val) || 0;
        executableSql = executableSql.replace(regex, numVal.toString());
      } else if (p.type === 'boolean') {
        executableSql = executableSql.replace(regex, val ? 'true' : 'false');
      } else {
        // Escaped string literal or NULL if empty
        if (val === '' || val === null || val === undefined) {
          executableSql = executableSql.replace(regex, 'NULL');
        } else {
          const escaped = String(val).replace(/'/g, "''");
          executableSql = executableSql.replace(regex, `'${escaped}'`);
        }
      }
    });

    // Replace any remaining parameters like :foo that are in SQL but weren't defined in parameters
    executableSql = executableSql.replace(/:([a-zA-Z0-9_]+)\b/g, (_, paramKey) => {
      if (paramKey.toLowerCase() === 'tenantid') return `'${tenantId}'`;
      const val = testParamValues[paramKey];
      if (val !== undefined && val !== null && val !== '') {
        return `'${String(val).replace(/'/g, "''")}'`;
      }
      return 'NULL';
    });

    return executableSql;
  };

  // Run Test Query (supports optional query override)
  const handleRunQuery = async (overrideSql?: string | any) => {
    const explicitSql = typeof overrideSql === 'string' ? overrideSql : undefined;
    const queryToCheck = explicitSql || sqlQuery;
    if (!queryToCheck.trim()) {
      toast.error('SQL query cannot be empty');
      return;
    }

    setExecuting(true);
    setQueryError(null);
    const startTime = Date.now();

    try {
      const sqlToRun = explicitSql || buildExecutableQuery();
      const { data: sessData } = await supabase.auth.getSession();
      const activeToken = sessData?.session?.access_token || token;
      const res = await fetch(`${API_BASE_URL}/api/query-explorer/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${activeToken}`,
          'x-tenant-id': tenantId
        },
        body: JSON.stringify({ query: sqlToRun })
      });

      const data = await res.json();
      const duration = Date.now() - startTime;
      setDurationMs(duration);

      if (!res.ok) {
        throw new Error(data.error || 'Execution failed');
      }

      const rows = Array.isArray(data.rows) ? data.rows : (Array.isArray(data.results) ? data.results : []);
      setResults(rows);
      setRowCount(rows.length);
      setHasExecuted(true);
      if (rows.length === 0) {
        toast.info(`Executed in ${duration}ms (0 rows returned)`);
      } else {
        toast.success(`Executed in ${duration}ms (${rows.length} rows)`);
      }

      // Auto-populate columnsConfig if empty
      if (rows.length > 0) {
        const detectedKeys = Object.keys(rows[0]);
        setColumnsConfig(prev => {
          const existingMap = new Map(prev.map(c => [c.name, c]));
          return detectedKeys.map(k => {
            if (existingMap.has(k)) return existingMap.get(k)!;
            // Guess type
            let guessedType: ColumnDisplayType = 'text';
            const sampleVal = rows[0][k];
            if (typeof sampleVal === 'number') guessedType = 'number';
            else if (typeof sampleVal === 'boolean') guessedType = 'boolean';
            else if (sampleVal !== null && typeof sampleVal === 'object') guessedType = 'json';
            else if (typeof sampleVal === 'string' && (sampleVal.trim().startsWith('{') || sampleVal.trim().startsWith('['))) {
              try {
                JSON.parse(sampleVal);
                guessedType = 'json';
              } catch {}
            }
            else if (k.toLowerCase().includes('date') || k.toLowerCase().includes('created') || k.toLowerCase().includes('updated')) guessedType = 'date';
            else if (k.toLowerCase().includes('status') || k.toLowerCase().includes('priority')) guessedType = 'badge';

            return {
              name: k,
              label: k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
              type: guessedType,
              visible: true
            };
          });
        });
      }
    } catch (err: any) {
      setQueryError(err.message || 'An error occurred during query execution.');
      toast.error(err.message || 'Query failed');
    } finally {
      setExecuting(false);
    }
  };

  // Keyboard shortcut Ctrl/Cmd + Enter to run
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handleRunQuery();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sqlQuery, testParamValues, parameters]);

  // Save Query
  const handleSave = async (publishStatus?: QueryStatus) => {
    if (!name.trim()) {
      toast.error('Please enter a query name');
      return;
    }

    setIsSaving(true);
    const targetStatus = publishStatus || status;

    const payload: Partial<SavedQueryEntity> = {
      id: queryId || undefined,
      tenantId: tenant?.id || 't1',
      name: name.trim(),
      description: description.trim(),
      category,
      tags,
      iconName: 'Database',
      sql: sqlQuery,
      parameters,
      columnsConfig,
      status: targetStatus,
      cacheTtlSeconds: cacheTtl,
      isSearchEnabled,
      searchConfig: isSearchEnabled ? {
        defaultLayout: 'table',
        pageSize: 25,
        allowExport: true,
        allowPersonalPresets: true,
        enableInstantSearch: true,
        exposedControls: parameters.map(p => ({
          id: p.id,
          parameterName: p.name,
          fieldKey: p.name,
          label: p.label || p.name,
          controlType: p.type === 'user_id' ? 'user' : (p.type === 'date_range' ? 'date_preset' : 'text'),
          defaultValue: p.defaultValue
        }))
      } : undefined
    } as any;

    try {
      if (draftMode) {
        const draftSaved = { ...payload, id: queryId || `query_${Date.now()}` } as SavedQueryEntity;
        baselineQuerySnapshotRef.current = serializedQueryState;
        setIsDirty(false);
        toast.success(`Query "${draftSaved.name}" updated in Solution draft.`);
        if (onSaveSuccess) onSaveSuccess(draftSaved);
        onClose();
        return;
      }
      const { data: sessData } = await supabase.auth.getSession();
      const activeToken = sessData?.session?.access_token || token;
      const res = await fetch(`${API_BASE_URL}/api/saved-queries`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${activeToken}`,
          'x-tenant-id': tenantId
        },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to save query');
      }

      const savedData: SavedQueryEntity = await res.json();
      setQueryId(savedData.id);
      setStatus(savedData.status);
      baselineQuerySnapshotRef.current = serializedQueryState;
      setIsDirty(false);
      toast.success(targetStatus === 'PUBLISHED' ? 'Query Published Successfully!' : 'Draft Saved');
      if (onSaveSuccess) onSaveSuccess(savedData);
    } catch (err: any) {
      console.error('Save error:', err);
      toast.error(err.message || 'Failed to save query');
    } finally {
      setIsSaving(false);
    }
  };

  // Add a parameter
  const handleAddParameter = () => {
    const newParam: QueryParameter = {
      id: `param_${Date.now()}`,
      name: `param_${parameters.length + 1}`,
      label: `Parameter ${parameters.length + 1}`,
      type: 'string',
      defaultValue: '',
      required: false
    };
    setParameters(prev => [...prev, newParam]);
    setTestParamValues(prev => ({ ...prev, [newParam.name]: '' }));
    setLeftTab('params');
    toast.info(`Added parameter :${newParam.name}`);
  };

  // Tag Management
  const handleAddTag = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && newTagInput.trim()) {
      e.preventDefault();
      if (!tags.includes(newTagInput.trim())) {
        setTags([...tags, newTagInput.trim()]);
      }
      setNewTagInput('');
    }
  };

  // Export Results
  const exportToCSV = () => {
    if (!results.length) return;
    const headers = Object.keys(results[0]).join(',');
    const rows = results.map(row => 
      Object.values(row).map(val => 
        typeof val === 'string' ? `"${val.replace(/"/g, '""')}"` : val
      ).join(',')
    ).join('\n');
    const blob = new Blob([`${headers}\n${rows}`], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.toLowerCase().replace(/\s+/g, '_')}_export.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Results exported to CSV');
  };

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty]);

  const { isVisible, triggerExit, handleExitComplete } = useBuilderExit(onClose);
  const requestClose = () => {
    if (isDirty) setShowUnsavedConfirm(true);
    else if (draftMode) onClose();
    else triggerExit(onClose);
  };

  const studioContent = (
    <div className="flex flex-col w-full h-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden font-sans selection:bg-indigo-500/20 selection:text-indigo-700 dark:selection:text-indigo-200">
      {/* Unified Google-Style Top Bar */}
      <BuilderTopBar
        compact={draftMode}
        builderName={draftMode ? '' : 'Query Studio'}
        builderIcon={draftMode ? undefined : Database}
        onClose={draftMode ? undefined : requestClose}
        isDirty={!draftMode && isDirty}
        titleNode={
          <input
            type="text"
            value={name}
            onChange={(e) => { setName(e.target.value); setIsDirty(true); }}
            placeholder="Untitled Query"
            className="bg-transparent text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500/30 rounded-md px-1.5 py-0.5 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 transition-colors min-w-[140px] max-w-[260px] truncate"
          />
        }
        leftExtra={
          <span
            className={cn(
              "px-2 py-0.5 text-[10px] font-semibold rounded-full border uppercase tracking-wider shrink-0",
              status === 'PUBLISHED'
                ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30"
                : "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30"
            )}
          >
            {status}
          </span>
        }
        right={
          <>
            <button
              type="button"
              onClick={() => handleRunQuery()}
              disabled={executing}
              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              {executing ? (
                <AuroraSpinner size={13} />
              ) : (
                <Play size={13} className="fill-current" />
              )}
              <span>{executing ? 'Running...' : 'Run Query'}</span>
              <span className="hidden xl:inline-block text-[10px] px-1 py-0.5 rounded bg-white/80 dark:bg-zinc-900/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/20">
                ⌘↵
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsSearchEnabled(!isSearchEnabled);
                setIsDirty(true);
                toast.info(isSearchEnabled ? 'Business Search view disabled' : 'Business Search view enabled for this query');
              }}
              className={cn(
                "h-8 hidden sm:inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer",
                isSearchEnabled
                  ? "bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30"
                  : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800"
              )}
              title="Expose this query as a self-service search for business users"
            >
              <Search size={12} />
              <span>Search: {isSearchEnabled ? 'ON' : 'OFF'}</span>
            </button>

            {!draftMode && (
              <button
                type="button"
                onClick={() => handleSave('DRAFT')}
                disabled={isSaving}
                className="h-8 inline-flex items-center px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
              >
                Save Draft
              </button>
            )}
          </>
        }
        onSave={() => handleSave(draftMode ? 'DRAFT' : 'PUBLISHED')}
        saveLabel={draftMode ? 'Save & Close' : 'Publish Dataset'}
        isSaving={isSaving}
      />

      {/* Main Workspace Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Schema & Params Drawer */}
        <aside className="w-80 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col shrink-0">
          {/* Left Drawer Navigation Tabs */}
          <div className="flex items-center border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 p-1 gap-0.5">
            <button
              onClick={() => setLeftTab('schema')}
              className={cn(
                "flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer",
                leftTab === 'schema' 
                  ? "bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-xs font-semibold" 
                  : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/40"
              )}
            >
              <Database size={13} />
              <span>Schema</span>
            </button>
            <button
              onClick={() => setLeftTab('params')}
              className={cn(
                "flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-lg transition-colors relative cursor-pointer",
                leftTab === 'params' 
                  ? "bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-xs font-semibold" 
                  : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/40"
              )}
            >
              <Sliders size={14} />
              <span>Parameters</span>
              {parameters.length > 0 && (
                <span className="w-4 h-4 rounded-full bg-indigo-500 text-[9px] font-bold flex items-center justify-center text-white">
                  {parameters.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setLeftTab('settings')}
              className={cn(
                "flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer",
                leftTab === 'settings' 
                  ? "bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-xs font-semibold" 
                  : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/40"
              )}
            >
              <Tag size={14} />
              <span>Settings</span>
            </button>
          </div>

          {/* Left Drawer Content Area */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
            {/* 1. SCHEMA EXPLORER TAB */}
            {leftTab === 'schema' && (
              <div className="space-y-3">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-2.5 text-zinc-400 dark:text-zinc-500" />
                  <input
                    type="text"
                    value={schemaSearch}
                    onChange={e => setSchemaSearch(e.target.value)}
                    placeholder="Search tables & fields..."
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-9 pr-8 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
                  />
                  {schemaSearch && (
                    <button
                      type="button"
                      onClick={() => setSchemaSearch('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider px-1">
                    <span>Database Entities</span>
                    <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-normal">Click to insert</span>
                  </div>

                  {schemaLoading ? (
                    <div className="flex items-center justify-center py-8 text-zinc-500 dark:text-zinc-400 text-xs gap-2">
                      <AuroraSpinner size={14} />
                      <span>Loading schema definitions...</span>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {/* Physical Tables */}
                      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 overflow-hidden">
                        <button
                          onClick={() => setExpandedNodes(prev => ({ ...prev, 'tables-folder': !prev['tables-folder'] }))}
                          className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            {expandedNodes['tables-folder'] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            <TableIcon size={14} className="text-indigo-600 dark:text-indigo-400" />
                            <span>System Tables ({schema.physicalTables.length})</span>
                          </div>
                        </button>

                        {expandedNodes['tables-folder'] && (
                          <div className="p-2 space-y-1 bg-white dark:bg-zinc-950/60 border-t border-zinc-200 dark:border-zinc-800">
                            {schema.physicalTables
                              .filter((t: TableSchema) => !schemaSearch || t.name.toLowerCase().includes(schemaSearch.toLowerCase()))
                              .map((table: TableSchema) => (
                                <div key={table.name} className="space-y-0.5">
                                  <button
                                    onClick={() => insertTextAtCursor(table.name)}
                                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/80 group transition-colors cursor-pointer"
                                  >
                                    <span className="font-mono text-indigo-600 dark:text-indigo-400 font-medium">{table.name}</span>
                                    <span className="text-[10px] text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-600 dark:group-hover:text-zinc-300">{table.columns.length} cols</span>
                                  </button>
                                  <div className="pl-4 space-y-0.5">
                                    {table.columns
                                      .filter((c: ColumnSchema) => !schemaSearch || c.name.toLowerCase().includes(schemaSearch.toLowerCase()))
                                      .map((col: ColumnSchema) => (
                                        <button
                                          key={col.name}
                                          onClick={() => insertTextAtCursor(col.name)}
                                          className="w-full flex items-center justify-between px-2 py-1 rounded text-[11px] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/50 cursor-pointer"
                                        >
                                          <div className="flex items-center gap-1.5">
                                            {col.isPrimary && <KeyIcon size={11} className="text-amber-500 dark:text-amber-400" />}
                                            <span className="font-mono">{col.name}</span>
                                          </div>
                                          <span className="text-[9px] text-zinc-400 dark:text-zinc-500 uppercase font-mono">{col.type}</span>
                                        </button>
                                      ))}
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>

                      {/* Custom Modules */}
                      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 overflow-hidden">
                        <button
                          onClick={() => setExpandedNodes(prev => ({ ...prev, 'modules-folder': !prev['modules-folder'] }))}
                          className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            {expandedNodes['modules-folder'] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            <Layers size={14} className="text-purple-600 dark:text-purple-400" />
                            <span>Custom Modules ({schema.customModules.length})</span>
                          </div>
                        </button>

                        {expandedNodes['modules-folder'] && (
                          <div className="p-2 space-y-1 bg-white dark:bg-zinc-950/60 border-t border-zinc-200 dark:border-zinc-800">
                            {schema.customModules
                              .filter((m: TableSchema) => !schemaSearch || (m.displayName || m.name).toLowerCase().includes(schemaSearch.toLowerCase()))
                              .map((mod: TableSchema) => (
                                <div key={mod.name} className="space-y-0.5">
                                  <button
                                    onClick={() => insertTextAtCursor(`"${mod.displayName || mod.name}"`)}
                                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/80 group transition-colors cursor-pointer"
                                  >
                                    <span className="font-mono text-purple-600 dark:text-purple-400 font-medium">{mod.displayName || mod.name}</span>
                                    <span className="text-[10px] text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-600 dark:group-hover:text-zinc-300">{mod.columns.length} fields</span>
                                  </button>
                                  <div className="pl-4 space-y-0.5">
                                    {mod.columns.map((col: ColumnSchema) => (
                                      <button
                                        key={col.name}
                                        onClick={() => insertTextAtCursor(col.name)}
                                        className="w-full flex items-center justify-between px-2 py-1 rounded text-[11px] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/50 cursor-pointer"
                                      >
                                        <span className="font-mono">{col.name}</span>
                                        <span className="text-[9px] text-zinc-400 dark:text-zinc-500 uppercase font-mono">{col.type}</span>
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 2. PARAMETERS CONFIGURATOR TAB */}
            {leftTab === 'params' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    Query Variables
                  </div>
                  <button
                    onClick={handleAddParameter}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-600/20 dark:hover:bg-indigo-600/35 text-indigo-600 dark:text-indigo-300 text-xs font-semibold border border-indigo-200 dark:border-indigo-500/30 transition-colors cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Add Param</span>
                  </button>
                </div>

                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Parameters allow you to inject dynamic runtime values into your query via <code className="text-indigo-600 dark:text-indigo-300 bg-zinc-100 dark:bg-zinc-800 px-1 py-0.5 rounded">:param_name</code>.
                </p>

                {parameters.length === 0 ? (
                  <div className="text-center py-8 border border-dashed border-zinc-300 dark:border-zinc-800 rounded-xl p-4 bg-zinc-50/50 dark:bg-transparent">
                    <Sliders size={20} className="mx-auto text-zinc-400 dark:text-zinc-600 mb-2" />
                    <p className="text-xs text-zinc-700 dark:text-zinc-300 font-medium">No parameters defined</p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">Add variables like date ranges or status filters.</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {parameters.map((param, _idx) => (
                      <div key={param.id} className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 space-y-2 relative group">
                        <button
                          onClick={() => {
                            setParameters(prev => prev.filter(p => p.id !== param.id));
                            toast.info(`Removed :${param.name}`);
                          }}
                          className="absolute right-2.5 top-2.5 text-zinc-400 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors p-1 cursor-pointer"
                          title="Delete Parameter"
                        >
                          <Trash2 size={13} />
                        </button>

                        <div className="space-y-1">
                          <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Token Name</label>
                          <div className="flex items-center gap-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 focus-within:border-indigo-500">
                            <span className="text-indigo-600 dark:text-indigo-400 font-mono text-xs font-bold">:</span>
                            <input
                              type="text"
                              value={param.name}
                              onChange={e => {
                                const newName = e.target.value.replace(/[^a-zA-Z0-9_]/g, '');
                                setParameters(prev => prev.map(p => p.id === param.id ? { ...p, name: newName } : p));
                              }}
                              className="bg-transparent text-xs font-mono text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none w-full"
                              placeholder="param_name"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Label</label>
                            <input
                              type="text"
                              value={param.label}
                              onChange={e => {
                                const newLabel = e.target.value;
                                setParameters(prev => prev.map(p => p.id === param.id ? { ...p, label: newLabel } : p));
                              }}
                              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500 w-full"
                              placeholder="Friendly Label"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Data Type</label>
                            <select
                              value={param.type}
                              onChange={e => {
                                const newType = e.target.value as any;
                                setParameters(prev => prev.map(p => p.id === param.id ? { ...p, type: newType } : p));
                              }}
                              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500 w-full"
                            >
                              <option value="string">Text String</option>
                              <option value="number">Number</option>
                              <option value="boolean">Boolean</option>
                              <option value="date">Date</option>
                              <option value="user_id">Current User</option>
                            </select>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Default Value</label>
                          <input
                            type="text"
                            value={param.defaultValue ?? ''}
                            onChange={e => {
                              const newDef = e.target.value;
                              setParameters(prev => prev.map(p => p.id === param.id ? { ...p, defaultValue: newDef } : p));
                              setTestParamValues(prev => ({ ...prev, [param.name]: newDef }));
                            }}
                            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500 w-full font-mono"
                            placeholder="Default runtime value"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 3. QUERY SETTINGS & CACHING TAB */}
            {leftTab === 'settings' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Description</label>
                  <textarea
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    rows={3}
                    placeholder="Provide context on what this dataset represents and which dashboards rely on it..."
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-2.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Category</label>
                  <select
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="General">General Data View</option>
                    <option value="Sales & Revenue">Sales & Revenue</option>
                    <option value="Customer Support">Customer Support</option>
                    <option value="Workforce">Workforce & HR</option>
                    <option value="Operations">Operations & Logistics</option>
                    <option value="Executive KPI">Executive KPI</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Cache Policy (TTL)</label>
                  <select
                    value={cacheTtl}
                    onChange={e => setCacheTtl(Number(e.target.value))}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
                  >
                    <option value={0}>Real-time (No Caching)</option>
                    <option value={60}>1 Minute Cache</option>
                    <option value={300}>5 Minutes Cache (Recommended for Dashboards)</option>
                    <option value={1800}>30 Minutes Cache</option>
                    <option value={3600}>1 Hour Cache</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Search Tags</label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {tags.map(t => (
                      <span key={t} className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-700 dark:text-zinc-300 flex items-center gap-1">
                        #{t}
                        <button onClick={() => setTags(tags.filter(item => item !== t))} className="hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer">×</button>
                      </span>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={newTagInput}
                    onChange={e => setNewTagInput(e.target.value)}
                    onKeyDown={handleAddTag}
                    placeholder="Type tag and press Enter..."
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Center Workspace & Bottom Output Dock */}
        <main className="flex-1 flex flex-col overflow-hidden bg-zinc-50 dark:bg-zinc-950">
          {/* Parameter Live-Test Bar (if parameters exist) */}
          {parameters.length > 0 && (
            <div className="px-6 py-2.5 bg-white dark:bg-zinc-900/60 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-4 flex-wrap shrink-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                <Sliders size={13} />
                <span>Test Parameters:</span>
              </div>
              {parameters.map(p => (
                <div key={p.id} className="flex items-center gap-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1 text-xs focus-within:border-indigo-500">
                  <span className="font-mono text-zinc-500 dark:text-zinc-400 font-medium">:{p.name}=</span>
                  <input
                    type="text"
                    value={testParamValues[p.name] ?? ''}
                    onChange={e => setTestParamValues(prev => ({ ...prev, [p.name]: e.target.value }))}
                    placeholder={p.defaultValue || 'value'}
                    className="bg-transparent text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 font-mono text-xs focus:outline-none w-24"
                  />
                </div>
              ))}
            </div>
          )}

          {/* SQL Editor Area with Colourised Syntax & IntelliSense */}
          <div className="flex-1 flex flex-col min-h-[140px] relative">
            {/* Editor Top Bar */}
            <div className="flex items-center justify-between px-4 py-1.5 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
              <div className="flex items-center gap-2">
                <Code size={13} className="text-indigo-600 dark:text-indigo-400" />
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">SQL Definition</span>
                <span className="text-[10px] text-zinc-400 dark:text-zinc-500">PostgreSQL • IntelliSense Active (Tab / ↵)</span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    setSqlQuery(prev => prev.trim());
                    toast.success('Query formatted');
                  }}
                  className="text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1 text-[11px] transition-colors cursor-pointer"
                >
                  <Sparkles size={12} className="text-indigo-600 dark:text-indigo-400" />
                  <span>Format</span>
                </button>
              </div>
            </div>

            {/* Colourised IntelliSense SQL Editor */}
            <div className="flex-1 relative flex overflow-hidden">
              <SqlEditor
                value={sqlQuery}
                onChange={setSqlQuery}
                parameters={parameters}
                tables={schema.physicalTables}
                customModules={schema.customModules}
                onRun={handleRunQuery}
              />
            </div>
          </div>

          {/* Draggable Divider Resizer */}
          <div
            onMouseDown={handleStartBottomResize}
            onDoubleClick={() => setBottomPaneHeight(300)}
            className="h-2 bg-zinc-100 dark:bg-zinc-950 border-y border-zinc-200 dark:border-zinc-800 hover:bg-indigo-500/20 dark:hover:bg-indigo-600/30 active:bg-indigo-500/30 dark:active:bg-indigo-600/50 transition-colors cursor-row-resize select-none shrink-0 relative group flex items-center justify-center z-10"
            title="Drag to resize results pane (Double-click to reset height)"
          >
            <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 group-hover:bg-indigo-500 dark:group-hover:bg-indigo-400 transition-colors" />
          </div>

          {/* Bottom Results & Output Configuration Dock */}
          <div 
            style={{ height: bottomPaneHeight }}
            className="flex flex-col bg-white dark:bg-zinc-900 shrink-0 overflow-hidden"
          >
            {/* Bottom Tabs Bar */}
            <div className="flex items-center justify-between px-4 py-2 bg-zinc-50/70 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800 text-xs shrink-0">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setBottomTab('results')}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer",
                    bottomTab === 'results'
                      ? "bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-xs font-semibold"
                      : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/40"
                  )}
                >
                  <TableIcon size={14} />
                  <span>Live Preview ({rowCount} rows)</span>
                  {durationMs > 0 && (
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono">⚡{durationMs}ms</span>
                  )}
                </button>

                <button
                  onClick={() => setBottomTab('columns')}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors relative cursor-pointer",
                    bottomTab === 'columns'
                      ? "bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-xs font-semibold"
                      : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/40"
                  )}
                >
                  <ColumnsIcon size={14} />
                  <span>Output Column Types</span>
                  {columnsConfig.length > 0 && (
                    <span className="w-4 h-4 rounded-full bg-zinc-200 dark:bg-zinc-700 text-[9px] font-bold flex items-center justify-center text-zinc-700 dark:text-zinc-300">
                      {columnsConfig.length}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setBottomTab('explain')}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer",
                    bottomTab === 'explain'
                      ? "bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-xs font-semibold"
                      : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/40"
                  )}
                >
                  <Info size={14} />
                  <span>Governance & Isolation</span>
                </button>
              </div>

              {/* Bottom Actions & Size Toggle */}
              <div className="flex items-center gap-2">
                {results.length > 0 && bottomTab === 'results' && (
                  <div className="flex items-center gap-2">
                    {/* JSON Column Unpacker Quick Summary */}
                    {Object.keys(jsonColumnMeta).length > 0 && (
                      <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span className="text-zinc-400 dark:text-zinc-500 font-mono">JSON:</span>
                        {Object.entries(jsonColumnMeta).map(([cName, meta]: [string, { isJson: boolean; keys: string[] }]) => {
                          const isUnpacked = unpackedColumns[cName]?.enabled;
                          return (
                            <button
                              key={cName}
                              type="button"
                              onClick={() => toggleUnpackColumn(cName)}
                              className={cn(
                                "px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors flex items-center gap-1 cursor-pointer",
                                isUnpacked
                                  ? "bg-indigo-600 text-white font-semibold"
                                  : "bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700"
                              )}
                              title={isUnpacked ? `Collapse ${cName}` : `Unpack ${cName} (${meta.keys.length} keys)`}
                            >
                              <Split size={9} />
                              <span>{cName} ({meta.keys.length})</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <button
                      onClick={exportToCSV}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-zinc-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white text-xs border border-zinc-200 dark:border-zinc-700 transition-colors cursor-pointer"
                    >
                      <Download size={13} />
                      <span>Export CSV</span>
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-1 pl-2 border-l border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                  <button
                    type="button"
                    onClick={() => setBottomPaneHeight(prev => (prev < 420 ? 550 : 250))}
                    title={bottomPaneHeight < 420 ? "Maximize Results Pane" : "Restore Results Pane"}
                    className="p-1.5 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                  >
                    {bottomPaneHeight < 420 ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
                  </button>
                </div>
              </div>
            </div>

            {/* Bottom Content Views */}
            <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
              {queryError ? (
                <div className="flex-1 overflow-auto flex items-start gap-3 p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
                  <AlertTriangle size={18} className="shrink-0 text-rose-600 dark:text-rose-400" />
                  <div>
                    <h4 className="font-bold mb-1">SQL Execution Error</h4>
                    <pre className="font-mono whitespace-pre-wrap">{queryError}</pre>
                  </div>
                </div>
              ) : bottomTab === 'results' ? (
                results.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-zinc-500 dark:text-zinc-400 text-xs gap-3 p-6 text-center max-w-md mx-auto">
                    <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-400 dark:text-zinc-500 shadow-xs">
                      <Database size={24} className="opacity-50" />
                    </div>
                    <div>
                      <p className="font-semibold text-zinc-900 dark:text-zinc-200 text-sm">
                        {hasExecuted ? '0 Records Returned' : 'No Records Loaded'}
                      </p>
                      <p className="text-zinc-500 dark:text-zinc-400 text-xs mt-1 leading-relaxed">
                        {hasExecuted
                          ? `Query executed in ⚡${durationMs}ms, but returned 0 rows for the active tenant (${tenant?.name || 'Current Tenant'}).`
                          : 'Run the query to preview live records from your PostgreSQL database.'}
                      </p>
                      {hasExecuted && (
                        <div className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-3 bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-left space-y-1">
                          <p className="font-semibold text-zinc-800 dark:text-zinc-300">💡 Why are no rows returned?</p>
                          <p className="text-zinc-500 dark:text-zinc-400 leading-normal">
                            Multi-tenant Row Level Security (RLS) is active. Tables like <code className="text-indigo-600 dark:text-indigo-300 font-mono">records</code> isolate rows by tenant (<span className="text-zinc-700 dark:text-zinc-300 font-mono">{tenant?.id || 'active'}</span>). If this tenant has no records, this query will return an empty set.
                          </p>
                        </div>
                      )}
                    </div>
                    {!hasExecuted && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleRunQuery()}
                        className="text-xs mt-1"
                      >
                        Run Query
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/60 custom-scrollbar">
                    <table className="min-w-full w-max text-left text-xs border-collapse font-sans">
                      <thead className="sticky top-0 bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 font-semibold border-b border-zinc-200 dark:border-zinc-800 z-10 select-none">
                        <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 text-zinc-600 dark:text-zinc-400 font-semibold">
                          {displayColumns.map((col: DisplayColumn) => {
                            const isJson = jsonColumnMeta[col.baseCol]?.isJson;
                            const isUnpacked = unpackedColumns[col.baseCol]?.enabled;
                            const availableKeys = jsonColumnMeta[col.baseCol]?.keys || [];
                            const activeKeys = unpackedColumns[col.baseCol]?.selectedKeys || availableKeys;

                            if (col.isVirtual && col.subKey) {
                              return (
                                <th 
                                  key={col.id} 
                                  className="px-3 py-2 whitespace-nowrap font-mono text-[11px] bg-indigo-50/70 dark:bg-indigo-950/30 border-b border-indigo-200 dark:border-indigo-800/40 text-indigo-700 dark:text-indigo-200"
                                >
                                  <div className="flex items-center justify-between gap-2.5">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-[9px] px-1 py-0.5 rounded bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-sans uppercase font-bold tracking-wider">
                                        JSON
                                      </span>
                                      <span className="text-zinc-400 dark:text-zinc-500 font-mono text-[10px]">{col.baseCol}.</span>
                                      <span className="font-bold text-zinc-900 dark:text-white font-sans">{col.label}</span>
                                      {col.slug && col.slug !== col.label && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100/80 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800/40 text-indigo-700 dark:text-indigo-300 font-mono">
                                          {col.slug}
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const alias = col.slug || col.label || col.subKey!;
                                          handlePromoteToSql(col.baseCol, [col.subKey!], alias);
                                        }}
                                        title={`Add to SQL SELECT: ${col.baseCol}->>'${col.subKey}' AS ${col.slug || col.subKey}`}
                                        className="px-1.5 py-0.5 text-[10px] bg-indigo-100 hover:bg-indigo-200 dark:bg-indigo-600/30 dark:hover:bg-indigo-600/60 text-indigo-700 dark:text-indigo-200 rounded border border-indigo-200 dark:border-indigo-500/30 flex items-center gap-0.5 transition-colors cursor-pointer"
                                      >
                                        <Plus size={10} />
                                        <span>SQL</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => toggleSubKey(col.baseCol, col.subKey!)}
                                        title="Hide this column"
                                        className="p-1 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 rounded transition-colors cursor-pointer"
                                      >
                                        <X size={11} />
                                      </button>
                                    </div>
                                  </div>
                                </th>
                              );
                            }

                            const meta = getColumnMeta(col.baseCol);
                            return (
                              <th key={col.id} className="px-3.5 py-2 whitespace-nowrap font-mono text-[11px] relative">
                                <div className="flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-1.5">
                                    {meta.isPrimary ? (
                                      <span title="Primary Key" className="inline-flex items-center shrink-0"><KeyIcon size={10} className="text-amber-500 dark:text-yellow-500 shrink-0" /></span>
                                    ) : meta.foreignKey ? (
                                      <span title={`Foreign Key -> ${meta.foreignKey.targetTable}.${meta.foreignKey.targetColumn}`} className="inline-flex items-center shrink-0"><Link2 size={10} className="text-emerald-600 dark:text-emerald-400 shrink-0" /></span>
                                    ) : null}
                                    <span className={cn(isJson && "text-indigo-600 dark:text-indigo-300 font-semibold")}>
                                      {col.label}
                                    </span>
                                    {meta.type && !isJson && (
                                      <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-normal lowercase">{meta.type}</span>
                                    )}
                                  </div>

                                  {isJson && availableKeys.length > 0 && (
                                    <div className="flex items-center gap-1 font-sans">
                                      <button
                                        type="button"
                                        onClick={() => toggleUnpackColumn(col.baseCol)}
                                        className={cn(
                                          "px-2 py-0.5 rounded text-[10px] font-semibold transition-colors flex items-center gap-1 cursor-pointer",
                                          isUnpacked
                                            ? "bg-indigo-600 text-white shadow-xs"
                                            : "bg-white hover:bg-indigo-50 dark:bg-zinc-800 dark:hover:bg-indigo-600/30 text-zinc-700 dark:text-zinc-300 hover:text-indigo-700 dark:hover:text-indigo-200 border border-zinc-200 dark:border-zinc-700"
                                        )}
                                        title={isUnpacked ? "Collapse back into single JSON cell" : `Unpack ${availableKeys.length} JSON properties into columns`}
                                      >
                                        <Split size={10} />
                                        <span>{isUnpacked ? 'Collapse' : `Unpack (${availableKeys.length})`}</span>
                                      </button>

                                      {isUnpacked && (
                                        <div className="relative">
                                          <button
                                            type="button"
                                            onClick={() => setActiveUnpackDropdown(activeUnpackDropdown === col.baseCol ? null : col.baseCol)}
                                            className="p-1 rounded bg-white hover:bg-zinc-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 cursor-pointer"
                                            title="Configure visible sub-columns"
                                          >
                                            <ChevronDown size={11} />
                                          </button>

                                          {activeUnpackDropdown === col.baseCol && (
                                            <div className="absolute right-0 top-full mt-1.5 z-30 w-72 p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-lg space-y-2 text-left">
                                              <div className="flex items-center justify-between pb-1.5 border-b border-zinc-200 dark:border-zinc-800 text-[10px] text-zinc-500 dark:text-zinc-400">
                                                <span className="font-semibold text-zinc-900 dark:text-zinc-200">Visible Fields ({activeKeys.length}/{availableKeys.length})</span>
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setUnpackedColumns(prev => ({
                                                      ...prev,
                                                      [col.baseCol]: {
                                                        enabled: true,
                                                        selectedKeys: activeKeys.length === availableKeys.length ? [] : [...availableKeys]
                                                      }
                                                    }));
                                                  }}
                                                  className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer font-medium"
                                                >
                                                  {activeKeys.length === availableKeys.length ? 'Hide all' : 'Show all'}
                                                </button>
                                              </div>

                                              {/* Search in dropdown */}
                                              <div className="relative">
                                                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
                                                <input
                                                  type="text"
                                                  value={unpackSearchFilter}
                                                  onChange={e => setUnpackSearchFilter(e.target.value)}
                                                  placeholder="Search label, slug, or ID..."
                                                  className="w-full pl-7 pr-7 py-1 text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-200 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500 font-sans"
                                                />
                                                {unpackSearchFilter && (
                                                  <button
                                                    type="button"
                                                    onClick={() => setUnpackSearchFilter('')}
                                                    aria-label="Clear search"
                                                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                                  >
                                                    <X size={12} />
                                                  </button>
                                                )}
                                              </div>

                                              <div className="max-h-56 overflow-y-auto space-y-0.5 py-1">
                                                {availableKeys
                                                  .filter((k: string) => {
                                                    if (!unpackSearchFilter.trim()) return true;
                                                    const q = unpackSearchFilter.toLowerCase();
                                                    const meta = fieldDictionary[k];
                                                    return (
                                                      k.toLowerCase().includes(q) ||
                                                      meta?.label.toLowerCase().includes(q) ||
                                                      meta?.name?.toLowerCase().includes(q) ||
                                                      (meta?.moduleName && meta.moduleName.toLowerCase().includes(q))
                                                    );
                                                  })
                                                  .map((k: string) => {
                                                    const isChecked = activeKeys.includes(k);
                                                    const meta = fieldDictionary[k];
                                                    return (
                                                      <label key={k} className="flex items-start gap-2 px-2 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 cursor-pointer text-zinc-700 dark:text-zinc-200 transition-colors">
                                                        <input
                                                          type="checkbox"
                                                          checked={isChecked}
                                                          onChange={() => toggleSubKey(col.baseCol, k)}
                                                          className="mt-0.5 rounded border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-indigo-600 dark:text-indigo-500 focus:ring-0"
                                                        />
                                                        <div className="flex-1 min-w-0">
                                                          <div className="flex items-center justify-between gap-1">
                                                            <span className="font-semibold text-xs text-zinc-900 dark:text-white truncate font-sans">
                                                              {meta?.label || k}
                                                            </span>
                                                            {meta?.moduleName && (
                                                              <span className="text-[9px] px-1 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 shrink-0">
                                                                {meta.moduleName}
                                                              </span>
                                                            )}
                                                          </div>
                                                          <div className="flex items-center gap-1 text-[10px] text-zinc-400 dark:text-zinc-500 font-mono truncate">
                                                            {meta?.name && <span className="text-indigo-600 dark:text-indigo-400">{meta.name}</span>}
                                                            {meta?.name && <span>•</span>}
                                                            <span>{k}</span>
                                                          </div>
                                                        </div>
                                                      </label>
                                                    );
                                                  })}
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200/80 dark:divide-zinc-800/60">
                        {results.slice(0, 100).map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                            {displayColumns.map((col: DisplayColumn) => {
                              if (col.isVirtual && col.subKey) {
                                let rawVal = row[col.baseCol];
                                if (typeof rawVal === 'string' && (rawVal.trim().startsWith('{') || rawVal.trim().startsWith('['))) {
                                  try { rawVal = JSON.parse(rawVal); } catch {}
                                }
                                const subVal = rawVal?.[col.subKey];
                                return (
                                  <td key={col.id} className="px-3 py-2 whitespace-nowrap text-zinc-700 dark:text-zinc-300 font-mono text-[11px] bg-indigo-50/30 dark:bg-indigo-950/10">
                                    {subVal === null || subVal === undefined ? (
                                      <span className="text-zinc-400 dark:text-zinc-600 italic">null</span>
                                    ) : typeof subVal === 'object' ? (
                                      <JsonCellRenderer
                                        value={subVal}
                                        columnName={`${col.baseCol}.${col.subKey}`}
                                        rowIndex={rIdx}
                                        fieldDictionary={fieldDictionary}
                                        onInspect={(c, val, idx) => setInspectingJson({ isOpen: true, columnName: c, data: val, rowIndex: idx })}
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
                              const cellString = val === null || val === undefined ? '' : String(val);
                              const isFk = !isColJson && typeof val !== 'object' && val !== null && val !== undefined && cellString !== '' && Boolean(meta.foreignKey);

                              return (
                                <td key={col.id} className="px-3.5 py-2 whitespace-nowrap text-zinc-700 dark:text-zinc-300 font-mono text-[11px] group/cell relative">
                                  {val === null || val === undefined ? (
                                    <span className="text-zinc-400 dark:text-zinc-600 italic">null</span>
                                  ) : isColJson || typeof val === 'object' || (typeof val === 'string' && (val.trim().startsWith('{') || val.trim().startsWith('['))) ? (
                                    <JsonCellRenderer
                                      value={val}
                                      columnName={col.baseCol}
                                      rowIndex={rIdx}
                                      fieldDictionary={fieldDictionary}
                                      onInspect={(c, v, idx) => setInspectingJson({ isOpen: true, columnName: c, data: v, rowIndex: idx })}
                                    />
                                  ) : (
                                    <div className="flex items-center justify-between gap-1.5">
                                      <span className="truncate" title={cellString}>{cellString}</span>
                                      {isFk && meta.foreignKey && (
                                        <div className="relative group/fk inline-flex items-center shrink-0">
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setPopoverState({
                                                isOpen: true,
                                                targetTable: meta.foreignKey!.targetTable,
                                                targetColumn: meta.foreignKey!.targetColumn || 'id',
                                                value: val,
                                                anchorRect: e.currentTarget.getBoundingClientRect()
                                              });
                                            }}
                                            className="p-1 rounded bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800/80 dark:hover:bg-zinc-700 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-all cursor-pointer border border-zinc-200 dark:border-zinc-700/60 shadow-xs ml-1.5"
                                            title="View referencing record"
                                          >
                                            <ArrowRight size={10} />
                                          </button>
                                          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover/fk:flex items-center px-2 py-0.5 rounded bg-zinc-900 dark:bg-zinc-950 text-white dark:text-zinc-200 text-[10px] whitespace-nowrap border border-zinc-700 dark:border-zinc-800 shadow-lg pointer-events-none z-30 font-sans">
                                            View referencing record
                                          </div>
                                        </div>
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
                )
              ) : bottomTab === 'columns' ? (
                /* Output Column Types Configuration */
                columnsConfig.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-zinc-500 dark:text-zinc-400 text-xs gap-2">
                    <ColumnsIcon size={24} className="opacity-40" />
                    <span>Run the query first to auto-discover output column schemas</span>
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-auto custom-scrollbar">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {columnsConfig.map((col, idx) => (
                        <div key={col.name} className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 flex items-center justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <span className="font-mono text-xs text-indigo-600 dark:text-indigo-300 font-bold block truncate">{col.name}</span>
                            <input
                              type="text"
                              value={col.label}
                              onChange={e => {
                                const val = e.target.value;
                                setColumnsConfig(prev => prev.map((c, i) => i === idx ? { ...c, label: val } : c));
                              }}
                              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded px-1.5 py-0.5 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500 w-32"
                              placeholder="Display Label"
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              value={col.type}
                              onChange={e => {
                                const val = e.target.value as ColumnDisplayType;
                                setColumnsConfig(prev => prev.map((c, i) => i === idx ? { ...c, type: val } : c));
                              }}
                              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded px-2 py-1 text-xs text-zinc-900 dark:text-zinc-300 focus:outline-none focus:border-indigo-500"
                            >
                              <option value="text">Text</option>
                              <option value="number">Number</option>
                              <option value="currency">Currency ($)</option>
                              <option value="date">Date</option>
                              <option value="badge">Status Badge</option>
                              <option value="avatar">User Avatar</option>
                              <option value="link">Record Link</option>
                              <option value="json">JSON Blob</option>
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              ) : (
                /* Governance & Isolation */
                <div className="flex-1 min-h-0 overflow-auto custom-scrollbar space-y-3 p-2 text-xs">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold">
                    <CheckCircle2 size={16} />
                    <span>Multi-Tenant RLS & Security Boundary Active</span>
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400">
                    All executions automatically inject <code className="bg-zinc-100 dark:bg-zinc-800 px-1 py-0.5 rounded text-indigo-600 dark:text-indigo-300">SET LOCAL app.current_tenant_id = '{tenant?.id}'</code> into the PostgreSQL transaction context to guarantee zero cross-tenant data leaks.
                  </p>
                  <div className="grid grid-cols-2 gap-3 mt-2">
                    <div className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/40">
                      <span className="text-zinc-500 dark:text-zinc-400 font-bold uppercase text-[10px]">Active Tenant</span>
                      <p className="font-mono text-zinc-900 dark:text-zinc-200 font-semibold">{tenant?.name || 'Default Tenant'} ({tenant?.id || 't1'})</p>
                    </div>
                    <div className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/40">
                      <span className="text-zinc-500 dark:text-zinc-400 font-bold uppercase text-[10px]">Read-Only Mode</span>
                      <p className="text-emerald-600 dark:text-emerald-400 font-semibold">Enforced (Mutating queries blocked)</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>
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

      {/* Referencing Record Inline Preview Popover */}
      <ReferencingRecordPopover
        isOpen={popoverState.isOpen}
        onClose={() => setPopoverState(prev => ({ ...prev, isOpen: false }))}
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
      loaderLabel="Loading Query Studio..."
      loaderIcon={Database}
    >
      {studioContent}
    </BuilderOverlayShell>
  );
};

export default QueryBuilder;
