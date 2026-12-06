import React, { useEffect, useState } from 'react';
import { ShieldCheck, UserPlus, Trash2, RefreshCw } from 'lucide-react';
import { lpuClient } from '../../supabase';
import type { PreApprovedHeadAdmin } from '@lpu-events/shared';
import { FeedbackBanner } from '../common/FeedbackBanner';

export const HeadAdminsPanel: React.FC = () => {
  const [items, setItems] = useState<PreApprovedHeadAdmin[]>([]);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadHeadAdmins = async () => {
    setLoading(true);
    try {
      const { data, error } = await lpuClient.listHeadAdmins();
      if (error) throw error;
      if (data?.status === 'error') throw new Error(data?.error?.message || 'Failed to load Head Admins.');
      setItems(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not load Head Admin list.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHeadAdmins();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      const { data, error } = await lpuClient.manageHeadAdmins('ADD', clean);
      if (error || data?.status === 'error') {
        throw new Error(error?.message || data?.error?.message || 'Failed to add Head Admin.');
      }
      setEmail('');
      setFeedback({ type: 'success', text: `${clean} can now sign in and act as Head Admin.` });
      await loadHeadAdmins();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not add Head Admin.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (targetEmail: string) => {
    setSubmitting(true);
    setFeedback(null);
    try {
      const { data, error } = await lpuClient.manageHeadAdmins('REVOKE', targetEmail);
      if (error || data?.status === 'error') {
        throw new Error(error?.message || data?.error?.message || 'Failed to revoke Head Admin.');
      }
      setFeedback({ type: 'success', text: `Head Admin access revoked for ${targetEmail}.` });
      await loadHeadAdmins();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not revoke Head Admin.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">Head Admin Access</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Authorized emails that can sign in as Head Admin and grant final publishing approval.
          </p>
        </div>
        <button
          onClick={loadHeadAdmins}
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

      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-5 flex flex-col sm:flex-row gap-3"
      >
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="headadmin@lpu.in"
          className="flex-1 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 px-3.5 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white disabled:opacity-50"
        >
          <UserPlus className="w-4 h-4" />
          Add Head Admin Email
        </button>
      </form>

      <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-800">
        {loading ? (
          <div className="p-6 text-sm text-gray-500 text-center">Loading Head Admins...</div>
        ) : items.length === 0 ? (
          <div className="p-6 text-sm text-gray-500 text-center">No Head Admin emails configured.</div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-gray-900 dark:text-white truncate">{item.email}</div>
                  <div className="text-xs text-gray-500">
                    {item.has_logged_in ? 'Active Head Admin account' : 'Pre-approved (activates on first OTP login)'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleRevoke(item.email)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Revoke
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
