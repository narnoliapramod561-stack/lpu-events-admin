import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Ban,
  RefreshCw,
  FileEdit,
} from 'lucide-react';
import { supabase, lpuClient } from './supabase';
import { useAuth } from './auth';
import { LpuLogo } from './components/common/LpuLogo';
import { FeedbackBanner } from './components/common/FeedbackBanner';
import { getEventImage, resolveDefaultEventImage } from './utils/images';
import { ProgressiveImage } from './components/ProgressiveImage';
import { StudentEventPreviewModal } from './components/superadmin/StudentEventPreviewModal';
import { AdminEventCard, mergeEditRequestToEvent } from './components/common/AdminEventCard';
import { AccessRequestsPanel } from './components/superadmin/AccessRequestsPanel';
import { ApprovedOrganizersPanel } from './components/superadmin/ApprovedOrganizersPanel';
import { getStudentEventUrl, formatEventTimeRange } from '@lpu-events/shared';

type HeadAdminTab = 'dashboard' | 'pending' | 'pending-changes' | 'access-requests' | 'approved-organizers' | 'published' | 'cancelled' | 'old-events';

interface HeadAdminAppProps {
  onLogout?: () => void;
}

interface EventRow {
  id: string;
  name: string;
  description: string;
  venue_name: string;
  start_at: string;
  end_at: string;
  status: string;
  pricing_type: string;
  price_amount: number | null;
  registration_mode: string;
  external_registration_url: string | null;
  registration_format: string | null;
  capacity_limit: number | null;
  cancellation_reason: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  super_admin_approved_at: string | null;
  head_admin_approved_at: string | null;
  banner_media_id?: string | null;
  category_id?: string | null;
  subcategory_id?: string | null;
  organization_id?: string | null;
  view_count?: number | null;
  media_assets?: { id: string; object_key: string; bucket: string } | null;
  organizations?: { id: string; name: string } | null;
  categories?: { id: string; name: string } | null;
  subcategories?: { id: string; name: string } | null;
  event_content_sections?: { id: string; section_type: string; title: string; content: string; sort_order: number }[] | null;
}

interface EditRequestRow {
  id: string;
  event_id: string;
  organization_id: string;
  proposed_payload: Record<string, any>;
  proposed_content_sections: any[] | null;
  status: string;
  created_at: string;
  events?: EventRow | null;
  organizations?: { id: string; name: string } | null;
}

const INITIAL_VISIBLE_EVENTS = 9;
const VIEW_MORE_STEP = 6;

