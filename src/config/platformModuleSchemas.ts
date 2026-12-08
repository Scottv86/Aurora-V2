export interface PlatformModuleFieldDef {
  id: string;
  name: string;
  label: string;
  type: string;
  options?: string[];
  isSystem?: boolean;
}

export const PLATFORM_MODULE_SCHEMAS: Record<string, PlatformModuleFieldDef[]> = {
  'people-organisations': [
    { id: 'display_name', name: 'display_name', label: 'Full Name / Organisation', type: 'text' },
    { id: 'party_type', name: 'party_type', label: 'Party Type', type: 'select', options: ['PERSON', 'ORGANISATION'] },
    { id: 'status', name: 'status', label: 'Status', type: 'select', options: ['ACTIVE', 'DRAFT', 'PENDING_REVIEW', 'ARCHIVED'] },
    { id: 'primary_email', name: 'primary_email', label: 'Primary Email', type: 'email' },
    { id: 'primary_phone', name: 'primary_phone', label: 'Primary Phone', type: 'text' },
    { id: 'tax_id', name: 'tax_id', label: 'Tax ID / ABN', type: 'text' },
    { id: 'country', name: 'country', label: 'Country', type: 'text' },
    { id: 'tier', name: 'tier', label: 'Account Tier', type: 'select', options: ['Standard', 'Silver', 'Gold', 'Platinum', 'Enterprise'] },
  ],
  'pricing-catalog': [
    { id: 'code', name: 'code', label: 'SKU / Code', type: 'text' },
    { id: 'name', name: 'name', label: 'Product / Service Name', type: 'text' },
    { id: 'unit_price', name: 'unit_price', label: 'Unit Price', type: 'currency' },
    { id: 'cost_price', name: 'cost_price', label: 'Cost Price', type: 'currency' },
    { id: 'discount_percent', name: 'discount_percent', label: 'Discount (%)', type: 'number' },
    { id: 'tax_rate', name: 'tax_rate', label: 'Tax Rate (%)', type: 'number' },
    { id: 'currency', name: 'currency', label: 'Currency', type: 'select', options: ['AUD', 'USD', 'EUR', 'GBP', 'NZD'] },
    { id: 'is_active', name: 'is_active', label: 'Active in Catalog', type: 'boolean' },
  ],
  'inventory-manager': [
    { id: 'sku', name: 'sku', label: 'SKU', type: 'text' },
    { id: 'item_name', name: 'item_name', label: 'Item Name', type: 'text' },
    { id: 'quantity_on_hand', name: 'quantity_on_hand', label: 'Quantity On Hand', type: 'number' },
    { id: 'reorder_level', name: 'reorder_level', label: 'Reorder Point', type: 'number' },
    { id: 'unit_cost', name: 'unit_cost', label: 'Unit Cost', type: 'currency' },
    { id: 'warehouse', name: 'warehouse', label: 'Warehouse Location', type: 'text' },
    { id: 'status', name: 'status', label: 'Stock Status', type: 'select', options: ['In Stock', 'Low Stock', 'Out of Stock', 'Discontinued'] },
  ],
  'service-desk': [
    { id: 'title', name: 'title', label: 'Ticket Subject', type: 'text' },
    { id: 'status', name: 'status', label: 'Ticket Status', type: 'select', options: ['New', 'Open', 'Pending', 'Escalated', 'Resolved', 'Closed'] },
    { id: 'priority', name: 'priority', label: 'Priority', type: 'select', options: ['Low', 'Medium', 'High', 'Critical'] },
    { id: 'category', name: 'category', label: 'Category', type: 'text' },
    { id: 'sla_due_date', name: 'sla_due_date', label: 'SLA Due Date', type: 'date' },
    { id: 'requester_email', name: 'requester_email', label: 'Requester Email', type: 'email' },
    { id: 'resolution_notes', name: 'resolution_notes', label: 'Resolution Notes', type: 'longText' },
  ],
  transactions: [
    { id: 'invoice_number', name: 'invoice_number', label: 'Invoice / Reference #', type: 'text' },
    { id: 'status', name: 'status', label: 'Payment Status', type: 'select', options: ['Draft', 'Sent', 'Paid', 'Overdue', 'Void', 'Refunded'] },
    { id: 'subtotal', name: 'subtotal', label: 'Subtotal', type: 'currency' },
    { id: 'tax_amount', name: 'tax_amount', label: 'Tax Amount', type: 'currency' },
    { id: 'total_amount', name: 'total_amount', label: 'Total Amount', type: 'currency' },
    { id: 'due_date', name: 'due_date', label: 'Due Date', type: 'date' },
    { id: 'payment_method', name: 'payment_method', label: 'Payment Method', type: 'select', options: ['Card', 'Bank Transfer', 'Direct Debit', 'Cash'] },
  ],
  scheduling: [
    { id: 'title', name: 'title', label: 'Booking Title', type: 'text' },
    { id: 'start_date', name: 'start_date', label: 'Start Date', type: 'date' },
    { id: 'end_date', name: 'end_date', label: 'End Date', type: 'date' },
    { id: 'duration_minutes', name: 'duration_minutes', label: 'Duration (Minutes)', type: 'number' },
    { id: 'status', name: 'status', label: 'Booking Status', type: 'select', options: ['Scheduled', 'Confirmed', 'In Progress', 'Completed', 'Cancelled'] },
    { id: 'location', name: 'location', label: 'Location', type: 'text' },
  ],
  'hr-platform': [
    { id: 'employee_name', name: 'employee_name', label: 'Employee Name', type: 'text' },
    { id: 'email', name: 'email', label: 'Work Email', type: 'email' },
    { id: 'employment_type', name: 'employment_type', label: 'Employment Type', type: 'select', options: ['Full-Time', 'Part-Time', 'Contractor', 'Casual'] },
    { id: 'start_date', name: 'start_date', label: 'Start Date', type: 'date' },
    { id: 'annual_salary', name: 'annual_salary', label: 'Annual Salary', type: 'currency' },
    { id: 'department', name: 'department', label: 'Department', type: 'text' },
  ],
};

