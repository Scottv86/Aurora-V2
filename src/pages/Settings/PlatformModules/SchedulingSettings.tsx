import React, { useState, useMemo, useEffect } from 'react';
import { 
  CalendarClock, 
  Plus, 
  Search, 
  Filter, 
  Clock, 
  Calendar, 
  Users, 
  Building2, 
  Wrench, 
  ShieldCheck, 
  Sliders, 
  Code, 
  Play, 
  Layers, 
  DollarSign, 
  ArrowRight, 
  Check, 
  Trash2, 
  Sparkles,
  MapPin,
  ChevronRight,
  ExternalLink,
  Copy,
  Info,
  X
} from 'lucide-react';
import { SettingsSubNavLayout, SettingsSubNavItem } from '../../../components/Settings/SettingsSubNavLayout';
import {
  CONFIGURE_CARD,
  CONFIGURE_INPUT,
  CONFIGURE_SELECT,
  CONFIGURE_PRIMARY_BTN,
  CONFIGURE_SECONDARY_BTN,
  ConfigureCardHeader,
} from '../../../components/Settings/ConfigurePrimitives';
import {
  AuroraModal,
  AuroraModalHeader,
  AuroraModalFooter,
  AURORA_MODAL_CANCEL_BTN,
  AURORA_MODAL_PRIMARY_BTN,
  AURORA_MODAL_DANGER_BTN,
} from '../../../components/UI/AuroraModal';
import { toast } from 'sonner';
import { cn } from '../../../lib/utils';
import { usePlatform } from '../../../context/PlatformContext';
import { schedulingService } from '../../../services/schedulingService';
import { 
  BookingConfig, 
  BookingResource, 
  BookingArchetype, 
  ResourceType, 
  Booking, 
  BlackoutDate 
} from '../../../types/scheduling';

// Demo initial configurations covering key use cases
const INITIAL_CONFIGS: BookingConfig[] = [
  {
    id: 'cfg-meeting-30',
    title: 'Executive Consultation',
    slug: 'executive-consultation',
    description: '1-on-1 strategic advisory session with auto calendar invites and video link generation.',
    archetype: 'APPOINTMENT',
    resourceIds: ['res-sarah', 'res-alex'],
    slotDurationMinutes: 30,
    bufferBeforeMinutes: 5,
    bufferAfterMinutes: 10,
    minNoticeHours: 4,
    maxAdvanceDays: 60,
    requiresPayment: true,
    basePrice: 150,
    currency: 'USD',
    status: 'active',
    createdAt: '2026-10-15'
  },
  {
    id: 'cfg-property-airbnb',
    title: 'Seaside Villa Property Rental',
    slug: 'seaside-villa-rental',
    description: 'Nightly vacation property booking with automated check-in/out windows and turnover cleaning buffer.',
    archetype: 'RENTAL',
    resourceIds: ['res-villa-101'],
    checkInTime: '14:00',
    checkOutTime: '10:00',
    minNights: 2,
    maxNights: 30,
    turnoverBufferDays: 1,
    minNoticeHours: 24,
    maxAdvanceDays: 180,
    requiresPayment: true,
    basePrice: 320,
    currency: 'USD',
    status: 'active',
    createdAt: '2026-10-18'
  },
  {
    id: 'cfg-field-service',
    title: 'On-Site HVAC & Electrical Dispatch',
    slug: 'hvac-electrical-dispatch',
    description: 'Field service dispatching with technician skill matching, arrival windows, and dispatch queues.',
    archetype: 'FIELD_SERVICE',
    resourceIds: ['res-mike-tech'],
    slotDurationMinutes: 90,
    travelBufferMinutes: 30,
    requiresAddress: true,
    minNoticeHours: 2,
    maxAdvanceDays: 30,
    requiresPayment: false,
    workQueueId: 'queue-field-dispatch',
    status: 'active',
    createdAt: '2026-10-20'
  },
  {
    id: 'cfg-class-capacity',
    title: 'Leadership Masterclass',
    slug: 'leadership-masterclass',
    description: 'Interactive group workshop with a strict attendee capacity cap of 15 seats.',
    archetype: 'CAPACITY',
    resourceIds: ['res-boardroom-a'],
    slotDurationMinutes: 120,
    maxCapacity: 15,
    minNoticeHours: 12,
    maxAdvanceDays: 90,
    requiresPayment: true,
    basePrice: 75,
    currency: 'USD',
    status: 'active',
    createdAt: '2026-10-21'
  }
];

const INITIAL_RESOURCES: BookingResource[] = [
  {
    id: 'res-sarah',
    name: 'Sarah Jenkins',
    type: 'STAFF',
    entityType: 'workforce',
    entityId: 'wf-101',
    location: 'Headquarters / Remote',
    capacity: 1,
    skills: ['Executive Advisory', 'Finance'],
    isActive: true,
    color: 'bg-indigo-500'
  },
  {
    id: 'res-alex',
    name: 'Alex Rivera',
    type: 'STAFF',
    entityType: 'workforce',
    entityId: 'wf-102',
    location: 'Headquarters / Remote',
    capacity: 1,
    skills: ['Product Architecture', 'Technical Strategy'],
    isActive: true,
    color: 'bg-emerald-500'
  },
  {
    id: 'res-villa-101',
    name: 'Luxury Oceanfront Villa (Unit 101)',
    type: 'PROPERTY',
    entityType: 'record',
    entityId: 'prop-882',
    location: 'Pacific Heights Coastal Strip',
    capacity: 8,
    isActive: true,
    color: 'bg-amber-500'
  },
  {
    id: 'res-mike-tech',
    name: 'Mike Kowalski (Lead Dispatch Van 4)',
    type: 'STAFF',
    entityType: 'workforce',
    entityId: 'wf-109',
    location: 'Metro North Territory',
    capacity: 1,
    skills: ['HVAC Certified', 'Commercial Electrical', 'Gas Fitting'],
    isActive: true,
    color: 'bg-rose-500'
  },
  {
    id: 'res-boardroom-a',
    name: 'Boardroom Suite A (AV Enabled)',
    type: 'SPACE',
    entityType: 'record',
    entityId: 'space-04',
    location: 'Tower 2, Level 14',
    capacity: 15,
    isActive: true,
    color: 'bg-purple-500'
  }
];