export const HeadAdminApp: React.FC<HeadAdminAppProps> = ({ onLogout }) => {
  const { user, profile } = useAuth();
  const userEmail = profile?.email || user?.email || '';
  const displayName = profile?.display_name || (userEmail ? userEmail.split('@')[0] : 'Head Admin');

  const [activeTab, setActiveTabState] = useState<HeadAdminTab>(() => {
    try {
      const saved = sessionStorage.getItem('lpu_headadmin_active_tab') as HeadAdminTab | null;
      if (saved && ['dashboard', 'pending', 'pending-changes', 'access-requests', 'approved-organizers', 'published', 'cancelled', 'old-events'].includes(saved)) {
        return saved;
      }
    } catch {}
    return 'dashboard';
  });

  const setActiveTab = (tab: HeadAdminTab) => {
    setActiveTabState(tab);
    try {
      sessionStorage.setItem('lpu_headadmin_active_tab', tab);
    } catch {}
  };

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    if (userMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [userMenuOpen]);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('lpu_admin_theme');
      if (saved) return saved === 'dark';
      return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      if (darkMode) {
        document.documentElement.classList.add('dark');
        document.body.classList.add('dark');
        localStorage.setItem('lpu_admin_theme', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        document.body.classList.remove('dark');
        localStorage.setItem('lpu_admin_theme', 'light');
      }
    } catch {}
  }, [darkMode]);

  const [events, setEvents] = useState<EventRow[]>([]);
  const [editRequests, setEditRequests] = useState<EditRequestRow[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [pendingAccessCount, setPendingAccessCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Published tab view & filter state (matches SuperAdmin ManageEventsPanel)
  const [publishedViewMode, setPublishedViewMode] = useState<'grid' | 'table'>('grid');
  const [publishedSearch, setPublishedSearch] = useState('');
  const [publishedCategoryFilter, setPublishedCategoryFilter] = useState('ALL');
  const [publishedPricingFilter, setPublishedPricingFilter] = useState<'ALL' | 'FREE' | 'PAID'>('ALL');
  const [publishedVisibleCount, setPublishedVisibleCount] = useState(INITIAL_VISIBLE_EVENTS);
  const [sectionVisibleCounts, setSectionVisibleCounts] = useState<Record<'pending' | 'published' | 'cancelled' | 'old', number>>({
    pending: INITIAL_VISIBLE_EVENTS,
    published: INITIAL_VISIBLE_EVENTS,
    cancelled: INITIAL_VISIBLE_EVENTS,
    old: INITIAL_VISIBLE_EVENTS,
  });

  useEffect(() => {
    setPublishedVisibleCount(INITIAL_VISIBLE_EVENTS);
  }, [activeTab, publishedSearch, publishedCategoryFilter, publishedPricingFilter]);

  useEffect(() => {
    setSectionVisibleCounts((prev) => ({
      ...prev,
      pending: INITIAL_VISIBLE_EVENTS,
      cancelled: INITIAL_VISIBLE_EVENTS,
      old: INITIAL_VISIBLE_EVENTS,
    }));
  }, [activeTab]);

  const [previewEvent, setPreviewEvent] = useState<EventRow | null>(null);
  const [previewEditReq, setPreviewEditReq] = useState<EditRequestRow | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{ kind: 'event' | 'edit' | 'cancel'; id: string; name: string } | null>(null);
  const [reasonInput, setReasonInput] = useState('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const copyEventLink = (id: string, name?: string) => {
    const url = getStudentEventUrl(id, name);
    navigator.clipboard.writeText(url);
    showToast('Student link copied to clipboard!');
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [{ data: evtData, error: evtErr }, { data: reqData, error: reqErr }, { data: catsData }, { count: accessCount }] = await Promise.all([
        supabase
          .from('events')
          .select('id,name,description,venue_name,start_at,end_at,status,pricing_type,price_amount,registration_mode,external_registration_url,registration_format,capacity_limit,cancellation_reason,rejection_reason,created_at,updated_at,super_admin_approved_at,head_admin_approved_at,banner_media_id,category_id,subcategory_id,organization_id,view_count,media_assets:banner_media_id(id,object_key,bucket),organizations(id,name),categories(id,name),subcategories(id,name),event_content_sections(id,section_type,title,content,sort_order)')
          .in('status', ['PENDING_HEAD_ADMIN', 'PUBLISHED', 'CANCELLED', 'COMPLETED'])
          .order('created_at', { ascending: false }),
        supabase
          .from('event_edit_requests')
          .select('id,event_id,organization_id,proposed_payload,proposed_content_sections,status,created_at,organizations(id,name),events:event_id(id,name,description,venue_name,start_at,end_at,status,pricing_type,price_amount,registration_mode,external_registration_url,registration_format,capacity_limit,cancellation_reason,rejection_reason,created_at,updated_at,banner_media_id,category_id,subcategory_id,organization_id,view_count,media_assets:banner_media_id(id,object_key,bucket),organizations(id,name),categories(id,name),subcategories(id,name),event_content_sections(id,section_type,title,content,sort_order))')
          .eq('status', 'PENDING_HEAD_ADMIN')
          .order('created_at', { ascending: false }),
        supabase.from('categories').select('id, name').eq('is_active', true),
        supabase.from('organizer_access_requests').select('id', { count: 'exact', head: true }).eq('status', 'PENDING'),
      ]);

      if (evtErr) throw evtErr;
      if (reqErr) throw reqErr;

      setEvents((evtData || []) as unknown as EventRow[]);
      setEditRequests((reqData || []) as unknown as EditRequestRow[]);
      if (catsData) setCategories(catsData);
      if (typeof accessCount === 'number') setPendingAccessCount(accessCount);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to load Head Admin queue.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const pendingEvents = useMemo(() => events.filter((e) => e.status === 'PENDING_HEAD_ADMIN'), [events]);
  const publishedEvents = useMemo(() => {
    const nowMs = Date.now();
    return events.filter((e) => e.status === 'PUBLISHED' && new Date(e.end_at).getTime() >= nowMs);
  }, [events]);
  const cancelledEvents = useMemo(() => events.filter((e) => e.status === 'CANCELLED'), [events]);
  const oldEvents = useMemo(() => {
    const nowMs = Date.now();
    return events.filter(
      (e) => e.status === 'COMPLETED' || (e.status === 'PUBLISHED' && new Date(e.end_at).getTime() < nowMs)
    );
  }, [events]);

  const filterEventsByShowcaseControls = (list: EventRow[]) => {
    return list.filter((evt) => {
      if (publishedCategoryFilter !== 'ALL' && evt.category_id !== publishedCategoryFilter) return false;
      if (publishedPricingFilter !== 'ALL' && evt.pricing_type !== publishedPricingFilter) return false;
      if (publishedSearch.trim()) {
        const q = publishedSearch.toLowerCase();
        const matches =
          evt.name.toLowerCase().includes(q) ||
          (evt.venue_name && evt.venue_name.toLowerCase().includes(q)) ||
          (evt.organizations?.name && evt.organizations.name.toLowerCase().includes(q)) ||
          (evt.categories?.name && evt.categories.name.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });
  };

  const filteredPublishedEvents = useMemo(
    () => filterEventsByShowcaseControls(publishedEvents),
    [publishedEvents, publishedCategoryFilter, publishedPricingFilter, publishedSearch]
  );

  const filteredOldEvents = useMemo(
    () => filterEventsByShowcaseControls(oldEvents),
    [oldEvents, publishedCategoryFilter, publishedPricingFilter, publishedSearch]
  );

  const filteredCancelledEvents = useMemo(
    () => filterEventsByShowcaseControls(cancelledEvents),
    [cancelledEvents, publishedCategoryFilter, publishedPricingFilter, publishedSearch]
  );

  const pendingCount = pendingEvents.length + editRequests.length;

  const handleApproveEvent = async (event: EventRow) => {
    setBusyId(event.id);
    setFeedback(null);
    try {
      const { data, error } = await lpuClient.headAdminReviewEvent(event.id, 'APPROVE');
      if (error || data?.status === 'error') {
        throw new Error(error?.message || data?.error?.message || 'Approval failed.');
      }
      const remainingPendingCount = pendingEvents.filter((e) => e.id !== event.id).length;
      setEvents((prev) =>
        prev.map((e) => (e.id === event.id ? { ...e, status: 'PUBLISHED' } : e))
      );
      setPreviewEvent(null);
      setFeedback({ type: 'success', text: `"${event.name}" approved and published to the student portal.` });
      if (activeTab === 'pending' && remainingPendingCount === 0) {
        setActiveTab('published');
      }
      void loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not approve event.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveEditRequest = async (req: EditRequestRow) => {
    setBusyId(req.id);
    setFeedback(null);
    try {
      const { data, error } = await lpuClient.reviewEventEditRequest(req.id, 'APPROVE');
      if (error || data?.status === 'error') {
        throw new Error(error?.message || data?.error?.message || 'Edit approval failed.');
      }
      const remainingEditCount = editRequests.filter((r) => r.id !== req.id).length;
      setEditRequests((prev) => prev.filter((r) => r.id !== req.id));
      setPreviewEditReq(null);
      setFeedback({ type: 'success', text: `Edit request for "${req.proposed_payload?.name || req.events?.name}" applied and published.` });
      if (activeTab === 'pending-changes' && remainingEditCount === 0) {
        setActiveTab('published');
      }
      void loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not approve edit request.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReasonAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const trimmed = reasonInput.trim();
    if (!trimmed) {
      setFeedback({ type: 'error', text: 'Please provide a reason.' });
      return;
    }

    setBusyId(rejectTarget.id);
    setFeedback(null);
    try {
      if (rejectTarget.kind === 'event') {
        const { data, error } = await lpuClient.headAdminReviewEvent(rejectTarget.id, 'REJECT', trimmed);
        if (error || data?.status === 'error') {
          throw new Error(error?.message || data?.error?.message || 'Rejection failed.');
        }
        setFeedback({ type: 'success', text: `"${rejectTarget.name}" rejected and returned directly to Normal Admin.` });
      } else if (rejectTarget.kind === 'edit') {
        const { data, error } = await lpuClient.reviewEventEditRequest(rejectTarget.id, 'REJECT', trimmed);
        if (error || data?.status === 'error') {
          throw new Error(error?.message || data?.error?.message || 'Edit rejection failed.');
        }
        setFeedback({ type: 'success', text: `Edit request for "${rejectTarget.name}" rejected. Live event remains unchanged.` });
      } else if (rejectTarget.kind === 'cancel') {
        const { data, error } = await lpuClient.cancelEvent(rejectTarget.id, trimmed);
        if (error || data?.status === 'error') {
          throw new Error(error?.message || data?.error?.message || 'Cancellation failed.');
        }
        setFeedback({ type: 'success', text: `"${rejectTarget.name}" cancelled.` });
      }
      setRejectTarget(null);
      setReasonInput('');
      setPreviewEvent(null);
      setPreviewEditReq(null);
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Action failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const formatDate = (iso?: string | null) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return iso;
    }
  };

  const navSections: {
    group: string;
    items: { id: HeadAdminTab; label: string; icon: string; count: number }[];
  }[] = [
    {
      group: 'Main',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', count: 0 },
        { id: 'access-requests', label: 'Access Requests', icon: 'how_to_reg', count: pendingAccessCount },
        { id: 'approved-organizers', label: 'Approved Organizers', icon: 'badge', count: 0 },
        { id: 'pending', label: 'Pending Approval', icon: 'approval', count: pendingEvents.length },
        { id: 'pending-changes', label: 'Event Change Approvals', icon: 'edit_note', count: editRequests.length },
      ],
    },
    {
      group: 'Events Registry',
      items: [
        { id: 'published', label: 'Currently Published', icon: 'calendar_month', count: publishedEvents.length },
        { id: 'cancelled', label: 'Cancelled Events', icon: 'cancel', count: cancelledEvents.length },
        { id: 'old-events', label: 'Old Events', icon: 'history', count: oldEvents.length },
      ],
    },
  ];

  const getHeaderTitle = () => {
    switch (activeTab) {
      case 'dashboard': return 'Dashboard';
      case 'access-requests': return 'Access Requests';
      case 'approved-organizers': return 'Approved Organizers';
      case 'pending': return 'Pending Approval';
      case 'pending-changes': return 'Pending Event Changes Approvals';
      case 'published': return 'Currently Published';
      case 'cancelled': return 'Cancelled Events';
      case 'old-events': return 'Old Events';
      default: return 'Head Admin';
    }
  };

  const initialLetter = (displayName || userEmail || 'H').charAt(0).toUpperCase();

  const renderEventList = (list: EventRow[], mode: 'pending' | 'published' | 'cancelled' | 'old') => {
    if (list.length === 0) {
    return (
        <div className="rounded-2xl border border-dashed border-[#e2bfb0] dark:border-white/15 bg-white/50 dark:bg-[#202023]/50 p-10 text-center text-sm text-[#5a4136] dark:text-[#aeaeb2]">
          No events in this section.
        </div>
      );
    }

    const currentLimit = sectionVisibleCounts[mode] ?? INITIAL_VISIBLE_EVENTS;

    return (
      <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {list.slice(0, currentLimit).map((evt) => (
          <AdminEventCard
            key={evt.id}
            event={evt}
            onPreview={(e) => setPreviewEvent(e)}
            actions={
              mode === 'pending' ? (
                <>
                  <button
                    type="button"
                    disabled={busyId === evt.id}
                    onClick={() => handleApproveEvent(evt)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                    title="Approve & Publish"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === evt.id}
                    onClick={() => {
                      setRejectTarget({ kind: 'event', id: evt.id, name: evt.name });
                      setReasonInput('');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                    title="Reject Event"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </button>
                </>
              ) : mode === 'published' ? (
                <button
                  type="button"
                  disabled={busyId === evt.id}
                  onClick={() => {
                    setRejectTarget({ kind: 'cancel', id: evt.id, name: evt.name });
                    setReasonInput('');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/40 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors cursor-pointer"
                >
                  <Ban className="w-3.5 h-3.5" />
                  Cancel
                </button>
              ) : undefined
            }
          />
        ))}
      </div>
      {list.length > currentLimit && (
        <div className="flex justify-center pt-4">
          <button
            type="button"
            onClick={() =>
              setSectionVisibleCounts((prev) => ({
                ...prev,
                [mode]: (prev[mode] ?? INITIAL_VISIBLE_EVENTS) + VIEW_MORE_STEP,
              }))
            }
            className="px-6 py-2.5 rounded-xl bg-[#ff6b00] hover:bg-[#a04100] text-white text-xs font-bold shadow-md transition-all cursor-pointer flex items-center gap-1.5"
          >
            <span>View More ({Math.min(VIEW_MORE_STEP, list.length - currentLimit)} more)</span>
            <span className="material-symbols-outlined text-[16px]">expand_more</span>
          </button>
        </div>
      )}
      </>
    );
  };

  const renderPublishedEventsView = (mode: 'published' | 'old' | 'cancelled' = 'published') => {
    const isOldMode = mode === 'old';
    const isCancelledMode = mode === 'cancelled';
    const baseList = isCancelledMode ? cancelledEvents : isOldMode ? oldEvents : publishedEvents;
    const filteredList = isCancelledMode
      ? filteredCancelledEvents
      : isOldMode
      ? filteredOldEvents
      : filteredPublishedEvents;
    const now = new Date();
    const liveNowCount = publishedEvents.filter(
      (e) => new Date(e.start_at) <= now && new Date(e.end_at) >= now
    ).length;
    const freeCount = filteredList.filter((e) => e.pricing_type === 'FREE').length;
    const paidCount = filteredList.filter((e) => e.pricing_type === 'PAID').length;
    const totalViews = filteredList.reduce((acc, e) => acc + (e.view_count || 0), 0);

    return (
      <div className="space-y-6 select-text animate-fadeIn">
        {/* Header Banner */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span
                className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                  isCancelledMode
                    ? 'bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300'
                    : isOldMode
                    ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                    : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                }`}
              >
                {isCancelledMode ? 'Cancelled Records' : isOldMode ? 'Archived Records' : 'Visual Event Showcase'}
              </span>
              <span className="text-xs text-[#5a4136] dark:text-[#ffb693]">
                {isCancelledMode
                  ? 'Revoked & Cancelled Events'
                  : isOldMode
                  ? 'Past History'
                  : 'Live & Upcoming Campus Events'}
              </span>
            </div>

            <h2 className="text-3xl font-extrabold font-['Outfit'] text-[#261812] dark:text-[#ffede6] flex items-center gap-3">
              <span className="material-symbols-outlined text-[32px] text-[#ff6b00]">
                {isCancelledMode ? 'cancel' : isOldMode ? 'history' : 'photo_library'}
              </span>
              <span>
                {isCancelledMode
                  ? 'Cancelled Events'
                  : isOldMode
                  ? 'Past Events Archive'
                  : 'Currently Published Events'}
              </span>
            </h2>
            <p className="text-sm text-[#5a4136] dark:text-[#ffb693] mt-1">
              {isCancelledMode
                ? 'Archive of cancelled campus events, cancellation reasons, and historical impressions.'
                : isOldMode
                ? 'Complete archive of completed institutional events, historical impressions, and records.'
                : 'Visual banner showcase of all live and upcoming events currently published on the platform.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Grid vs Table View Switcher */}
            <div className="flex items-center p-1 bg-[#fee3d8]/60 dark:bg-[#3d2d26] rounded-xl border border-[#e2bfb0]/60 dark:border-[#5a4136]">
              <button
                type="button"
                onClick={() => setPublishedViewMode('grid')}
                className={`p-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  publishedViewMode === 'grid'
                    ? 'bg-white dark:bg-[#261812] text-[#ff6b00] shadow-sm font-extrabold'
                    : 'text-[#5a4136] dark:text-[#ffb693] hover:text-[#ff6b00]'
                }`}
                title="Banner Grid View"
              >
                <span className="material-symbols-outlined text-[18px]">grid_view</span>
                <span>Banner Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setPublishedViewMode('table')}
                className={`p-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  publishedViewMode === 'table'
                    ? 'bg-white dark:bg-[#261812] text-[#ff6b00] shadow-sm font-extrabold'
                    : 'text-[#5a4136] dark:text-[#ffb693] hover:text-[#ff6b00]'
                }`}
                title="Table View"
              >
                <span className="material-symbols-outlined text-[18px]">table_rows</span>
                <span>Table</span>
              </button>
            </div>
          </div>
        </div>

        {/* KPI Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-[#261812] border border-[#e2bfb0] dark:border-[#5a4136] shadow-sm flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#fee3d8] dark:bg-[#3d2d26] text-[#ff6b00] flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-[22px]">
                {isCancelledMode ? 'cancel' : isOldMode ? 'history' : 'event_available'}
              </span>
            </div>
            <div>
              <div className="text-2xl font-black font-['Outfit'] text-[#261812] dark:text-[#ffede6]">
                {baseList.length}
              </div>
              <div className="text-[11px] font-semibold text-[#5a4136] dark:text-[#ffb693]">
                {isCancelledMode ? 'Cancelled Events' : isOldMode ? 'Completed Archives' : 'Published Events'}
              </div>
            </div>
          </div>

          {!isOldMode && !isCancelledMode ? (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#261812] border border-[#e2bfb0] dark:border-[#5a4136] shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-300 flex items-center justify-center flex-shrink-0">
                <span className="material-symbols-outlined text-[22px]">sensors</span>
              </div>
              <div>
                <div className="text-2xl font-black font-['Outfit'] text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <span>{liveNowCount}</span>
                  {liveNowCount > 0 && <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />}
                </div>
                <div className="text-[11px] font-semibold text-[#5a4136] dark:text-[#ffb693]">Happening Today</div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-white dark:bg-[#261812] border border-[#e2bfb0] dark:border-[#5a4136] shadow-sm flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-300 flex items-center justify-center flex-shrink-0">
                <span className="material-symbols-outlined text-[22px]">confirmation_number</span>
              </div>
              <div>
                <div className="text-2xl font-black font-['Outfit'] text-[#261812] dark:text-[#ffede6]">
                  {freeCount}
                </div>
                <div className="text-[11px] font-semibold text-[#5a4136] dark:text-[#ffb693]">
                  {isCancelledMode ? 'Free Entry Cancelled' : 'Free Entry Archives'}
                </div>
              </div>
            </div>
          )}

          <div className="p-4 rounded-2xl bg-white dark:bg-[#261812] border border-[#e2bfb0] dark:border-[#5a4136] shadow-sm flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-300 flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-[22px]">payments</span>
            </div>
            <div>
              <div className="text-2xl font-black font-['Outfit'] text-[#261812] dark:text-[#ffede6]">{paidCount}</div>
              <div className="text-[11px] font-semibold text-[#5a4136] dark:text-[#ffb693]">Paid Ticket Events</div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#261812] border border-[#e2bfb0] dark:border-[#5a4136] shadow-sm flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-300 flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-[22px]">visibility</span>
            </div>
            <div>
              <div className="text-2xl font-black font-['Outfit'] text-[#261812] dark:text-[#ffede6]">
                {totalViews.toLocaleString()}
              </div>
              <div className="text-[11px] font-semibold text-[#5a4136] dark:text-[#ffb693]">Student Impressions</div>
            </div>
          </div>
        </div>

        {/* Filter Toolbar Card */}
        <div className="bg-white dark:bg-[#261812] border border-[#e2bfb0] dark:border-[#5a4136] rounded-2xl p-4 shadow-sm flex flex-col md:flex-row justify-between items-center gap-3">
          <div className="relative w-full md:w-96">
            <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px] text-[#5a4136] dark:text-[#ffb693]">
              search
            </span>
            <input
              type="text"
              value={publishedSearch}
              onChange={(e) => setPublishedSearch(e.target.value)}
              placeholder={
                isCancelledMode
                  ? 'Search cancelled events by name, club, venue...'
                  : isOldMode
                  ? 'Search past events by name, club, venue...'
                  : 'Search published events by name, club, venue...'
              }
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#e2bfb0] dark:border-[#5a4136] bg-[#fff8f6] dark:bg-[#1a120e] text-[#261812] dark:text-[#ffede6] text-xs font-medium outline-none focus:border-[#ff6b00] focus:ring-1 focus:ring-[#ff6b00] transition-all"
            />
            {publishedSearch && (
              <button
                type="button"
                onClick={() => setPublishedSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#5a4136] hover:text-[#261812] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
            <select
              value={publishedCategoryFilter}
              onChange={(e) => setPublishedCategoryFilter(e.target.value)}
              className="bg-[#fff8f6] dark:bg-[#1a120e] border border-[#e2bfb0] dark:border-[#5a4136] text-[#261812] dark:text-[#ffede6] text-xs font-bold rounded-xl px-3.5 py-2.5 outline-none focus:border-[#ff6b00] cursor-pointer"
            >
              <option value="ALL">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={publishedPricingFilter}
              onChange={(e) => setPublishedPricingFilter(e.target.value as any)}
              className="bg-[#fff8f6] dark:bg-[#1a120e] border border-[#e2bfb0] dark:border-[#5a4136] text-[#261812] dark:text-[#ffede6] text-xs font-bold rounded-xl px-3.5 py-2.5 outline-none focus:border-[#ff6b00] cursor-pointer"
            >
              <option value="ALL">All Pricing</option>
              <option value="FREE">Free Entry</option>
              <option value="PAID">Paid Tickets</option>
            </select>

            <span className="text-xs font-bold text-[#5a4136] dark:text-[#ffb693] whitespace-nowrap pl-2">
              Showing <strong className="text-[#ff6b00]">{Math.min(publishedVisibleCount, filteredList.length)}</strong> of {filteredList.length} events
            </span>
          </div>
        </div>

        {/* Grid or Table View */}
        {filteredList.length === 0 ? (
          <div className="bg-white dark:bg-[#261812] border border-[#e2bfb0] dark:border-[#5a4136] rounded-2xl p-16 text-center text-[#5a4136] dark:text-[#ffb693] flex flex-col items-center justify-center gap-3 shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-[#fee3d8] dark:bg-[#3d2d26] text-[#ff6b00] flex items-center justify-center">
              <span className="material-symbols-outlined text-[32px]">
                {isOldMode ? 'history_toggle_off' : 'event_busy'}
              </span>
            </div>
            <h3 className="text-lg font-bold font-['Outfit'] text-[#261812] dark:text-[#ffede6]">
              {isCancelledMode
                ? 'No Cancelled Events Found'
                : isOldMode
                ? 'No Past Events Found'
                : 'No Published Events Found'}
            </h3>
            <p className="text-xs max-w-sm">
              {publishedSearch || publishedCategoryFilter !== 'ALL' || publishedPricingFilter !== 'ALL'
                ? 'No events match your current search filters. Try resetting your query.'
                : isCancelledMode
                ? 'There are currently no cancelled events.'
                : isOldMode
                ? 'There are currently no completed or past events.'
                : 'There are currently no published events.'}
            </p>
          </div>
        ) : publishedViewMode === 'grid' ? (
          <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredList.slice(0, publishedVisibleCount).map((evt) => {
              const start = new Date(evt.start_at);
              const end = new Date(evt.end_at);
              const isCancelled = evt.status === 'CANCELLED';
              const isLive = !isCancelled && start <= now && end >= now;
              const isUpcoming = !isCancelled && start > now;
              const isEnded = !isCancelled && end < now;
              const bannerUrl = getEventImage(evt as any, 'event-card');

    return (
                <div
                  key={evt.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#e2bfb0] dark:border-[#5a4136] bg-white dark:bg-[#261812] shadow-sm hover:shadow-xl hover:border-[#ff6b00]/60 transition-all duration-300 transform hover:-translate-y-1"
                >
                  <div className="relative h-48 w-full overflow-hidden bg-[#fee3d8] dark:bg-[#3d2d26]">
                    <ProgressiveImage
                      src={bannerUrl}
                      fallbackSrc={resolveDefaultEventImage(evt as any)}
                      alt={evt.name}
                      containerClassName="h-full w-full"
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/40 pointer-events-none" />

                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="px-3 py-1 bg-white/95 dark:bg-[#261812]/95 backdrop-blur-md text-[#ff6b00] rounded-xl font-bold text-[10px] uppercase tracking-wider shadow-sm border border-[#ff6b00]/20">
                        {evt.categories?.name || 'Event'}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {isCancelled && (
                          <span className="px-2.5 py-1 rounded-xl bg-red-600/90 text-white text-[10px] font-black tracking-wide backdrop-blur-md shadow-md">
                            CANCELLED
                          </span>
                        )}
                        {isLive && (
                          <span className="px-2.5 py-1 rounded-xl bg-emerald-500 text-white text-[10px] font-black tracking-wide flex items-center gap-1.5 shadow-md">
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                            LIVE NOW
                          </span>
                        )}
                        {isUpcoming && (
                          <span className="px-2.5 py-1 rounded-xl bg-blue-600/90 text-white text-[10px] font-black tracking-wide backdrop-blur-md shadow-md">
                            UPCOMING
                          </span>
                        )}
                        {isEnded && (
                          <span className="px-2.5 py-1 rounded-xl bg-zinc-800/90 text-white text-[10px] font-bold backdrop-blur-md">
                            COMPLETED
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white text-xs font-semibold">
                      <div className="flex items-center gap-1.5 bg-black/50 backdrop-blur-md px-2.5 py-1 rounded-lg">
                        <span className="material-symbols-outlined text-[15px] text-[#ff6b00]">calendar_today</span>
                        <span>
                          {start.toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>

                      <div className="bg-black/50 backdrop-blur-md px-2.5 py-1 rounded-lg font-bold">
                        {evt.pricing_type === 'FREE' ? (
                          <span className="text-emerald-400">FREE ENTRY</span>
                        ) : (
                          <span className="text-[#ffb693]">
                            {evt.price_amount && evt.price_amount > 0 ? `₹ ${evt.price_amount}` : 'PAID'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#ff6b00] uppercase tracking-wider">
                        <span className="material-symbols-outlined text-[14px]">groups</span>
                        <span className="line-clamp-1">{evt.organizations?.name || 'LPU Organization'}</span>
                      </div>

                      <h3
                        onClick={() => setPreviewEvent(evt)}
                        className="font-extrabold font-['Outfit'] text-lg text-[#261812] dark:text-[#ffede6] line-clamp-2 group-hover:text-[#ff6b00] cursor-pointer transition-colors leading-snug"
                      >
                        {evt.name}
                      </h3>

                      <p className="text-xs text-[#5a4136] dark:text-[#ffb693] line-clamp-2 leading-relaxed">
                        {evt.description || 'No description provided.'}
                      </p>

                      {isCancelled && evt.cancellation_reason && (
                        <div className="text-[11px] text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/40 px-2.5 py-1.5 rounded-lg line-clamp-2">
                          <strong>Reason:</strong> {evt.cancellation_reason}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#e2bfb0]/50 dark:border-[#5a4136]/50 space-y-2 text-xs text-[#5a4136] dark:text-[#ffb693]">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[16px] text-[#ff6b00] flex-shrink-0">
                          schedule
                        </span>
                        <span className="font-semibold text-[#261812] dark:text-[#ffede6]">
                          {formatEventTimeRange(evt.start_at, evt.end_at)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[16px] text-[#ff6b00] flex-shrink-0">
                          location_on
                        </span>
                        <span className="line-clamp-1 font-medium">{evt.venue_name}</span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] font-bold pt-1">
                        <span className="flex items-center gap-1 text-[#5a4136] dark:text-[#ffb693]">
                          <span className="material-symbols-outlined text-[14px]">visibility</span>
                          <span>{evt.view_count || 0} student views</span>
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-[#fee3d8] dark:bg-[#3d2d26] text-[#5a4136] dark:text-[#ffb693]">
                          {evt.registration_format || 'INDIVIDUAL'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#e2bfb0]/60 dark:border-[#5a4136]/60 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewEvent(evt)}
                        className="px-3 py-2 rounded-xl bg-[#fee3d8] dark:bg-[#3d2d26] text-[#261812] dark:text-[#ffede6] hover:bg-[#ff6b00] hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                        title="View Event Details"
                      >
                        <span className="material-symbols-outlined text-[16px]">visibility</span>
                        <span>Details</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => copyEventLink(evt.id, evt.name)}
                          className="p-2 rounded-xl border border-[#e2bfb0] dark:border-[#5a4136] text-[#5a4136] dark:text-[#ffb693] hover:border-[#ff6b00] hover:text-[#ff6b00] transition-colors cursor-pointer"
                          title="Copy Student Link"
                        >
                          <span className="material-symbols-outlined text-[17px]">link</span>
                        </button>

                        {!isEnded && !isCancelled && (
                          <button
                            type="button"
                            disabled={busyId === evt.id}
                            onClick={() => {
                              setRejectTarget({ kind: 'cancel', id: evt.id, name: evt.name });
                              setReasonInput('');
                            }}
                            className="p-2 rounded-xl border border-red-200 dark:border-red-900/40 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer disabled:opacity-50"
                            title="Cancel Event"
                          >
                            <span className="material-symbols-outlined text-[17px]">cancel</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {filteredList.length > publishedVisibleCount && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setPublishedVisibleCount((prev) => prev + VIEW_MORE_STEP)}
                className="px-6 py-2.5 rounded-xl bg-[#ff6b00] hover:bg-[#a04100] text-white text-xs font-bold shadow-md transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span>View More ({Math.min(VIEW_MORE_STEP, filteredList.length - publishedVisibleCount)} more)</span>
                <span className="material-symbols-outlined text-[16px]">expand_more</span>
              </button>
            </div>
          )}
          </>
        ) : (
          /* Table View */
          <div className="bg-white dark:bg-[#261812] border border-[#e2bfb0] dark:border-[#5a4136] rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#fff1eb]/70 dark:bg-[#1a120e] text-[11px] font-bold text-[#5a4136] dark:text-[#ffb693] uppercase tracking-wider border-b border-[#e2bfb0] dark:border-[#5a4136]">
                    <th className="p-3.5 pl-5">Event & Banner</th>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5">Schedule Timeline</th>
                    <th className="p-3.5">Venue</th>
                    <th className="p-3.5">Pricing</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Views</th>
                    <th className="p-3.5 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2bfb0]/60 dark:divide-[#5a4136]/60 text-xs">
                  {filteredList.slice(0, publishedVisibleCount).map((evt) => {
                    const start = new Date(evt.start_at);
                    const end = new Date(evt.end_at);
                    const isCancelled = evt.status === 'CANCELLED';
                    const isLive = !isCancelled && start <= now && end >= now;
                    const isUpcoming = !isCancelled && start > now;
                    const isEnded = !isCancelled && end < now;
                    const bannerUrl = getEventImage(evt as any, 'thumbnail');

    return (
                      <tr
                        key={evt.id}
                        className="hover:bg-[#fff8f6] dark:hover:bg-[#3d2d26]/30 transition-colors group"
                      >
                        <td className="p-3.5 pl-5">
                          <div className="flex items-center gap-3">
                            <div className="w-14 h-11 rounded-xl overflow-hidden flex-shrink-0 border border-[#e2bfb0]/60 shadow-xs">
                              <ProgressiveImage
                                src={bannerUrl}
                                fallbackSrc={resolveDefaultEventImage(evt as any)}
                                alt={evt.name}
                                containerClassName="w-full h-full"
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div>
                              <button
                                type="button"
                                onClick={() => setPreviewEvent(evt)}
                                className="font-bold text-sm text-[#261812] dark:text-[#ffede6] hover:text-[#ff6b00] text-left line-clamp-1 cursor-pointer transition-colors"
                              >
                                {evt.name}
                              </button>
                              <div className="text-[11px] text-[#5a4136] dark:text-[#ffb693] line-clamp-1">
                                {evt.organizations?.name || 'Institutional Organizer'}
                              </div>
                              {isCancelled && evt.cancellation_reason && (
                                <div className="text-[10px] text-red-600 dark:text-red-400 line-clamp-1">
                                  Reason: {evt.cancellation_reason}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="p-3.5">
                          <span className="px-2.5 py-1 rounded-full bg-[#fee3d8] dark:bg-[#3d2d26] text-[11px] font-bold text-[#ff6b00] whitespace-nowrap">
                            {evt.categories?.name || 'General'}
                          </span>
                        </td>

                        <td className="p-3.5">
                          <div className="font-semibold text-[#261812] dark:text-[#ffede6]">
                            {start.toLocaleDateString(undefined, {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </div>
                          <div className="text-[11px] text-[#5a4136] dark:text-[#ffb693]">
                            {formatEventTimeRange(evt.start_at, evt.end_at)}
                          </div>
                        </td>

                        <td className="p-3.5">
                          <div className="flex items-center gap-1.5 text-[#261812] dark:text-[#ffede6] font-medium">
                            <span className="material-symbols-outlined text-[15px] text-[#ff6b00]">location_on</span>
                            <span className="line-clamp-1 max-w-[140px]">{evt.venue_name}</span>
                          </div>
                        </td>

                        <td className="p-3.5">
                          {evt.pricing_type === 'FREE' ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                              FREE ENTRY
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                              {evt.price_amount && evt.price_amount > 0 ? `₹ ${evt.price_amount}` : 'PAID TICKET'}
                            </span>
                          )}
                        </td>

                        <td className="p-3.5">
                          {isCancelled ? (
                            <span className="px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 text-[10px] font-bold">
                              CANCELLED
                            </span>
                          ) : isLive ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black tracking-wide flex items-center gap-1 w-fit shadow-xs">
                              <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                              LIVE NOW
                            </span>
                          ) : isUpcoming ? (
                            <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 text-[10px] font-bold">
                              UPCOMING
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[10px] font-bold">
                              COMPLETED
                            </span>
                          )}
                        </td>

                        <td className="p-3.5 font-bold text-[#261812] dark:text-[#ffede6]">
                          {(evt.view_count || 0).toLocaleString()}
                        </td>

                        <td className="p-3.5 pr-5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewEvent(evt)}
                              className="p-1.5 rounded-lg border border-[#e2bfb0] dark:border-[#5a4136] text-[#5a4136] dark:text-[#ffb693] hover:text-[#ff6b00] hover:border-[#ff6b00] transition-colors cursor-pointer"
                              title="View Details"
                            >
                              <span className="material-symbols-outlined text-[16px]">visibility</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => copyEventLink(evt.id, evt.name)}
                              className="p-1.5 rounded-lg border border-[#e2bfb0] dark:border-[#5a4136] text-[#5a4136] dark:text-[#ffb693] hover:text-[#ff6b00] hover:border-[#ff6b00] transition-colors cursor-pointer"
                              title="Copy Student Link"
                            >
                              <span className="material-symbols-outlined text-[16px]">link</span>
                            </button>
                            {!isEnded && !isCancelled && (
                              <button
                                type="button"
                                disabled={busyId === evt.id}
                                onClick={() => {
                                  setRejectTarget({ kind: 'cancel', id: evt.id, name: evt.name });
                                  setReasonInput('');
                                }}
                                className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/40 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer disabled:opacity-50"
                                title="Cancel Event"
                              >
                                <span className="material-symbols-outlined text-[16px]">cancel</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredList.length > publishedVisibleCount && (
              <div className="flex justify-center p-4 border-t border-[#e2bfb0]/60 dark:border-[#5a4136]/60">
                <button
                  type="button"
                  onClick={() => setPublishedVisibleCount((prev) => prev + VIEW_MORE_STEP)}
                  className="px-6 py-2.5 rounded-xl bg-[#ff6b00] hover:bg-[#a04100] text-white text-xs font-bold shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <span>View More ({Math.min(VIEW_MORE_STEP, filteredList.length - publishedVisibleCount)} more)</span>
                  <span className="material-symbols-outlined text-[16px]">expand_more</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderDashboardView = () => {
    const now = new Date();
    const liveNowCount = publishedEvents.filter(
      (e) => new Date(e.start_at) <= now && new Date(e.end_at) >= now
    ).length;

    const metrics = [
      {
        title: 'Pending Approval',
        count: `${pendingCount}`,
        change: pendingCount > 0 ? 'Requires Final Approval' : 'Queue Clear',
        icon: 'approval',
        onClick: () => setActiveTab('pending'),
      },
      {
        title: 'Published Events',
        count: `${publishedEvents.length}`,
        change: `${liveNowCount} Live Now on Student Web`,
        icon: 'public',
        onClick: () => setActiveTab('published'),
      },
    ];

    return (
      <div className="space-y-8 animate-fadeIn">
        {/* Welcome Banner */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div>
            <h2 className="text-3xl font-extrabold font-['Outfit'] text-[#261812] dark:text-[#ffede6]">
              Welcome back, Admin.
            </h2>
            <p className="text-base text-[#5a4136] dark:text-[#ffb693] mt-1">
              Here is an overview of event approvals and published events across LPU Events.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className="bg-[#ff6b00] hover:bg-[#a04100] text-white px-5 py-2 rounded-full text-sm font-bold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">approval</span>
              <span>Review Pending ({pendingCount})</span>
            </button>
          </div>
        </div>

        {/* Metrics Bento Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {metrics.map((m, idx) => (
            <div
              key={idx}
              onClick={m.onClick}
              className="bg-white dark:bg-[#261812] rounded-2xl p-6 border border-[#e2bfb0] dark:border-[#5a4136] shadow-xs flex flex-col justify-between min-h-[148px] hover:border-[#ff6b00] hover:shadow-sm transition-all cursor-pointer group"
            >
              <div className="flex justify-between items-start">
                <p className="text-sm font-semibold text-[#5a4136] dark:text-[#ffb693] group-hover:text-[#ff6b00] transition-colors">
                  {m.title}
                </p>
                <div className="w-9 h-9 rounded-xl bg-[#ff6b00]/10 flex items-center justify-center text-[#ff6b00] shrink-0">
                  <span className="material-symbols-outlined text-[20px]">{m.icon}</span>
                </div>
              </div>
              <div>
                <h3 className="text-3xl font-extrabold font-['Outfit'] text-[#261812] dark:text-[#ffede6] mt-3">
                  {m.count}
                </h3>
                <p className="text-xs font-semibold text-[#0062a1] dark:text-[#059eff] mt-1 flex items-center gap-1">
                  {m.change}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* 1. Pending Event Approvals & 2. Pending Event Changes Approvals */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Pending Event Approvals */}
          <div className="bg-white dark:bg-[#261812] border border-[#e2bfb0] dark:border-[#5a4136] rounded-2xl p-6 shadow-xs flex flex-col">
            <div className="flex justify-between items-center pb-3 border-b border-[#e2bfb0]/60 dark:border-[#5a4136]/60 mb-4">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#ff6b00]">approval</span>
                <h3 className="text-lg font-bold font-['Outfit'] text-[#261812] dark:text-[#ffede6]">
                  Pending Event Approvals ({pendingEvents.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('pending')}
                className="text-xs font-bold text-[#ff6b00] hover:underline cursor-pointer"
              >
                View All →
              </button>
            </div>

            {pendingEvents.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#5a4136] dark:text-[#ffb693]">
                No new events waiting for final approval.
              </div>
            ) : (
              <div className="divide-y divide-[#e2bfb0]/50 dark:divide-[#5a4136]/50">
                {pendingEvents.slice(0, 5).map((evt) => (
                  <div key={evt.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#261812] dark:text-[#ffede6] truncate">{evt.name}</p>
                      <p className="text-xs text-[#5a4136] dark:text-[#ffb693] truncate">
                        {evt.organizations?.name || 'Organization'} · {evt.venue_name} · {formatDate(evt.start_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewEvent(evt)}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border border-[#e2bfb0] dark:border-[#5a4136] text-[#5a4136] dark:text-[#ffb693] hover:border-[#ff6b00] hover:text-[#ff6b00] transition-colors cursor-pointer"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        disabled={busyId === evt.id}
                        onClick={() => handleApproveEvent(evt)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === evt.id}
                        onClick={() => {
                          setRejectTarget({ kind: 'event', id: evt.id, name: evt.name });
                          setReasonInput('');
                        }}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pending Event Changes Approvals */}
          <div className="bg-white dark:bg-[#261812] border border-[#e2bfb0] dark:border-[#5a4136] rounded-2xl p-6 shadow-xs flex flex-col">
            <div className="flex justify-between items-center pb-3 border-b border-[#e2bfb0]/60 dark:border-[#5a4136]/60 mb-4">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-amber-500">edit_note</span>
                <h3 className="text-lg font-bold font-['Outfit'] text-[#261812] dark:text-[#ffede6]">
                  Pending Event Changes Approvals ({editRequests.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('pending-changes')}
                className="text-xs font-bold text-[#ff6b00] hover:underline cursor-pointer"
              >
                View All →
              </button>
            </div>

            {editRequests.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#5a4136] dark:text-[#ffb693]">
                No pending event edit requests.
              </div>
            ) : (
              <div className="divide-y divide-[#e2bfb0]/50 dark:divide-[#5a4136]/50">
                {editRequests.slice(0, 5).map((req) => (
                  <div key={req.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#261812] dark:text-[#ffede6] truncate">
                        {req.proposed_payload?.name || req.events?.name}
                      </p>
                      <p className="text-xs text-[#5a4136] dark:text-[#ffb693] truncate">
                        {req.organizations?.name || 'Organization'} · Live: {req.events?.name}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewEditReq(req)}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border border-[#e2bfb0] dark:border-[#5a4136] text-[#5a4136] dark:text-[#ffb693] hover:border-[#ff6b00] hover:text-[#ff6b00] transition-colors cursor-pointer"
                      >
                        Compare
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleApproveEditRequest(req)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => {
                          setRejectTarget({
                            kind: 'edit',
                            id: req.id,
                            name: req.proposed_payload?.name || req.events?.name || 'Event',
                          });
                          setReasonInput('');
                        }}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={`min-h-screen flex font-['Inter'] transition-colors duration-300 relative z-10 ${darkMode ? 'dark bg-transparent text-white' : 'bg-transparent text-[#261812]'}`}>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#261812] text-white px-4 py-2.5 rounded-xl shadow-xl border border-[#ff6b00]/40 flex items-center gap-2 text-sm font-semibold animate-bounce">
          <span className="material-symbols-outlined text-[18px] text-[#ff6b00]">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}
      {/* Mobile Backdrop Overlay */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 md:hidden animate-fadeIn"
          style={{ animationDuration: '200ms' }}
        />
      )}

      {/* Docked Sidebar (Matches SuperAdminSidebar) */}
      <aside
        className={`
          flex flex-col py-4 w-[280px] shrink-0 bg-[#ffeae1] dark:bg-[#1c1c1e] border-r border-[#e2bfb0] dark:border-white/10 shadow-sm overflow-y-auto
          ${mobileMenuOpen
            ? 'fixed inset-y-0 left-0 z-50 h-full shadow-2xl'
            : 'hidden md:flex h-screen sticky top-0 z-30'
          }
        `}
      >
        {/* Brand Logo Header */}
        <div className="px-4 pb-5 pt-3 flex items-center justify-between border-b border-[#e2bfb0]/40 dark:border-white/10">
          <div className="flex items-center gap-3.5 min-w-0">
            <LpuLogo className="w-16 h-16 sm:w-[72px] sm:h-[72px] shrink-0" size={72} />
            <div className="min-w-0">
              <h1 className="text-xl font-black font-['Outfit'] text-[#261812] dark:text-white tracking-tight leading-tight">LPU Events</h1>
              <p className="text-[11px] font-bold text-[#a04100] dark:text-orange-400 uppercase tracking-wider mt-0.5 whitespace-nowrap">Head Admin Portal</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-[#5a4136] dark:text-[#aeaeb2] hover:bg-[#fee3d8] dark:hover:bg-white/10"
            title="Close Sidebar"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Navigation Sections */}
        <nav className="flex-1 px-3 py-4 space-y-4">
          {navSections.map((sec, idx) => (
            <div key={idx}>
              <span className="px-3 text-[11px] font-bold text-[#5a4136]/70 dark:text-[#8e8e93] uppercase tracking-wider">
                {sec.group}
              </span>
              <div className="mt-1 space-y-1">
                {sec.items.map((item) => {
                  const isActive = activeTab === item.id;
    return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold text-left transition-all duration-200 outline-none focus:outline-none cursor-pointer ${
                        isActive
                          ? 'bg-[#fee3d8] dark:bg-orange-500/15 text-[#a04100] dark:text-orange-400 border-l-4 border-[#ff6b00] shadow-sm font-bold scale-[0.99]'
                          : 'text-[#5a4136] dark:text-[#aeaeb2] hover:text-[#a04100] dark:hover:text-white hover:bg-[#f8ddd2]/60 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="material-symbols-outlined text-[20px] shrink-0"
                          style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
                        >
                          {item.icon}
                        </span>
                        <span className="truncate whitespace-nowrap">{item.label}</span>
                      </div>

                      {item.count > 0 && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm ${
                          isActive || item.id === 'pending' || item.id === 'pending-changes'
                            ? 'bg-[#ff6b00] text-white'
                            : 'bg-[#e2bfb0]/50 dark:bg-white/10 text-[#5a4136] dark:text-[#aeaeb2]'
                        }`}>
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="px-4 pt-3 border-t border-[#e2bfb0]/40 dark:border-white/10">
          <p className="text-[11px] font-semibold text-[#5a4136]/80 dark:text-[#8e8e93]">
            Final Publishing Authority
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Sticky Top Header (Matches AdminHeader) */}
        <header className="sticky top-0 z-40 flex justify-between items-center w-full px-4 sm:px-6 md:px-8 h-20 bg-[#fff8f6]/90 dark:bg-[#1c1c1e]/90 backdrop-blur-md border-b border-[#e2bfb0] dark:border-white/10 shadow-sm">
          {/* Breadcrumb Context & Mobile Hamburger */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 -ml-1 rounded-lg text-[#5a4136] dark:text-[#aeaeb2] hover:bg-[#fee3d8] dark:hover:bg-white/10 transition-colors cursor-pointer"
              title="Open Navigation Menu"
            >
              <span className="material-symbols-outlined text-[24px]">menu</span>
            </button>
            <span className="text-sm text-[#5a4136] dark:text-[#aeaeb2] hidden md:inline">Head Admin</span>
            <span className="text-sm text-[#8e7164] dark:text-[#8e8e93] hidden md:inline material-symbols-outlined text-[16px]">chevron_right</span>
            <span className="text-lg font-bold font-['Outfit'] text-[#261812] dark:text-white">{getHeaderTitle()}</span>
          </div>

          {/* Top Right: Refresh + Theme Toggle + Account Avatar + Logout */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="h-9 px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold border border-[#e2bfb0] dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-[#5a4136] dark:text-[#aeaeb2] hover:text-[#261812] dark:hover:text-white hover:bg-[#fee3d8] dark:hover:bg-white/10 transition-colors cursor-pointer shadow-xs disabled:opacity-50"
              title="Refresh queue"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="w-9 h-9 rounded-full flex items-center justify-center border border-[#e2bfb0] dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-[#5a4136] dark:text-[#aeaeb2] hover:text-[#261812] dark:hover:text-white hover:bg-[#fee3d8] dark:hover:bg-white/10 transition-colors cursor-pointer shadow-xs active:scale-95"
              title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              <span className="material-symbols-outlined text-[18px]">
                {darkMode ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            {(userEmail || displayName) && (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="w-9 h-9 rounded-full bg-[#ff6b00] text-white flex items-center justify-center font-bold text-sm shadow-sm hover:opacity-90 transition-opacity cursor-pointer focus:outline-none"
                  title="Account Options"
                >
                  {initialLetter}
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-[#202023] border border-[#e2bfb0] dark:border-white/10 shadow-xl py-2 z-50">
                    <div className="px-4 py-2.5 border-b border-[#e2bfb0]/40 dark:border-white/10">
                      <p className="text-xs font-bold text-[#261812] dark:text-white truncate">{displayName || 'Head Admin'}</p>
                      <p className="text-[11px] text-[#5a4136] dark:text-[#aeaeb2] truncate mt-0.5" title={userEmail}>{userEmail}</p>
                      <span className="inline-block mt-1 text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/40 text-[#ff6b00] dark:text-orange-400 uppercase tracking-wider">
                        Head Admin
                      </span>
                    </div>
                    {onLogout && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs font-bold text-[#ba1a1a] dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors text-left cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">logout</span>
                        <span>Sign Out</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="w-9 h-9 rounded-full flex items-center justify-center border border-red-500/25 bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 transition-colors cursor-pointer shadow-xs active:scale-95 shrink-0"
                title="Logout"
                aria-label="Logout"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 md:p-8 overflow-x-hidden space-y-6">
          {feedback && (
            <FeedbackBanner
              type={feedback.type}
              message={feedback.text}
              onClose={() => setFeedback(null)}
              className="rounded-2xl"
            />
          )}

          {loading ? (
            <div className="py-16 text-center text-sm text-[#5a4136] dark:text-[#aeaeb2]">Loading events...</div>
          ) : activeTab === 'dashboard' ? (
            renderDashboardView()
          ) : activeTab === 'pending' ? (
            <div className="space-y-8">
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#5a4136]/80 dark:text-[#8e8e93]">
                  New Events Awaiting Final Approval ({pendingEvents.length})
                </h2>
                {renderEventList(pendingEvents, 'pending')}
              </section>
            </div>
          ) : activeTab === 'pending-changes' ? (
            <div className="space-y-8">
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#5a4136]/80 dark:text-[#8e8e93]">
                  Published Event Edit Requests ({editRequests.length})
                </h2>
                {editRequests.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#e2bfb0] dark:border-white/15 bg-white/50 dark:bg-[#202023]/50 p-8 text-center text-sm text-[#5a4136] dark:text-[#aeaeb2]">
                    No pending edit requests.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {editRequests.map((req) => (
                      <AdminEventCard
                        key={req.id}
                        event={mergeEditRequestToEvent(req)}
                        badgeLabel="EDIT REQUEST"
                        onPreview={(e) => setPreviewEvent(e)}
                        actions={
                          <>
                            <button
                              type="button"
                              onClick={() => setPreviewEditReq(req)}
                              className="p-2 rounded-xl border border-[#e2bfb0] dark:border-[#5a4136] text-[#5a4136] dark:text-[#ffb693] hover:border-[#ff6b00] hover:text-[#ff6b00] transition-colors cursor-pointer"
                              title="Compare Changes"
                            >
                              <FileEdit className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => handleApproveEditRequest(req)}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                              title="Approve & Update Live"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() => {
                                setRejectTarget({
                                  kind: 'edit',
                                  id: req.id,
                                  name: req.proposed_payload?.name || req.events?.name || 'Event',
                                });
                                setReasonInput('');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                              title="Reject Edit Request"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        }
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : activeTab === 'published' ? (
            renderPublishedEventsView('published')
          ) : activeTab === 'cancelled' ? (
            renderPublishedEventsView('cancelled')
          ) : activeTab === 'access-requests' ? (
            <AccessRequestsPanel onNavigateToApproved={() => setActiveTab('approved-organizers')} />
          ) : activeTab === 'approved-organizers' ? (
            <ApprovedOrganizersPanel />
          ) : (
            renderPublishedEventsView('old')
          )}
        </main>
      </div>

      {/* Student-Parity Event Details Preview Modal */}
      <StudentEventPreviewModal
        event={previewEvent}
        onClose={() => setPreviewEvent(null)}
        onCopyLink={copyEventLink}
      />

      {/* Edit Request Comparison Modal */}
      {previewEditReq && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#202023] rounded-2xl max-w-3xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 border border-[#e2bfb0] dark:border-white/10 shadow-2xl">
            <div className="flex items-start justify-between">
              <h2 className="text-lg font-bold font-['Outfit'] text-[#261812] dark:text-white">Compare Live vs. Proposed Changes</h2>
              <button
                type="button"
                onClick={() => setPreviewEditReq(null)}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#e2bfb0] dark:border-white/10 text-[#5a4136] dark:text-[#aeaeb2] hover:bg-[#fee3d8]/60 dark:hover:bg-white/10 cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="grid md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-[#e2bfb0]/70 dark:border-white/10 space-y-2">
                <div className="font-bold text-[#5a4136] dark:text-[#8e8e93] uppercase">Current Live</div>
                <div><strong>Title:</strong> {previewEditReq.events?.name}</div>
                <div><strong>Venue:</strong> {previewEditReq.events?.venue_name}</div>
                <div><strong>Start:</strong> {formatDate(previewEditReq.events?.start_at)}</div>
                <div><strong>End:</strong> {formatDate(previewEditReq.events?.end_at)}</div>
                <div><strong>Description:</strong> {previewEditReq.events?.description}</div>
              </div>
              <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 space-y-2">
                <div className="font-bold text-amber-700 dark:text-amber-300 uppercase">Proposed Update</div>
                <div><strong>Title:</strong> {previewEditReq.proposed_payload?.name}</div>
                <div><strong>Venue:</strong> {previewEditReq.proposed_payload?.venue_name}</div>
                <div><strong>Start:</strong> {formatDate(previewEditReq.proposed_payload?.start_at)}</div>
                <div><strong>End:</strong> {formatDate(previewEditReq.proposed_payload?.end_at)}</div>
                <div><strong>Description:</strong> {previewEditReq.proposed_payload?.description}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject / Cancel Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReasonAction}
            className="bg-white dark:bg-[#202023] rounded-2xl max-w-md w-full p-6 space-y-4 border border-[#e2bfb0] dark:border-white/10 shadow-2xl"
          >
            <h2 className="text-base font-bold font-['Outfit'] text-[#261812] dark:text-white">
              {rejectTarget.kind === 'cancel' ? 'Cancel Published Event' : 'Reject & Return to Normal Admin'}
            </h2>
            <p className="text-xs text-[#5a4136] dark:text-[#aeaeb2]">{rejectTarget.name}</p>
            <textarea
              required
              rows={3}
              value={reasonInput}
              onChange={(e) => setReasonInput(e.target.value)}
              placeholder={rejectTarget.kind === 'cancel' ? 'Enter cancellation reason...' : 'Enter rejection reason for the Normal Admin...'}
              className="w-full rounded-xl border border-[#e2bfb0] dark:border-white/10 bg-[#fff8f6] dark:bg-[#1c1c1e] p-3 text-sm text-[#261812] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ff6b00]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#e2bfb0] dark:border-white/10 text-[#5a4136] dark:text-[#aeaeb2] hover:bg-[#fee3d8]/60 dark:hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === rejectTarget.id}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