export const MODULE_SYSTEM_METADATA_FIELDS: PlatformModuleFieldDef[] = [
  {
    id: 'status',
    name: 'status',
    label: 'Workflow Status',
    type: 'select',
    options: ['Draft', 'Active', 'Pending', 'In Progress', 'Approved', 'Completed', 'Closed'],
    isSystem: true,
  },
  { id: 'assigneeId', name: 'assigneeId', label: 'Assignee', type: 'text', isSystem: true },
  {
    id: 'priority',
    name: 'priority',
    label: 'Priority',
    type: 'select',
    options: ['Low', 'Medium', 'High', 'Critical'],
    isSystem: true,
  },
  { id: 'dueDate', name: 'dueDate', label: 'Due Date', type: 'date', isSystem: true },
  { id: 'slaDeadline', name: 'slaDeadline', label: 'SLA Deadline', type: 'date', isSystem: true },
  {
    id: 'slaStatus',
    name: 'slaStatus',
    label: 'SLA Status',
    type: 'select',
    options: ['MET', 'AT_RISK', 'BREACHED'],
    isSystem: true,
  },
  { id: '_record_key', name: '_record_key', label: 'Record Key', type: 'text', isSystem: true },
  { id: 'createdAt', name: 'createdAt', label: 'Date Created', type: 'date', isSystem: true },
  { id: 'updatedAt', name: 'updatedAt', label: 'Date Updated', type: 'date', isSystem: true },
  { id: 'createdBy', name: 'createdBy', label: 'Created By', type: 'text', isSystem: true },
  { id: 'participantIds', name: 'participantIds', label: 'Participants / Watchers', type: 'text', isSystem: true },
];

export const GLOBAL_SYSTEM_FIELDS: PlatformModuleFieldDef[] = [
  ...MODULE_SYSTEM_METADATA_FIELDS,
  { id: 'email', name: 'email', label: 'Email Address', type: 'email' },
  { id: 'amount', name: 'amount', label: 'Amount', type: 'currency' },
];

/**
 * Merges a module's custom fields with Aurora's canonical system metadata fields
 * (Workflow Status, Assignee, Priority, Due Date, Date Created, Date Updated, SLA, etc.),
 * deduplicating by id/name and hydrating Workflow Status options when workflow stages exist.
 */
export function mergeWithSystemMetadataFields(
  baseFields: any[],
  workflowStageNames?: string[]
): any[] {
  const existingKeys = new Set<string>();
  const out: any[] = [];

  for (const f of baseFields || []) {
    if (!f) continue;
    out.push(f);
    if (f.id) existingKeys.add(String(f.id).toLowerCase());
    if (f.name) existingKeys.add(String(f.name).toLowerCase());
  }

  for (const sys of MODULE_SYSTEM_METADATA_FIELDS) {
    if (existingKeys.has(sys.id.toLowerCase()) || existingKeys.has(sys.name.toLowerCase())) {
      continue;
    }
    if (sys.id === 'status' && Array.isArray(workflowStageNames) && workflowStageNames.length > 0) {
      out.push({ ...sys, options: workflowStageNames });
    } else {
      out.push(sys);
    }
  }

  return out;
}