const INITIAL_BLACKOUTS: BlackoutDate[] = [
  {
    id: 'bo-1',
    startDate: '2026-12-24',
    endDate: '2026-12-26',
    reason: 'Public Holiday Closure'
  },
  {
    id: 'bo-2',
    resourceId: 'res-villa-101',
    startDate: '2026-11-10',
    endDate: '2026-11-12',
    reason: 'Scheduled Roof & Deck Maintenance'
  }
];

const formatArchetypeLabel = (archetype: string): string => {
  switch (archetype) {
    case 'APPOINTMENT':
      return 'Appointment';
    case 'RENTAL':
      return 'Rental';
    case 'FIELD_SERVICE':
      return 'Field service';
    case 'CAPACITY':
      return 'Capacity';
    default:
      return archetype.replace('_', ' ');
  }
};

const archetypeBadgeClass = (archetype: string): string => {
  switch (archetype) {
    case 'APPOINTMENT':
      return 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 border-indigo-200/70 dark:border-indigo-500/25';
    case 'RENTAL':
      return 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200/70 dark:border-amber-500/25';
    case 'FIELD_SERVICE':
      return 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-200/70 dark:border-rose-500/25';
    case 'CAPACITY':
      return 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-400 border-violet-200/70 dark:border-violet-500/25';
    default:
      return 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-700/80';
  }
};

const formatResourceType = (type: string): string => {
  switch (type) {
    case 'STAFF':
      return 'Staff';
    case 'PROPERTY':
      return 'Property';
    case 'EQUIPMENT':
      return 'Equipment';
    case 'SPACE':
      return 'Space';
    default:
      return type;
  }
};

