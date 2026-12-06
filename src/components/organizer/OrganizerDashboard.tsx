import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../supabase';
import { useAuth } from '../../auth';
import { 
  PlusCircle, 
  MapPin, 
  Eye, 
  Layers, 
  Search, 
  ArrowUpRight, 
  Sparkles,
  CalendarCheck,
  TrendingUp,
  Calendar,
  Clock,
  Link,
  Edit,
  CheckCircle2
} from 'lucide-react';
import { EmptyState } from '../shell/EmptyState';
import { LoadingSpinner } from '../shell/LoadingState';
import { getEventImage, resolveDefaultEventImage } from '../../utils/images';
import { ProgressiveImage } from '../ProgressiveImage';
import { StudentEventPreviewModal } from '../superadmin/StudentEventPreviewModal';
import { mergeEditRequestToEvent } from '../common/AdminEventCard';
import { getStudentEventUrl, formatEventTime, formatEventTimeRange } from '@lpu-events/shared';

interface OrganizerDashboardProps {
  onSelectEvent: (eventId: string) => void;
  onCreateEventTrigger: () => void;
  mode?: 'all' | 'active' | 'past' | 'pending';
  initialStatusFilter?: 'ALL' | 'ACTIVE' | 'COMPLETED';
}

const INITIAL_VISIBLE_EVENTS = 9;
const VIEW_MORE_STEP = 6;

