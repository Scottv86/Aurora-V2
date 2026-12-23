import React from 'react';
import { BookingSlotBlock } from './BookingSlotBlock';
import { AutomationActionBlock } from './AutomationActionBlock';
import { DocumentTemplateBlock } from './DocumentTemplateBlock';
import { CatalogItemsBlock } from './CatalogItemsBlock';
import { AiAgentBlock } from './AiAgentBlock';
import { RuleEvaluatorBlock } from './RuleEvaluatorBlock';
import { ApprovalPanelBlock } from './ApprovalPanelBlock';
import { SavedQueryBlock } from './SavedQueryBlock';
import { DriveFolderBlock } from './DriveFolderBlock';
import { InboxThreadBlock } from './InboxThreadBlock';
import { InvoiceLedgerBlock } from './InvoiceLedgerBlock';
import { TransactionsLedgerBlock } from './TransactionsLedgerBlock';
import { InventoryStockBlock } from './InventoryStockBlock';
import { TimeTrackerBlock } from './TimeTrackerBlock';
import { WorkflowStageBlock } from './WorkflowStageBlock';
import { SlaTimerBlock } from './SlaTimerBlock';
import { ReportWidgetBlock } from './ReportWidgetBlock';
import { KnowledgeBaseBlock } from './KnowledgeBaseBlock';
import { NotesRemindersBlock } from './NotesRemindersBlock';
import { RelationshipGraphBlock } from './RelationshipGraphBlock';
import type { PlatformBlockRuntimeProps } from './types';

export const PlatformBlockRenderer: React.FC<PlatformBlockRuntimeProps> = (props) => {
  const type = props.field?.type;
  switch (type) {
    case 'booking_slot':
    case 'booking':
      return <BookingSlotBlock {...props} />;
    case 'automation':
      return <AutomationActionBlock {...props} />;
    case 'document_template':
      return <DocumentTemplateBlock {...props} />;
    case 'catalog_items':
      return <CatalogItemsBlock {...props} />;
    case 'ai_agent':
      return <AiAgentBlock {...props} />;
    case 'rule_evaluator':
      return <RuleEvaluatorBlock {...props} />;
    case 'approval_panel':
      return <ApprovalPanelBlock {...props} />;
    case 'saved_query':
      return <SavedQueryBlock {...props} />;
    case 'drive_folder':
      return <DriveFolderBlock {...props} />;
    case 'inbox_thread':
      return <InboxThreadBlock {...props} />;
    case 'invoice_ledger':
      return <InvoiceLedgerBlock {...props} />;
    case 'transactions_ledger':
      return <TransactionsLedgerBlock {...props} />;
    case 'inventory_stock':
      return <InventoryStockBlock {...props} />;
    case 'time_tracker':
      return <TimeTrackerBlock {...props} />;
    case 'workflow_stage':
      return <WorkflowStageBlock {...props} />;
    case 'sla_timer':
      return <SlaTimerBlock {...props} />;
    case 'report_widget':
      return <ReportWidgetBlock {...props} />;
    case 'knowledge_base':
      return <KnowledgeBaseBlock {...props} />;
    case 'notes_reminders':
      return <NotesRemindersBlock {...props} />;
    case 'relationship_graph':
      return <RelationshipGraphBlock {...props} />;
    default:
      return null;
  }
};