export const SchedulingSettings = () => {
  const { tenant, members, modules } = usePlatform();
  const [activeTab, setActiveTab] = useState('overview');

  // Live tenant-scoped data from schedulingService
  const [configs, setConfigs] = useState<BookingConfig[]>(() => schedulingService.getConfigs(tenant?.id));
  const [resources, setResources] = useState<BookingResource[]>(() => schedulingService.getResources(tenant?.id, members, modules));
  const [blackouts, setBlackouts] = useState<BlackoutDate[]>(() => schedulingService.getBlackouts(tenant?.id));
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedArchetypeFilter, setSelectedArchetypeFilter] = useState<string>('ALL');

  // Keep state reactive to cross-window or local updates
  useEffect(() => {
    const refresh = () => {
      setConfigs(schedulingService.getConfigs(tenant?.id));
      setResources(schedulingService.getResources(tenant?.id, members, modules));
      setBlackouts(schedulingService.getBlackouts(tenant?.id));
    };
    refresh();
    return schedulingService.subscribe(refresh);
  }, [tenant?.id, members, modules]);

  // Modal State for new configuration
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newArchetype, setNewArchetype] = useState<BookingArchetype>('APPOINTMENT');
  const [newPrice, setNewPrice] = useState('0');
  const [newDuration, setNewDuration] = useState('30');
  const [newMinNights, setNewMinNights] = useState('2');
  const [newTurnoverBuffer, setNewTurnoverBuffer] = useState('1');

  // Register Resource Modal State
  const [isRegisterResourceOpen, setIsRegisterResourceOpen] = useState(false);
  const [resSourceType, setResSourceType] = useState<'workforce' | 'module' | 'custom'>('workforce');
  const [selectedMemberId, setSelectedMemberId] = useState(members[0]?.id || '');
  const [selectedModuleId, setSelectedModuleId] = useState(modules[0]?.id || '');
  const [resName, setResName] = useState(members[0]?.name || members[0]?.email || 'New Resource');
  const [resType, setResType] = useState<ResourceType>('STAFF');
  const [resLocation, setResLocation] = useState('');
  const [resCapacity, setResCapacity] = useState(1);
  const [resSkills, setResSkills] = useState('');

  // Add Blackout Modal State
  const [isBlackoutModalOpen, setIsBlackoutModalOpen] = useState(false);
  const [blackoutResourceId, setBlackoutResourceId] = useState('');
  const [blackoutStart, setBlackoutStart] = useState('');
  const [blackoutEnd, setBlackoutEnd] = useState('');
  const [blackoutReason, setBlackoutReason] = useState('');

  // Simulator State
  const [simConfigId, setSimConfigId] = useState<string>(configs[0]?.id || 'cfg-meeting-1on1');
  const [simSelectedDate, setSimSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [simSelectedSlot, setSimSelectedSlot] = useState<string>('10:00 AM');
  const [simCheckIn, setSimCheckIn] = useState<string>(new Date().toISOString().split('T')[0]);
  const [simCheckOut, setSimCheckOut] = useState<string>(new Date(Date.now() + 86400000 * 3).toISOString().split('T')[0]);
  const [simHoldState, setSimHoldState] = useState<{ active: boolean; expires: number } | null>(null);

  const subNavItems: SettingsSubNavItem[] = [
    { id: 'overview', label: 'Overview & Health', icon: CalendarClock },
    { id: 'configs', label: 'Booking Archetypes', icon: Sliders, badge: configs.length },
    { id: 'resources', label: 'Resource Pools', icon: Users, badge: resources.length },
    { id: 'availability', label: 'Availability & Rules', icon: Clock },
    { id: 'embed', label: 'Builder & Embed Code', icon: Code },
    { id: 'simulator', label: 'Live Test Simulator', icon: Play }
  ];

  const filteredConfigs = useMemo(() => {
    return configs.filter(cfg => {
      const matchSearch = cfg.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          cfg.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchArchetype = selectedArchetypeFilter === 'ALL' || cfg.archetype === selectedArchetypeFilter;
      return matchSearch && matchArchetype;
    });
  }, [configs, searchQuery, selectedArchetypeFilter]);

  const handleCreateConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      toast.error('Please specify a configuration title');
      return;
    }

    const created: BookingConfig = {
      id: `cfg-${Date.now()}`,
      title: newTitle.trim(),
      slug: newTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description: `Configured for ${newArchetype.toLowerCase().replace('_', ' ')} operations.`,
      archetype: newArchetype,
      resourceIds: [resources[0]?.id || 'res-default'],
      slotDurationMinutes: Number(newDuration) || 30,
      minNoticeHours: 4,
      maxAdvanceDays: 60,
      minNights: Number(newMinNights) || 1,
      turnoverBufferDays: Number(newTurnoverBuffer) || 0,
      requiresPayment: Number(newPrice) > 0,
      basePrice: Number(newPrice) || 0,
      currency: 'USD',
      status: 'active',
      createdAt: new Date().toISOString().split('T')[0]
    };

    schedulingService.saveConfig(tenant?.id, created);
    setConfigs(schedulingService.getConfigs(tenant?.id));
    setIsCreateModalOpen(false);
    setNewTitle('');
    setNewPrice('0');
    toast.success(`Booking configuration "${created.title}" created successfully!`);
  };

  const handleDeleteConfig = (cfgId: string) => {
    schedulingService.deleteConfig(tenant?.id, cfgId);
    setConfigs(schedulingService.getConfigs(tenant?.id));
    toast.success('Booking configuration removed');
  };

  const handleRegisterResourceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resName.trim()) {
      toast.error('Please provide a resource name');
      return;
    }

    const newRes: BookingResource = {
      id: `res-${Date.now()}`,
      name: resName.trim(),
      type: resType,
      entityId: resSourceType === 'workforce' ? selectedMemberId : undefined,
      entityType: resSourceType,
      location: resLocation.trim() || undefined,
      capacity: Number(resCapacity) || 1,
      skills: resSkills.split(',').map(s => s.trim()).filter(Boolean),
      isActive: true,
      color: 'bg-indigo-500'
    };

    schedulingService.registerResource(tenant?.id, newRes);
    setResources(schedulingService.getResources(tenant?.id, members, modules));
    setIsRegisterResourceOpen(false);
    setResName('');
    setResLocation('');
    setResSkills('');
    toast.success(`Resource "${newRes.name}" registered to pool!`);
  };

  const handleDeleteResource = (resId: string) => {
    schedulingService.deleteResource(tenant?.id, resId);
    setResources(schedulingService.getResources(tenant?.id, members, modules));
    toast.success('Resource removed from pool');
  };

  const handleSaveBlackoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!blackoutStart || !blackoutEnd) {
      toast.error('Please specify start and end dates');
      return;
    }

    const newBo: BlackoutDate = {
      id: `bo-${Date.now()}`,
      resourceId: blackoutResourceId || undefined,
      startDate: blackoutStart,
      endDate: blackoutEnd,
      reason: blackoutReason.trim() || 'Scheduled Blackout'
    };

    schedulingService.saveBlackout(tenant?.id, newBo);
    setBlackouts(schedulingService.getBlackouts(tenant?.id));
    setIsBlackoutModalOpen(false);
    setBlackoutReason('');
    toast.success('Blackout date period added');
  };

  const handleDeleteBlackout = (boId: string) => {
    schedulingService.deleteBlackout(tenant?.id, boId);
    setBlackouts(schedulingService.getBlackouts(tenant?.id));
    toast.success('Blackout date period removed');
  };

  const handleSimConfirmBooking = () => {
    const matchedResource = resources.find(r => activeSimConfig.resourceIds?.includes(r.id)) || resources[0];
    const newBooking: Booking = {
      id: `bk-${Date.now()}`,
      configId: activeSimConfig.id,
      configTitle: activeSimConfig.title,
      resourceId: matchedResource?.id || 'res-1',
      resourceName: matchedResource?.name || 'Selected Resource',
      archetype: activeSimConfig.archetype,
      customerName: 'Simulator Test Client',
      customerEmail: 'test.client@example.com',
      startDateTime: activeSimConfig.archetype === 'RENTAL' ? `${simCheckIn}T14:00:00Z` : `${simSelectedDate}T${simSelectedSlot.split(' ')[0]}:00Z`,
      endDateTime: activeSimConfig.archetype === 'RENTAL' ? `${simCheckOut}T10:00:00Z` : `${simSelectedDate}T17:00:00Z`,
      status: 'CONFIRMED',
      totalPrice: activeSimConfig.basePrice || 0,
      currency: activeSimConfig.currency || 'USD',
      createdAt: new Date().toISOString()
    };
    schedulingService.createBooking(tenant?.id, newBooking);
    toast.success(`Booking #${newBooking.id} created and synchronized across Aurora!`);
  };

  const activeSimConfig = configs.find(c => c.id === simConfigId) || configs[0];

  const handleAcquireHold = () => {
    setSimHoldState({ active: true, expires: 600 });
    toast.success('Temporary atomic hold acquired! Slot locked for 10 minutes.');
  };

  const copyEmbedCode = (code: string) => {
    navigator.clipboard.writeText(code);
    toast.success('Embed snippet copied to clipboard!');
  };

  return (
    <SettingsSubNavLayout
      title="Bookings & Scheduling"
      description="Central resource availability, appointment booking policies, property rentals, and field service dispatch."
      icon={CalendarClock}
      sectionTitle="Scheduling Engine"
      items={subNavItems}
      activeId={activeTab}
      onTabChange={setActiveTab}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('simulator')}
            className={CONFIGURE_SECONDARY_BTN}
          >
            <Play size={12} className="text-emerald-600 dark:text-emerald-400 fill-emerald-600 dark:fill-emerald-400" />
            Open simulator
          </button>
          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className={CONFIGURE_PRIMARY_BTN}
          >
            <Plus size={14} />
            New booking policy
          </button>
        </div>
      }
    >
      <div className="w-full space-y-6">

        {/* 1. OVERVIEW & HEALTH TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Top Metrics Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className={cn(CONFIGURE_CARD, 'p-4')}>
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Active policies</span>
                <p className="text-2xl font-semibold tabular-nums text-zinc-900 dark:text-white mt-1.5">{configs.length}</p>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 font-medium">
                  <Sliders size={13} />
                  <span>Across 4 archetypes</span>
                </div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-4')}>
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Bookable resources</span>
                <p className="text-2xl font-semibold tabular-nums text-zinc-900 dark:text-white mt-1.5">{resources.length}</p>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <Users size={13} />
                  <span>Staff, properties, spaces</span>
                </div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-4')}>
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Live active holds</span>
                <p className="text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1.5">3</p>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 font-medium">
                  <Clock size={13} />
                  <span className="tabular-nums">10m checkout lock window</span>
                </div>
              </div>

              <div className={cn(CONFIGURE_CARD, 'p-4')}>
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Integrations connected</span>
                <p className="text-2xl font-semibold tabular-nums text-violet-600 dark:text-violet-400 mt-1.5">4</p>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-violet-600 dark:text-violet-400 font-medium">
                  <Sparkles size={13} />
                  <span>Sites, Forms, Finance, Queues</span>
                </div>
              </div>
            </div>

            {/* Supported Archetypes Guide Banner */}
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
              <ConfigureCardHeader
                icon={<Sparkles size={15} />}
                tone="indigo"
                title="Unified archetype capability"
                description="Aurora’s scheduling engine abstracts all booking models into a universal resource and availability pipeline. Manage everything from 30-minute meetings to multi-night property stays and mobile technician dispatch."
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                <div className="p-3.5 bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 rounded-lg space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    <Clock size={14} /> Time-slot appointments
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    1:1 meetings, consulting, and health consultations with buffer intervals.
                  </p>
                </div>

                <div className="p-3.5 bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 rounded-lg space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    <Building2 size={14} /> Nightly rentals & stays
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Vacation properties, rooms, and car hire with check-in/out and turnover days.
                  </p>
                </div>

                <div className="p-3.5 bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 rounded-lg space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                    <Wrench size={14} /> Field service dispatch
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Technician travel windows, skills matching, and automatic queue routing.
                  </p>
                </div>

                <div className="p-3.5 bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 rounded-lg space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-600 dark:text-violet-400">
                    <Users size={14} /> Group capacity sessions
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Workshops, classes, and tours with strict maximum attendee seat limits.
                  </p>
                </div>
              </div>
            </div>

            {/* Quick List of Active Configurations */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">Active booking policies</h4>
                <button
                  type="button"
                  onClick={() => setActiveTab('configs')}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  View all
                  <ChevronRight size={13} />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {configs.slice(0, 4).map(cfg => (
                  <div
                    key={cfg.id}
                    className={cn(
                      CONFIGURE_CARD,
                      'p-4 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex flex-col justify-between'
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2.5 gap-2">
                        <span className={cn(
                          'px-2 py-0.5 rounded-full text-[11px] font-medium border',
                          archetypeBadgeClass(cfg.archetype)
                        )}>
                          {formatArchetypeLabel(cfg.archetype)}
                        </span>
                        {cfg.basePrice ? (
                          <span className="text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                            ${cfg.basePrice} {cfg.currency}
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Free / custom quote</span>
                        )}
                      </div>
                      <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">{cfg.title}</h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">{cfg.description}</p>
                    </div>

                    <div className="pt-3 mt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="tabular-nums">{cfg.resourceIds.length} resource{cfg.resourceIds.length === 1 ? '' : 's'} assigned</span>
                      <button
                        type="button"
                        onClick={() => { setSimConfigId(cfg.id); setActiveTab('simulator'); }}
                        className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        Simulate <ChevronRight size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 2. BOOKING CONFIGURATIONS TAB */}
        {activeTab === 'configs' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search booking policies..."
                  className={cn(CONFIGURE_INPUT, 'pl-9 pr-8')}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {['ALL', 'APPOINTMENT', 'RENTAL', 'FIELD_SERVICE', 'CAPACITY'].map(type => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setSelectedArchetypeFilter(type)}
                    className={cn(
                      'h-8 px-3 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                      selectedArchetypeFilter === type
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
                    )}
                  >
                    {type === 'ALL' ? 'All types' : formatArchetypeLabel(type)}
                  </button>
                ))}
              </div>
            </div>

            <div className={cn(CONFIGURE_CARD, 'overflow-hidden')}>
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {filteredConfigs.map(cfg => (
                  <div key={cfg.id} className="p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30 transition-colors">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className={cn(
                          'px-2 py-0.5 rounded-full text-[11px] font-medium border',
                          archetypeBadgeClass(cfg.archetype)
                        )}>
                          {formatArchetypeLabel(cfg.archetype)}
                        </span>
                        <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">{cfg.title}</h4>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">{cfg.description}</p>

                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {cfg.slotDurationMinutes && (
                          <span className="inline-flex items-center gap-1">
                            <Clock size={12} className="text-zinc-400" />
                            {cfg.slotDurationMinutes} mins duration
                          </span>
                        )}
                        {cfg.minNights && (
                          <span className="inline-flex items-center gap-1">
                            <Building2 size={12} className="text-amber-500" />
                            Min {cfg.minNights} nights (Check-in {cfg.checkInTime})
                          </span>
                        )}
                        {cfg.turnoverBufferDays ? (
                          <span className="text-amber-600 dark:text-amber-400 font-medium">
                            +{cfg.turnoverBufferDays} day turnover buffer
                          </span>
                        ) : null}
                        {cfg.basePrice ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            ${cfg.basePrice} {cfg.currency}
                          </span>
                        ) : (
                          <span>No upfront fee</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSimConfigId(cfg.id);
                          setActiveTab('simulator');
                        }}
                        className={CONFIGURE_SECONDARY_BTN}
                      >
                        <Play size={12} className="text-emerald-600 dark:text-emerald-400" />
                        Test
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('embed');
                        }}
                        className={CONFIGURE_SECONDARY_BTN}
                      >
                        <Code size={12} className="text-indigo-600 dark:text-indigo-400" />
                        Embed
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteConfig(cfg.id)}
                        className="h-8 w-8 rounded-full inline-flex items-center justify-center text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Delete booking policy"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 3. RESOURCE POOLS TAB */}
        {activeTab === 'resources' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Registered bookable entities</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Team members, properties, rooms, vehicles, and equipment available for scheduling.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRegisterResourceOpen(true)}
                className={CONFIGURE_PRIMARY_BTN}
              >
                <Plus size={14} />
                Register resource
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {resources.map(res => (
                <div key={res.id} className={cn(CONFIGURE_CARD, 'p-4 space-y-3')}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={cn('w-2.5 h-2.5 rounded-full', res.color || 'bg-indigo-500')} />
                      <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        {formatResourceType(res.type)}
                      </span>
                    </div>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-500/25">
                      Active
                    </span>
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">{res.name}</h4>
                    {res.location && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mt-1">
                        <MapPin size={12} className="text-zinc-400 shrink-0" />
                        <span className="truncate">{res.location}</span>
                      </p>
                    )}
                  </div>

                  {res.skills && res.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {res.skills.map(s => (
                        <span key={s} className="text-[11px] font-medium px-2 py-0.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-full">
                          {s}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="pt-2.5 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="truncate max-w-[210px] tabular-nums">
                      Capacity: {res.capacity || 1} · <span className="text-indigo-600 dark:text-indigo-400 font-medium">{res.entityType === 'workforce' ? 'Workforce member' : res.entityType === 'record' ? 'Module record' : 'Custom asset'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteResource(res.id)}
                      className="text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 p-1.5 rounded-full hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Remove resource"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. AVAILABILITY & BLACKOUT RULES TAB */}
        {activeTab === 'availability' && (
          <div className="space-y-6">
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
              <ConfigureCardHeader
                icon={<Clock size={15} />}
                tone="indigo"
                title="Tenant default working hours"
                description="Applies across all time-slot and field service resources unless customized individually."
              />

              <div className="space-y-2">
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map(day => (
                  <div key={day} className="flex items-center justify-between p-2.5 bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800/80 rounded-lg text-xs">
                    <span className="font-medium text-zinc-800 dark:text-zinc-200 w-28">{day}</span>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] tabular-nums text-zinc-700 dark:text-zinc-300">09:00 AM</span>
                      <span className="text-zinc-400">to</span>
                      <span className="px-2.5 py-1 bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] tabular-nums text-zinc-700 dark:text-zinc-300">05:00 PM</span>
                    </div>
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium text-xs">Available</span>
                  </div>
                ))}
                {['Saturday', 'Sunday'].map(day => (
                  <div key={day} className="flex items-center justify-between p-2.5 bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/70 dark:border-zinc-800/80 rounded-lg text-xs opacity-65">
                    <span className="font-medium text-zinc-800 dark:text-zinc-200 w-28">{day}</span>
                    <span className="text-zinc-500 dark:text-zinc-400">Closed (Weekend)</span>
                    <span className="text-zinc-500 dark:text-zinc-400 font-medium text-xs">Unavailable</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Blackout Dates / Holidays */}
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-4')}>
              <ConfigureCardHeader
                icon={<Calendar size={15} />}
                tone="rose"
                title="Blackout & holiday dates"
                description="Dates where booking is blocked for maintenance or tenant holidays."
                actions={
                  <button
                    type="button"
                    onClick={() => setIsBlackoutModalOpen(true)}
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    <Plus size={13} />
                    Add blackout date
                  </button>
                }
              />

              <div className="space-y-2">
                {blackouts.map(bo => (
                  <div key={bo.id} className="flex items-center justify-between p-3 bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 rounded-lg text-xs">
                    <div>
                      <p className="font-semibold text-zinc-900 dark:text-white">{bo.reason}</p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">{bo.startDate} to {bo.endDate}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-medium text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 rounded-full border border-rose-200/70 dark:border-rose-500/25">
                        Blocked
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteBlackout(bo.id)}
                        className="text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 p-1.5 rounded-full hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Delete blackout date"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 5. BUILDER & EMBED CODE GENERATOR TAB */}
        {activeTab === 'embed' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Universal builder embed integration</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Use the scheduling capability across all builder surfaces in Aurora. Copy ready-to-use snippets or configure in visual builders.
              </p>
            </div>

            {/* Embedding in Workspace Pages */}
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-3')}>
              <ConfigureCardHeader
                icon={<Layers size={15} />}
                tone="indigo"
                title="1. Embed in Workspace Pages"
                actions={
                  <button
                    type="button"
                    onClick={() => copyEmbedCode(`{\n  type: 'booking-calendar',\n  title: 'Operational Schedule',\n  properties: { configId: '${configs[0]?.id}' }\n}`)}
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    <Copy size={12} />
                    Copy widget JSON
                  </button>
                }
              />
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                In the Page Engine, drop the <code className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-mono text-[11px]">booking-calendar</code> or <code className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-mono text-[11px]">dispatch-board</code> widget to give staff an operational calendar view.
              </p>
              <pre className="p-3.5 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 font-mono text-xs rounded-lg overflow-x-auto border border-zinc-200/80 dark:border-zinc-800 leading-relaxed">
{`// UniversalWidgetRenderer widget configuration
{
  type: 'booking-calendar',
  title: 'Consultations & Stays Schedule',
  properties: {
    configId: '${configs[0]?.id}',
    viewMode: 'month', // 'day' | 'week' | 'month' | 'dispatch'
    allowManualBooking: true
  }
}`}
              </pre>
            </div>

            {/* Embedding in Sites & Portals */}
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-3')}>
              <ConfigureCardHeader
                icon={<Building2 size={15} />}
                tone="amber"
                title="2. Embed in Sites & Client Portals"
                actions={
                  <button
                    type="button"
                    onClick={() => copyEmbedCode(`<BookingSlotPicker configId="${configs[0]?.id}" />`)}
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    <Copy size={12} />
                    Copy component tag
                  </button>
                }
              />
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                In Site Studio (<a href="/workspace/settings/site-builder" className="text-indigo-600 dark:text-indigo-400 hover:underline">SiteBuilderPage.tsx</a>), add the <code className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-mono text-[11px]">custom_form</code> or <code className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-mono text-[11px]">booking-slot-picker</code> widget to let public visitors book instantly.
              </p>
              <pre className="p-3.5 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 font-mono text-xs rounded-lg overflow-x-auto border border-zinc-200/80 dark:border-zinc-800 leading-relaxed">
{`<!-- Site Builder Public Booking Widget -->
<BookingSlotPicker 
  configId="${configs[1]?.id}" 
  theme="modern"
  showPricingSummary={true}
  autoHoldDurationMinutes={10} 
/>`}
              </pre>
            </div>

            {/* Embedding in Form Builder */}
            <div className={cn(CONFIGURE_CARD, 'p-5 space-y-3')}>
              <ConfigureCardHeader
                icon={<CalendarClock size={15} />}
                tone="emerald"
                title="3. Embed in Forms Library"
                actions={
                  <button
                    type="button"
                    onClick={() => copyEmbedCode(`{ id: 'appointment_slot', type: 'booking_slot', configId: '${configs[0]?.id}' }`)}
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    <Copy size={12} />
                    Copy field spec
                  </button>
                }
              />
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                In Form Studio, add a field of type <code className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-mono text-[11px]">booking_slot</code>. It queries available slots and creates an atomic hold during form filling.
              </p>
            </div>
          </div>
        )}

        {/* 6. LIVE TEST SIMULATOR TAB */}
        {activeTab === 'simulator' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                  <Play size={14} className="text-emerald-600 dark:text-emerald-400 fill-emerald-600 dark:fill-emerald-400" />
                  Interactive booking simulator
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Simulate visitor booking flows, slot calculation, temporary atomic holds, and pricing.
                </p>
              </div>

              <select
                value={simConfigId}
                onChange={(e) => setSimConfigId(e.target.value)}
                className={cn(CONFIGURE_SELECT, 'sm:w-72')}
              >
                {configs.map(c => (
                  <option key={c.id} value={c.id}>
                    [{formatArchetypeLabel(c.archetype)}] {c.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Simulator Interactive Card */}
            <div className={cn(CONFIGURE_CARD, 'p-5 sm:p-6 space-y-6')}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
                <div>
                  <span className={cn(
                    'inline-block px-2 py-0.5 rounded-full text-[11px] font-medium border',
                    archetypeBadgeClass(activeSimConfig.archetype)
                  )}>
                    {formatArchetypeLabel(activeSimConfig.archetype)}
                  </span>
                  <h4 className="text-base font-semibold text-zinc-900 dark:text-white mt-1.5">{activeSimConfig.title}</h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{activeSimConfig.description}</p>
                </div>

                {activeSimConfig.basePrice ? (
                  <div className="sm:text-right shrink-0">
                    <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Rate</span>
                    <p className="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      ${activeSimConfig.basePrice} <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">{activeSimConfig.currency}</span>
                    </p>
                  </div>
                ) : (
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 shrink-0">Free inquiry</span>
                )}
              </div>

              {/* Archetype Specific Interactive Selectors */}
              {activeSimConfig.archetype === 'APPOINTMENT' || activeSimConfig.archetype === 'FIELD_SERVICE' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Date Selector */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">1. Select date</label>
                    <input
                      type="date"
                      value={simSelectedDate}
                      onChange={(e) => setSimSelectedDate(e.target.value)}
                      className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                    />
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      Operating hours 09:00 AM – 05:00 PM with {activeSimConfig.bufferBeforeMinutes || 0}m prep buffer.
                    </p>
                  </div>

                  {/* Slot Selector */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
                      2. Available slots ({activeSimConfig.slotDurationMinutes} mins)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {['09:00 AM', '10:00 AM', '11:30 AM', '01:30 PM', '03:00 PM', '04:15 PM'].map(slot => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setSimSelectedSlot(slot)}
                          className={cn(
                            'h-9 px-2 rounded-lg text-xs font-medium tabular-nums border transition-colors text-center cursor-pointer',
                            simSelectedSlot === slot
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-indigo-400 dark:hover:border-indigo-500/60'
                          )}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : activeSimConfig.archetype === 'RENTAL' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Date Range Selector for Property */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
                      Check-in date (from {activeSimConfig.checkInTime || '14:00'})
                    </label>
                    <input
                      type="date"
                      value={simCheckIn}
                      onChange={(e) => setSimCheckIn(e.target.value)}
                      className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
                      Check-out date (until {activeSimConfig.checkOutTime || '10:00'})
                    </label>
                    <input
                      type="date"
                      value={simCheckOut}
                      onChange={(e) => setSimCheckOut(e.target.value)}
                      className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                    />
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 rounded-lg space-y-2">
                  <p className="text-xs font-semibold text-zinc-900 dark:text-white">Capacity status</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    Seats booked: <span className="font-semibold text-indigo-600 dark:text-indigo-400">8 / {activeSimConfig.maxCapacity || 15}</span> ({((8 / (activeSimConfig.maxCapacity || 15)) * 100).toFixed(0)}% full)
                  </p>
                  <div className="w-full bg-zinc-200 dark:bg-zinc-800 h-2 rounded-full overflow-hidden">
                    <div className="bg-indigo-600 h-full w-[53%] rounded-full" />
                  </div>
                </div>
              )}

              {/* Hold Acquisition & Checkout Simulation */}
              <div className="p-4 bg-zinc-50/70 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
                    Concurrency & hold engine
                  </span>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {simHoldState?.active 
                      ? 'Temporary hold is active. Slot is locked from public contention for 10 minutes.' 
                      : 'Slots are locked atomically during checkout to prevent double-booking.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {simHoldState?.active ? (
                    <span className="h-8 px-3 bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200/80 dark:border-amber-500/30 rounded-full text-xs font-medium tabular-nums inline-flex items-center gap-1.5">
                      <Clock size={13} />
                      Locked (9:45 remaining)
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleAcquireHold}
                      className={CONFIGURE_PRIMARY_BTN}
                    >
                      Test acquire hold
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSimHoldState(null);
                      toast.info('Hold released back to pool.');
                    }}
                    className={CONFIGURE_SECONDARY_BTN}
                  >
                    Release hold
                  </button>
                  <button
                    type="button"
                    onClick={handleSimConfirmBooking}
                    className="h-8 px-3.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                  >
                    <Check size={13} />
                    Book & sync to ledger
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* CREATE NEW POLICY MODAL */}
      <AuroraModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        className="max-w-lg max-h-[90vh]"
      >
        <AuroraModalHeader
          title="New booking policy"
          icon={<Sliders size={18} />}
          tone="indigo"
          onClose={() => setIsCreateModalOpen(false)}
        />

        <form onSubmit={handleCreateConfig} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Policy title</label>
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. 1-on-1 Strategy Session, Beach House Stay"
                className={CONFIGURE_INPUT}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Booking archetype</label>
              <select
                value={newArchetype}
                onChange={(e) => setNewArchetype(e.target.value as BookingArchetype)}
                className={CONFIGURE_SELECT}
              >
                <option value="APPOINTMENT">Time-Slot Appointment (1:1 Consultations, meetings)</option>
                <option value="RENTAL">Nightly Stay / Rental (Airbnb, rooms, equipment)</option>
                <option value="FIELD_SERVICE">Field Service Dispatch (On-site callouts, van jobs)</option>
                <option value="CAPACITY">Group Capacity Session (Workshops, tours)</option>
              </select>
            </div>

            {newArchetype === 'APPOINTMENT' || newArchetype === 'FIELD_SERVICE' ? (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Slot duration (minutes)</label>
                <input
                  type="number"
                  value={newDuration}
                  onChange={(e) => setNewDuration(e.target.value)}
                  className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                />
              </div>
            ) : newArchetype === 'RENTAL' ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Minimum nights</label>
                  <input
                    type="number"
                    value={newMinNights}
                    onChange={(e) => setNewMinNights(e.target.value)}
                    className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Turnover buffer (days)</label>
                  <input
                    type="number"
                    value={newTurnoverBuffer}
                    onChange={(e) => setNewTurnoverBuffer(e.target.value)}
                    className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                  />
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Base price (USD, optional)</label>
              <input
                type="number"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder="0 for free"
                className={cn(CONFIGURE_INPUT, 'tabular-nums')}
              />
            </div>
          </div>

          <AuroraModalFooter>
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(false)}
              className={AURORA_MODAL_CANCEL_BTN}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={AURORA_MODAL_PRIMARY_BTN}
            >
              Create policy
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* REGISTER RESOURCE MODAL */}
      <AuroraModal
        isOpen={isRegisterResourceOpen}
        onClose={() => setIsRegisterResourceOpen(false)}
        className="max-w-lg max-h-[90vh]"
      >
        <AuroraModalHeader
          title="Register bookable resource"
          icon={<Users size={18} />}
          tone="indigo"
          onClose={() => setIsRegisterResourceOpen(false)}
        />

        <form onSubmit={handleRegisterResourceSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Resource source</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'workforce', label: 'Workforce member' },
                  { id: 'module', label: 'Module record' },
                  { id: 'custom', label: 'Custom / asset' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      const newSource = tab.id as any;
                      setResSourceType(newSource);
                      if (newSource === 'workforce') {
                        setResType('STAFF');
                        const firstMember = members[0];
                        if (firstMember) {
                          setSelectedMemberId(firstMember.id);
                          setResName(firstMember.name || firstMember.email);
                        }
                      } else if (newSource === 'module') {
                        setResType('PROPERTY');
                        const firstMod = modules[0];
                        if (firstMod) {
                          setSelectedModuleId(firstMod.id);
                          setResName(`${firstMod.name} Item`);
                        }
                      }
                    }}
                    className={cn(
                      'h-9 px-2 rounded-lg text-xs font-medium border transition-colors text-center cursor-pointer',
                      resSourceType === tab.id
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {resSourceType === 'workforce' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Select workforce member</label>
                <select
                  value={selectedMemberId}
                  onChange={(e) => {
                    setSelectedMemberId(e.target.value);
                    const m = members.find(mem => mem.id === e.target.value);
                    if (m) setResName(m.name || m.email);
                  }}
                  className={CONFIGURE_SELECT}
                >
                  {members.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name || m.email} ({m.role || 'Member'})
                    </option>
                  ))}
                  {members.length === 0 && (
                    <option value="">No tenant members found</option>
                  )}
                </select>
              </div>
            )}

            {resSourceType === 'module' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Select target module</label>
                <select
                  value={selectedModuleId}
                  onChange={(e) => {
                    setSelectedModuleId(e.target.value);
                    const mod = modules.find(m => m.id === e.target.value);
                    if (mod) setResName(`${mod.name} Resource`);
                  }}
                  className={CONFIGURE_SELECT}
                >
                  {modules.map(mod => (
                    <option key={mod.id} value={mod.id}>
                      {mod.name} ({mod.schedulingRole || 'Standard Module'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Resource name</label>
              <input
                value={resName}
                onChange={(e) => setResName(e.target.value)}
                placeholder="e.g. John Doe, Ocean View Villa 101, Boardroom 4"
                className={CONFIGURE_INPUT}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Resource type</label>
                <select
                  value={resType}
                  onChange={(e) => setResType(e.target.value as ResourceType)}
                  className={CONFIGURE_SELECT}
                >
                  <option value="STAFF">Staff / Specialist</option>
                  <option value="PROPERTY">Property / Unit</option>
                  <option value="EQUIPMENT">Equipment / Vehicle</option>
                  <option value="SPACE">Facility / Space</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Capacity</label>
                <input
                  type="number"
                  value={resCapacity}
                  onChange={(e) => setResCapacity(Number(e.target.value))}
                  min={1}
                  className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Location / base address</label>
              <input
                value={resLocation}
                onChange={(e) => setResLocation(e.target.value)}
                placeholder="e.g. Headquarters / Remote, Level 3 Suite B"
                className={CONFIGURE_INPUT}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Skills / tags (comma separated)</label>
              <input
                value={resSkills}
                onChange={(e) => setResSkills(e.target.value)}
                placeholder="e.g. HVAC, Electrical, Advisory"
                className={CONFIGURE_INPUT}
              />
            </div>
          </div>

          <AuroraModalFooter>
            <button
              type="button"
              onClick={() => setIsRegisterResourceOpen(false)}
              className={AURORA_MODAL_CANCEL_BTN}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={AURORA_MODAL_PRIMARY_BTN}
            >
              Register to resource pool
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>

      {/* ADD BLACKOUT DATE MODAL */}
      <AuroraModal
        isOpen={isBlackoutModalOpen}
        onClose={() => setIsBlackoutModalOpen(false)}
        className="max-w-lg max-h-[90vh]"
      >
        <AuroraModalHeader
          title="Add blackout / maintenance period"
          icon={<Clock size={18} />}
          tone="rose"
          onClose={() => setIsBlackoutModalOpen(false)}
        />

        <form onSubmit={handleSaveBlackoutSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Applies to resource</label>
              <select
                value={blackoutResourceId}
                onChange={(e) => setBlackoutResourceId(e.target.value)}
                className={CONFIGURE_SELECT}
              >
                <option value="">All Resources (Global Tenant Blackout)</option>
                {resources.map(r => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({formatResourceType(r.type)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Start date</label>
                <input
                  type="date"
                  value={blackoutStart}
                  onChange={(e) => setBlackoutStart(e.target.value)}
                  className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">End date</label>
                <input
                  type="date"
                  value={blackoutEnd}
                  onChange={(e) => setBlackoutEnd(e.target.value)}
                  className={cn(CONFIGURE_INPUT, 'tabular-nums')}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Reason / description</label>
              <input
                value={blackoutReason}
                onChange={(e) => setBlackoutReason(e.target.value)}
                placeholder="e.g. Roof maintenance, Public Holiday closure, Deep clean"
                className={CONFIGURE_INPUT}
                required
              />
            </div>
          </div>

          <AuroraModalFooter>
            <button
              type="button"
              onClick={() => setIsBlackoutModalOpen(false)}
              className={AURORA_MODAL_CANCEL_BTN}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={AURORA_MODAL_DANGER_BTN}
            >
              Add blackout rule
            </button>
          </AuroraModalFooter>
        </form>
      </AuroraModal>
    </SettingsSubNavLayout>
  );
};

export default SchedulingSettings;
