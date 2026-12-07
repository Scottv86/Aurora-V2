export interface LeaveBalance {
  id: string;
  memberId: string;
  type: string;
  accrued: number;
  used: number;
}

export interface LeaveRequest {
  id: string;
  memberId: string;
  type: string;
  startDate: string;
  endDate: string;
  isHalfDay?: boolean;
  halfDayPeriod?: 'AM' | 'PM' | null;
  workingDays?: number;
  status: 'Pending' | 'Approved' | 'Declined' | 'Rejected';
  reason?: string | null;
  handoverMemberId?: string | null;
  handoverName?: string | null;
  enableTwinHandover?: boolean;
  attachmentName?: string | null;
  approvedById?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  reviewerNotes?: string | null;
  createdAt?: string;
}

export type TimesheetEntryCategory = 'REGULAR' | 'OVERTIME' | 'TOIL' | 'ON_CALL' | 'PUBLIC_HOLIDAY';

export interface TimesheetEntry {
  id?: string;
  timesheetId?: string;
  date: string;
  startTime?: string | null;
  endTime?: string | null;
  breakMinutes?: number;
  hours: number;
  category?: TimesheetEntryCategory | string;
  projectCode?: string | null;
  description?: string;
  isBillable?: boolean;
  partyId?: string | null;
  matterRecordId?: string | null;
}

export interface Timesheet {
  id: string;
  memberId: string;
  status: 'Draft' | 'Submitted' | 'Approved' | 'Rejected';
  periodStart: string;
  periodEnd: string;
  submittedAt?: string | null;
  approvedById?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  reviewerNotes?: string | null;
  totalRegularHours?: number;
  totalOvertimeHours?: number;
  overtimeMode?: 'PAID' | 'TOIL' | string;
  overtimeReason?: string | null;
  entries: TimesheetEntry[];
}

export interface RemunerationDetail {
  id: string;
  contractId: string;
  amount: number;
  currency: string;
  effectiveDate: string;
}

export interface EmploymentContract {
  id: string;
  memberId: string;
  tenantId: string;
  type: string;
  startDate: string;
  endDate?: string | null;
  status: string;
  documentUrl?: string | null;
  remuneration?: RemunerationDetail[];
}

export interface WorkSchedule {
  monday: 'Office' | 'Home' | 'Client' | 'Off';
  tuesday: 'Office' | 'Home' | 'Client' | 'Off';
  wednesday: 'Office' | 'Home' | 'Client' | 'Off';
  thursday: 'Office' | 'Home' | 'Client' | 'Off';
  friday: 'Office' | 'Home' | 'Client' | 'Off';
}

export interface WorkArrangementsData {
  pattern: string;
  schedule?: WorkSchedule;
  location?: string;
  flexibleHours?: boolean;
  notes?: string;
}

export interface EmployeeRequestItem {
  id: string;
  type: 'expense' | 'equipment' | 'letter' | 'general';
  title: string;
  description?: string;
  amount?: number | null;
  currency?: string;
  urgency?: 'Normal' | 'Urgent' | 'Critical';
  status: string;
  attachments?: string[];
  submittedAt: string;
  approvedByName?: string | null;
  approvedAt?: string | null;
  reviewerNotes?: string | null;
}

export interface TeamColleague {
  id: string;
  name: string;
  role: string;
}

export interface TeamAwayItem {
  id: string;
  memberId: string;
  name: string;
  role: string;
  startDate: string;
  endDate: string;
  type: string;
  status: string;
}

export interface ReportingManager {
  id: string;
  name: string;
  title: string;
  email: string;
}

export interface MemberHRData {
  member: {
    id: string;
    userId?: string;
    firstName?: string;
    familyName?: string;
    workEmail?: string;
    personalEmail?: string;
    homeAddress?: string;
    emergencyContact?: string;
    startDate?: string;
    licenceType?: string;
    position?: { id: string; title: string };
    team?: { id: string; name: string };
    certifications?: Array<{ id: string; name: string; issuer?: string; issueDate?: string; expiryDate?: string }>;
    skills?: Array<{ id: string; name: string; level?: string }>;
    phoneNumbers?: Array<{ id: string; number: string; label?: string; type?: string }>;
  };
  manager?: ReportingManager | null;
  teamMembers?: TeamColleague[];
  teamAway?: TeamAwayItem[];
  contracts: EmploymentContract[];
  leaveBalances: LeaveBalance[];
  leaveRequests: LeaveRequest[];
  timesheets: Timesheet[];
  workArrangements: WorkArrangementsData;
  requests: EmployeeRequestItem[];
}
