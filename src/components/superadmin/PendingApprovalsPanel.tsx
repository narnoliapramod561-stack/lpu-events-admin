import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Clock, RefreshCw } from 'lucide-react';
import { getStudentEventUrl } from '@lpu-events/shared';
import { supabase, lpuClient } from '../../supabase';
import { AdminEventCard, mergeEditRequestToEvent } from '../common/AdminEventCard';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { StudentEventPreviewModal } from './StudentEventPreviewModal';

interface PendingApprovalsPanelProps {
  section?: 'all' | 'events' | 'changes';
}

export const PendingApprovalsPanel: React.FC<PendingApprovalsPanelProps> = ({ section = 'all' }) => {
  const showEvents = section === 'all' || section === 'events';
  const showChanges = section === 'all' || section === 'changes';
  const [pendingEvents, setPendingEvents] = useState<any[]>([]);
  const [forwardedEvents, setForwardedEvents] = useState<any[]>([]);
  const [pendingEdits, setPendingEdits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{ kind: 'event' | 'edit'; id: string; name: string } | null>(null);
  const [reason, setReason] = useState('');
  const [previewEvent, setPreviewEvent] = useState<any | null>(null);

  const loadQueue = async () => {
    setLoading(true);
    try {
      const [evtRes, fwdRes, editRes] = await Promise.all([
        supabase
          .from('events')
          .select('id,name,description,venue_name,start_at,end_at,status,pricing_type,price_amount,registration_mode,external_registration_url,registration_format,capacity_limit,cancellation_reason,rejection_reason,created_at,updated_at,banner_media_id,category_id,subcategory_id,organization_id,view_count,media_assets:banner_media_id(id,object_key,bucket),organizations(id,name),categories(id,name),subcategories(id,name),event_content_sections(id,section_type,title,content,sort_order)')
          .eq('status', 'PENDING_SUPER_ADMIN')
          .order('created_at', { ascending: false }),
        supabase
          .from('events')
          .select('id,name,description,venue_name,start_at,end_at,status,pricing_type,price_amount,registration_mode,external_registration_url,registration_format,capacity_limit,cancellation_reason,rejection_reason,created_at,updated_at,super_admin_approved_at,banner_media_id,category_id,subcategory_id,organization_id,view_count,media_assets:banner_media_id(id,object_key,bucket),organizations(id,name),categories(id,name),subcategories(id,name),event_content_sections(id,section_type,title,content,sort_order)')
          .eq('status', 'PENDING_HEAD_ADMIN')
          .order('super_admin_approved_at', { ascending: false })
          .limit(20),
        supabase
          .from('event_edit_requests')
          .select('id,event_id,proposed_payload,proposed_content_sections,status,created_at,organizations(id,name),events:event_id(id,name,description,venue_name,start_at,end_at,status,pricing_type,price_amount,registration_mode,external_registration_url,registration_format,capacity_limit,cancellation_reason,rejection_reason,created_at,updated_at,banner_media_id,category_id,subcategory_id,organization_id,view_count,media_assets:banner_media_id(id,object_key,bucket),organizations(id,name),categories(id,name),subcategories(id,name),event_content_sections(id,section_type,title,content,sort_order))')
          .eq('status', 'PENDING_SUPER_ADMIN')
          .order('created_at', { ascending: false }),
      ]);

      if (evtRes.error) throw evtRes.error;
      if (fwdRes.error) throw fwdRes.error;
      if (editRes.error) throw editRes.error;

      setPendingEvents(evtRes.data || []);
      setForwardedEvents(fwdRes.data || []);
      setPendingEdits(editRes.data || []);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to load approval queue.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueue();
  }, []);

  const handleApproveEvent = async (evt: any) => {
    setBusyId(evt.id);
    setFeedback(null);
    try {
      const { data, error } = await lpuClient.superAdminReviewEvent(evt.id, 'APPROVE');
      if (error || data?.status === 'error') {
        throw new Error(error?.message || data?.error?.message || 'Approval failed.');
      }
      setFeedback({ type: 'success', text: `"${evt.name}" approved and forwarded to Head Admin for final publishing.` });
      await loadQueue();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not approve event.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveEdit = async (req: any) => {
    setBusyId(req.id);
    setFeedback(null);
    try {
      const { data, error } = await lpuClient.reviewEventEditRequest(req.id, 'APPROVE');
      if (error || data?.status === 'error') {
        throw new Error(error?.message || data?.error?.message || 'Edit approval failed.');
      }
      setFeedback({ type: 'success', text: `Edit request for "${req.proposed_payload?.name || req.events?.name}" forwarded to Head Admin.` });
      await loadQueue();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not approve edit request.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const trimmed = reason.trim();
    if (!trimmed) return;

    setBusyId(rejectTarget.id);
    setFeedback(null);
    try {
      const res =
        rejectTarget.kind === 'event'
          ? await lpuClient.superAdminReviewEvent(rejectTarget.id, 'REJECT', trimmed)
          : await lpuClient.reviewEventEditRequest(rejectTarget.id, 'REJECT', trimmed);

      if (res.error || res.data?.status === 'error') {
        throw new Error(res.error?.message || res.data?.error?.message || 'Rejection failed.');
      }
      setFeedback({ type: 'success', text: `"${rejectTarget.name}" rejected and returned to Normal Admin.` });
      setRejectTarget(null);
      setReason('');
      await loadQueue();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not reject item.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">
            {section === 'changes' ? 'Event Change Approvals' : 'Pending Event Approvals'}
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {section === 'changes'
              ? 'First-level review for edits to published events. Approved changes are forwarded to Head Admin.'
              : 'First-level review. Approved items are forwarded to Head Admin for final publishing.'}
          </p>
        </div>
        <button
          onClick={loadQueue}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {feedback && (
        <FeedbackBanner
          type={feedback.type}
          message={feedback.text}
          onClose={() => setFeedback(null)}
        />
      )}

      {/* New Events Awaiting Super Admin */}
      {showEvents && (
      <section className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          New Event Submissions ({pendingEvents.length})
        </h3>
        {pendingEvents.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 p-8 text-center text-sm text-gray-500">
            No new events waiting for your approval.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {pendingEvents.map((evt) => (
              <AdminEventCard
                key={evt.id}
                event={evt}
                onPreview={(e) => setPreviewEvent(e)}
                actions={
                  <>
                    <button
                      type="button"
                      disabled={busyId === evt.id}
                      onClick={() => handleApproveEvent(evt)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
                      title="Approve & Forward to Head Admin"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === evt.id}
                      onClick={() => {
                        setRejectTarget({ kind: 'event', id: evt.id, name: evt.name });
                        setReason('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
                      title="Reject Event"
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
      )}

      {/* Edit Requests for Published Events */}
      {showChanges && (
      <section className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          Published Event Edit Requests ({pendingEdits.length})
        </h3>
        {pendingEdits.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 p-8 text-center text-sm text-gray-500">
            No pending edit requests.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {pendingEdits.map((req) => (
              <AdminEventCard
                key={req.id}
                event={mergeEditRequestToEvent(req)}
                badgeLabel="EDIT REQUEST"
                onPreview={(e) => setPreviewEvent(e)}
                actions={
                  <>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => handleApproveEdit(req)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
                      title="Approve & Forward to Head Admin"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => {
                        setRejectTarget({ kind: 'edit', id: req.id, name: req.proposed_payload?.name || req.events?.name || 'Event' });
                        setReason('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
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
      )}

      {/* Track items already forwarded to Head Admin */}
      {showEvents && forwardedEvents.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
            Awaiting Head Admin Final Approval ({forwardedEvents.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {forwardedEvents.map((evt) => (
              <AdminEventCard
                key={evt.id}
                event={evt}
                badgeLabel="PENDING HEAD ADMIN"
                onPreview={(e) => setPreviewEvent(e)}
                actions={
                  <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                    <Clock className="w-3.5 h-3.5" />
                    Pending Head Admin
                  </span>
                }
              />
            ))}
          </div>
        </section>
      )}

      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReject}
            className="bg-white dark:bg-gray-900 rounded-2xl max-w-md w-full p-6 space-y-4 border border-gray-200 dark:border-gray-800"
          >
            <h3 className="text-base font-bold">Reject & Return to Normal Admin</h3>
            <p className="text-xs text-gray-500">{rejectTarget.name}</p>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this submission was rejected..."
              className="w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-medium border border-gray-200 dark:border-gray-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === rejectTarget.id}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-700 text-white disabled:opacity-50"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}
      <StudentEventPreviewModal
        event={previewEvent}
        onClose={() => setPreviewEvent(null)}
        onCopyLink={(id, name) => {
          const url = getStudentEventUrl(id, name);
          navigator.clipboard?.writeText(url);
          setFeedback({ type: 'success', text: 'Student event link copied to clipboard.' });
        }}
      />
    </div>
  );
};