export const OrganizerDashboard: React.FC<OrganizerDashboardProps> = ({
  onSelectEvent,
  onCreateEventTrigger,
  mode = 'all',
  initialStatusFilter = 'ALL'
}) => {
  const { profile } = useAuth();
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [previewEvent, setPreviewEvent] = useState<any | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'COMPLETED'>(
    mode === 'active' ? 'ACTIVE' : mode === 'past' ? 'COMPLETED' : initialStatusFilter
  );
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_EVENTS);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_EVENTS);
  }, [mode, searchQuery, statusFilter]);

  useEffect(() => {
    if (mode === 'active') setStatusFilter('ACTIVE');
    else if (mode === 'past') setStatusFilter('COMPLETED');
    else setStatusFilter(initialStatusFilter);
  }, [mode, initialStatusFilter]);

  const fetchEvents = async () => {
    if (!profile?.org_id) return;
    setLoading(true);
    try {
      const nowIso = new Date().toISOString();
      if (mode === 'pending') {
        const [evtRes, editRes] = await Promise.all([
          supabase
            .from('events')
            .select('id, name, description, start_at, end_at, venue_name, registration_mode, pricing_type, price_amount, external_registration_url, registration_format, banner_media_id, cancellation_reason, rejection_reason, media_assets:banner_media_id(id, object_key, bucket), status, view_count, category_id, subcategory_id, organization_id, created_at, updated_at, organizations(id, name), categories(id, name), subcategories(id, name), event_content_sections(id, section_type, title, content, sort_order)')
            .eq('organization_id', profile.org_id)
            .in('status', ['PENDING_SUPER_ADMIN', 'PENDING_HEAD_ADMIN'])
            .order('created_at', { ascending: false })
            .limit(200),
          supabase
            .from('event_edit_requests')
            .select('id, event_id, proposed_payload, proposed_content_sections, status, created_at, organizations(id, name), events:event_id(id, name, description, start_at, end_at, venue_name, registration_mode, pricing_type, price_amount, external_registration_url, registration_format, banner_media_id, cancellation_reason, rejection_reason, media_assets:banner_media_id(id, object_key, bucket), status, view_count, category_id, subcategory_id, organization_id, created_at, updated_at, organizations(id, name), categories(id, name), subcategories(id, name), event_content_sections(id, section_type, title, content, sort_order))')
            .eq('organization_id', profile.org_id)
            .in('status', ['PENDING_SUPER_ADMIN', 'PENDING_HEAD_ADMIN'])
            .order('created_at', { ascending: false })
            .limit(200),
        ]);

        if (evtRes.error) throw evtRes.error;
        if (editRes.error) throw editRes.error;

        const mappedEdits = (editRes.data || []).map((req: any) => ({
          ...mergeEditRequestToEvent(req),
          status: req.status,
          created_at: req.created_at,
          _isEditRequest: true,
          _editRequestId: req.id,
        }));

        const combined = [...(evtRes.data || []), ...mappedEdits].sort(
          (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
        );
        setEvents(combined);
      } else {
        let query = supabase
          .from('events')
          .select('id, name, description, start_at, end_at, venue_name, registration_mode, pricing_type, price_amount, external_registration_url, registration_format, banner_media_id, cancellation_reason, rejection_reason, media_assets:banner_media_id(id, object_key, bucket), status, view_count, category_id, subcategory_id, organization_id, created_at, updated_at, organizations(id, name), categories(id, name), subcategories(id, name), event_content_sections(id, section_type, title, content, sort_order)')
          .eq('organization_id', profile.org_id);

        if (mode === 'past') {
          query = query.or(`status.in.(COMPLETED,CANCELLED),end_at.lt.${nowIso}`).order('start_at', { ascending: false });
        } else if (mode === 'active') {
          query = query.eq('status', 'PUBLISHED').gte('end_at', nowIso).order('start_at', { ascending: true });
        } else {
          query = query.order('start_at', { ascending: false });
        }

        const { data, error } = await query.limit(200);
        if (error) throw error;
        setEvents(data || []);
      }
    } catch (err) {
      console.error('Failed to load organizer events:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, [profile, mode]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const copyEventLink = (id: string, name?: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const url = getStudentEventUrl(id, name);
    navigator.clipboard.writeText(url);
    showToast('Student link copied to clipboard!');
  };

  const now = new Date();
  const activeEvents = events.filter(
    (e) =>
      e.status === 'PUBLISHED' &&
      new Date(e.end_at) >= now
  );
  const completedEvents = events.filter(
    (e) =>
      (e.status === 'COMPLETED' || (e.status === 'PUBLISHED' && new Date(e.end_at) < now))
  );
  const totalViews = events.reduce((sum, e) => sum + (e.view_count || 0), 0);

  const filteredEvents = useMemo(() => {
    const curTime = new Date().getTime();
    return events.filter(evt => {
      const endTimestamp = new Date(evt.end_at).getTime();
      const isEvtActive = endTimestamp >= curTime && evt.status === 'PUBLISHED';
      const isEvtPast = evt.status === 'COMPLETED' || evt.status === 'CANCELLED' || (evt.status === 'PUBLISHED' && endTimestamp < curTime);
      const isEvtPending = evt.status === 'PENDING_SUPER_ADMIN' || evt.status === 'PENDING_HEAD_ADMIN';

      // Strict mode checks
      if (mode === 'active' && !isEvtActive) return false;
      if (mode === 'past' && !isEvtPast) return false;
      if (mode === 'pending' && !isEvtPending) return false;

      // Tab filter check for general dashboard mode
      if (mode === 'all') {
        if (statusFilter === 'ACTIVE' && !isEvtActive) return false;
        if (statusFilter === 'COMPLETED' && !isEvtPast) return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches = 
          evt.name.toLowerCase().includes(q) ||
          (evt.venue_name && evt.venue_name.toLowerCase().includes(q)) ||
          (evt.categories?.name && evt.categories.name.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });
  }, [events, mode, statusFilter, searchQuery]);

  const getHeaderTitle = () => {
    if (mode === 'active') return 'All Active Events';
    if (mode === 'past') return 'Past Events Archive';
    if (mode === 'pending') return 'Pending Approval';
    return 'Welcome back admin';
  };

  const getHeaderDescription = () => {
    if (mode === 'active') return 'Visual banner showcase of live and upcoming events published by your club.';
    if (mode === 'past') return 'Archive of completed events and student view records.';
    if (mode === 'pending') return 'Events submitted by your club awaiting Super Admin or Head Admin approval.';
    return "Overview of your club's published events, student pageviews, and registrations.";
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#261812] text-white px-4 py-2.5 rounded-xl shadow-xl border border-[#ff6b00]/40 flex items-center gap-2 text-sm font-semibold animate-bounce">
          <CheckCircle2 size={18} color="#ff6b00" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="page-header-row">
        <div>
          <h2 className="page-title">
            {getHeaderTitle()}
          </h2>
          <p className="page-description">
            {getHeaderDescription()}
          </p>
        </div>

        <button className="btn btn-primary" onClick={onCreateEventTrigger}>
          <PlusCircle size={16} />
          <span>Create New Event</span>
        </button>
      </div>

      {/* 4 Stat KPI Cards - ONLY on Dashboard Overview (mode === 'all') */}
      {mode === 'all' && (
        <div className="stat-grid">
          <div className="stat-card">
            <div className="stat-card-header">
              <span className="stat-card-title">Total Events</span>
              <div className="stat-card-icon-box">
                <Layers size={18} />
              </div>
            </div>
            <div className="stat-card-value">{events.length}</div>
            <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>All-time registered events</span>
          </div>

          <div className="stat-card">
            <div className="stat-card-header">
              <span className="stat-card-title">Live & Upcoming</span>
              <div className="stat-card-icon-box" style={{ color: 'var(--success)', backgroundColor: 'var(--success-subtle)' }}>
                <Sparkles size={18} />
              </div>
            </div>
            <div className="stat-card-value" style={{ color: 'var(--success)' }}>{activeEvents.length}</div>
            <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Currently active on portal</span>
          </div>

          <div className="stat-card">
            <div className="stat-card-header">
              <span className="stat-card-title">Completed Archives</span>
              <div className="stat-card-icon-box" style={{ color: 'var(--info)', backgroundColor: 'var(--info-subtle)' }}>
                <CalendarCheck size={18} />
              </div>
            </div>
            <div className="stat-card-value">{completedEvents.length}</div>
            <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Events finished</span>
          </div>

          <div className="stat-card">
            <div className="stat-card-header">
              <span className="stat-card-title">Total Pageviews</span>
              <div className="stat-card-icon-box" style={{ color: 'var(--accent-primary)', backgroundColor: 'var(--accent-subtle)' }}>
                <TrendingUp size={18} />
              </div>
            </div>
            <div className="stat-card-value">{totalViews.toLocaleString()}</div>
            <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Cumulative student pageviews</span>
          </div>
        </div>
      )}

      {/* Main Section for Active & Past Events (Visual Banner Cards Showcase) */}
      {mode !== 'all' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Toolbar with Search and count */}
          <div className="card-box" style={{ padding: '12px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div className="search-input-wrapper" style={{ minWidth: '280px', flex: 1 }}>
              <Search size={15} className="search-input-icon" />
              <input
                type="text"
                placeholder={`Search ${mode === 'past' ? 'past' : mode === 'pending' ? 'pending' : 'active'} events by title, venue...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="form-input search-input"
                style={{ padding: '8px 12px 8px 36px', fontSize: '13px' }}
              />
            </div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)' }}>
              Showing <strong style={{ color: 'var(--accent-primary)' }}>{Math.min(visibleCount, filteredEvents.length)}</strong> of {filteredEvents.length} {mode === 'past' ? 'past' : mode === 'pending' ? 'pending' : 'active'} events
            </div>
          </div>

          {/* Loading / Empty / Visual Banner Cards Grid */}
          {loading ? (
            <LoadingSpinner message={`Fetching ${mode === 'past' ? 'past' : mode === 'pending' ? 'pending' : 'active'} event banners...`} />
          ) : filteredEvents.length === 0 ? (
            <EmptyState
              title={mode === 'past' ? 'No Past Events Found' : mode === 'pending' ? 'No Pending Events' : 'No Active Events Found'}
              description={searchQuery ? 'No events match your current filter query.' : mode === 'past' ? 'Your club has no archived past events.' : mode === 'pending' ? 'You have no events currently awaiting approval.' : 'You have no live active events published yet.'}
              actionLabel={(mode === 'active' || mode === 'pending') && !searchQuery ? '+ Create New Event' : undefined}
              onAction={(mode === 'active' || mode === 'pending') && !searchQuery ? onCreateEventTrigger : undefined}
            />
          ) : (
            <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px' }}>
              {filteredEvents.slice(0, visibleCount).map((evt) => {
                const start = new Date(evt.start_at);
                const end = new Date(evt.end_at);
                const isCancelled = evt.status === 'CANCELLED';
                const isRejected = evt.status === 'REJECTED';
                const isPendingSuper = evt.status === 'PENDING_SUPER_ADMIN';
                const isPendingHead = evt.status === 'PENDING_HEAD_ADMIN';
                const isLive = !isCancelled && start <= now && end >= now && evt.status === 'PUBLISHED';
                const isUpcoming = !isCancelled && start > now && evt.status === 'PUBLISHED';
                const isEnded = !isCancelled && !isRejected && !isPendingSuper && !isPendingHead && (end < now || evt.status === 'COMPLETED');
                const bannerUrl = getEventImage(evt, 'event-card');

                return (
                  <div
                    key={evt._editRequestId ? `edit-${evt._editRequestId}` : evt.id}
                    className="card-box"
                    style={{
                      padding: 0,
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    {/* Event Banner Image with Overlays */}
                    <div style={{ position: 'relative', height: '180px', width: '100%', overflow: 'hidden', backgroundColor: 'var(--bg-base)' }}>
                      <ProgressiveImage
                        src={bannerUrl}
                        fallbackSrc={resolveDefaultEventImage(evt)}
                        alt={evt.name}
                        containerClassName="w-full h-full"
                        className="w-full h-full object-cover"
                      />
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          background: 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.1) 60%, rgba(0,0,0,0.4) 100%)'
                        }}
                      />
                      
                      {/* Floating Badges */}
                      <div style={{ position: 'absolute', top: '10px', left: '12px', right: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="badge badge-accent" style={{ padding: '2px 8px', fontSize: '10px', fontWeight: 800 }}>
                          {evt.categories?.name || 'CAMPUS EVENT'}
                        </span>
                        {isCancelled && (
                          <span className="badge badge-danger" style={{ padding: '2px 8px', fontSize: '10px', fontWeight: 800 }}>
                            CANCELLED
                          </span>
                        )}
                        {isPendingSuper && (
                          <span className="badge" style={{ padding: '2px 8px', fontSize: '10px', fontWeight: 800, backgroundColor: 'rgba(217,119,6,0.9)', color: '#fff' }}>
                            {evt._isEditRequest ? 'EDIT · PENDING SUPER ADMIN' : 'PENDING SUPER ADMIN'}
                          </span>
                        )}
                        {isPendingHead && (
                          <span className="badge" style={{ padding: '2px 8px', fontSize: '10px', fontWeight: 800, backgroundColor: 'rgba(234,88,12,0.9)', color: '#fff' }}>
                            {evt._isEditRequest ? 'EDIT · PENDING HEAD ADMIN' : 'PENDING HEAD ADMIN'}
                          </span>
                        )}
                        {isRejected && (
                          <span className="badge badge-danger" style={{ padding: '2px 8px', fontSize: '10px', fontWeight: 800 }}>
                            REJECTED
                          </span>
                        )}
                        {isLive && (
                          <span className="badge badge-success" style={{ padding: '2px 8px', fontSize: '10px', fontWeight: 800 }}>
                            LIVE NOW
                          </span>
                        )}
                        {isUpcoming && (
                          <span className="badge badge-info" style={{ padding: '2px 8px', fontSize: '10px', fontWeight: 800 }}>
                            UPCOMING
                          </span>
                        )}
                        {isEnded && (
                          <span className="badge" style={{ padding: '2px 8px', fontSize: '10px', fontWeight: 800, backgroundColor: 'rgba(50,50,50,0.8)', color: '#fff' }}>
                            COMPLETED
                          </span>
                        )}
                      </div>

                      {/* Bottom Banner Meta */}
                      <div style={{ position: 'absolute', bottom: '10px', left: '12px', right: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#fff', fontSize: '12px', fontWeight: 600 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', backgroundColor: 'rgba(0,0,0,0.6)', padding: '2px 8px', borderRadius: '6px' }}>
                          <Calendar size={12} color="#ff6b00" />
                          <span>{start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                        </div>
                        <span style={{ backgroundColor: 'rgba(0,0,0,0.6)', padding: '2px 8px', borderRadius: '6px', color: evt.pricing_type === 'FREE' ? '#4ade80' : '#fb923c', fontWeight: 700 }}>
                          {evt.pricing_type === 'FREE' ? 'FREE ENTRY' : `₹${evt.price_amount || 0}`}
                        </span>
                      </div>
                    </div>

                    {/* Card Content Body */}
                    <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <h4
                          onClick={() => setPreviewEvent(evt)}
                          style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-main)', margin: 0, cursor: 'pointer', lineHeight: 1.3 }}
                        >
                          {evt.name}
                        </h4>
                        <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                          {evt.description || 'No description provided.'}
                        </p>
                        {isRejected && evt.rejection_reason && (
                          <div style={{ marginTop: '6px', padding: '8px 10px', borderRadius: '8px', backgroundColor: 'rgba(220,38,38,0.1)', color: '#ef4444', fontSize: '11px', fontWeight: 600 }}>
                            Rejection Reason: {evt.rejection_reason}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: 'var(--text-dim)', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Clock size={13} color="var(--accent-primary)" />
                          <span>
                            {formatEventTimeRange(evt.start_at, evt.end_at)}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <MapPin size={13} color="var(--accent-primary)" />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {evt.venue_name || 'Campus Venue'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '4px', fontSize: '11.5px', fontWeight: 600 }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Eye size={12} />
                            <span>{evt.view_count || 0} student views</span>
                          </span>
                          <span className="badge" style={{ fontSize: '10px' }}>
                            {evt.registration_format || 'INDIVIDUAL'}
                          </span>
                        </div>
                      </div>

                      {/* Card Action Buttons */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setPreviewEvent(evt)}
                          style={{ fontSize: '12px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}
                        >
                          <Eye size={14} />
                          <span>Details</span>
                        </button>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={(e) => copyEventLink(evt.id, evt.name, e)}
                            title="Copy Student Link"
                            style={{ padding: '6px 8px' }}
                          >
                            <Link size={14} />
                          </button>

                          <button
                            type="button"
                            className="btn btn-accent btn-sm"
                            onClick={() => onSelectEvent(evt.id)}
                            style={{ fontSize: '12px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            <Edit size={13} />
                            <span>Manage</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {filteredEvents.length > visibleCount && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: '24px' }}>
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={() => setVisibleCount((prev) => prev + VIEW_MORE_STEP)}
                  style={{ fontSize: '13px', fontWeight: 700, padding: '10px 24px' }}
                >
                  View More ({Math.min(VIEW_MORE_STEP, filteredEvents.length - visibleCount)} more)
                </button>
              </div>
            )}
            </>
          )}
        </div>
      ) : (
        /* Legacy Table Card for Dashboard Overview (mode === 'all') */
        <div className="card-box">
          <div className="card-box-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <h3 className="card-box-title">Recent Event Inventory</h3>
              <span className="badge badge-accent">{filteredEvents.length} Events</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', backgroundColor: 'var(--bg-base)', borderRadius: 'var(--radius-sm)', padding: '3px', border: '1px solid var(--border-subtle)' }}>
                {(['ALL', 'ACTIVE', 'COMPLETED'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setStatusFilter(tab)}
                    className="btn btn-ghost btn-sm"
                    style={{
                      backgroundColor: statusFilter === tab ? 'var(--bg-surface-raised)' : 'transparent',
                      color: statusFilter === tab ? 'var(--text-main)' : 'var(--text-dim)',
                      fontWeight: statusFilter === tab ? 700 : 500,
                      padding: '4px 10px',
                      fontSize: '11px'
                    }}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="search-input-wrapper" style={{ minWidth: '200px' }}>
                <Search size={14} className="search-input-icon" />
                <input
                  type="text"
                  placeholder="Search events..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="form-input search-input"
                  style={{ padding: '6px 12px 6px 34px', fontSize: '13px' }}
                />
              </div>
            </div>
          </div>

          {loading ? (
            <LoadingSpinner message="Fetching organization events..." />
          ) : filteredEvents.length === 0 ? (
            <EmptyState
              title="No Events Found"
              description={searchQuery ? "No events match your current filter query." : "Your organization has not published any events yet."}
              actionLabel={!searchQuery ? "+ Create Your First Event" : undefined}
              onAction={!searchQuery ? onCreateEventTrigger : undefined}
            />
          ) : (
            <>
            <div className="table-wrapper">
              <table className="modern-table">
                <thead>
                  <tr>
                    <th>Event & Banner</th>
                    <th>Schedule</th>
                    <th>Pricing</th>
                    <th>Status</th>
                    <th>Views</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEvents.slice(0, visibleCount).map((evt) => {
                    const isCancelled = evt.status === 'CANCELLED';
                    const isLive = !isCancelled && new Date(evt.end_at) >= now && evt.status === 'PUBLISHED';
                    const isPast = !isCancelled && (new Date(evt.end_at) < now || evt.status === 'COMPLETED');
                    const bannerUrl = getEventImage(evt, 'thumbnail');

                    return (
                      <tr key={evt.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <div style={{ width: '48px', height: '36px', borderRadius: '6px', overflow: 'hidden', flexShrink: 0 }}>
                              <ProgressiveImage
                                src={bannerUrl}
                                fallbackSrc={resolveDefaultEventImage(evt)}
                                alt={evt.name}
                                containerClassName="w-full h-full"
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{evt.name}</span>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-dim)', fontSize: '12px' }}>
                                <MapPin size={12} />
                                <span>{evt.venue_name || 'Campus Venue'}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '12.5px' }}>
                            <span style={{ color: 'var(--text-main)' }}>{new Date(evt.start_at).toLocaleDateString()}</span>
                            <span style={{ color: 'var(--text-dim)', fontSize: '11.5px' }}>
                              {formatEventTime(evt.start_at)}
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-info">
                            {evt.pricing_type === 'FREE' ? 'FREE' : `₹${evt.price_amount || 0}`}
                          </span>
                        </td>
                        <td>
                          {isCancelled ? (
                            <span className="badge badge-danger">CANCELLED</span>
                          ) : isLive ? (
                            <span className="badge badge-success">LIVE</span>
                          ) : isPast ? (
                            <span className="badge">COMPLETED</span>
                          ) : (
                            <span className="badge badge-warning">{evt.status}</span>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-dim)', fontSize: '13px' }}>
                            <Eye size={13} />
                            <span>{evt.view_count || 0}</span>
                          </div>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => onSelectEvent(evt.id)}
                            style={{ color: 'var(--accent-primary)', fontWeight: 600 }}
                          >
                            <span>Manage</span>
                            <ArrowUpRight size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredEvents.length > visibleCount && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: '18px' }}>
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={() => setVisibleCount((prev) => prev + VIEW_MORE_STEP)}
                  style={{ fontSize: '13px', fontWeight: 700, padding: '10px 24px' }}
                >
                  View More ({Math.min(VIEW_MORE_STEP, filteredEvents.length - visibleCount)} more)
                </button>
              </div>
            )}
            </>
          )}
        </div>
      )}

      {/* Student-Parity Event Details Preview Modal */}
      <StudentEventPreviewModal
        event={previewEvent}
        onClose={() => setPreviewEvent(null)}
        onCopyLink={copyEventLink}
        onEditClick={onSelectEvent}
      />
    </div>
  );
};
