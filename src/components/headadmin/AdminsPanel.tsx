import React, { useEffect, useState } from 'react';
import { ShieldCheck, UserPlus, Trash2, RefreshCw } from 'lucide-react';
import { lpuClient } from '../../supabase';
import type { PreApprovedSuperAdmin } from '@lpu-events/shared';
import { FeedbackBanner } from '../common/FeedbackBanner';

export const AdminsPanel: React.FC = () => {
  const [items, setItems] = useState<PreApprovedSuperAdmin[]>([]);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadAdmins = async () => {
    setLoading(true);
    try {
      const { data, error } = await lpuClient.listSuperAdmins();
      if (error) throw error;
      if (data?.status === 'error') throw new Error(data?.error?.message || 'Failed to load Admins.');
      setItems(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not load Admin list.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdmins();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      const { data, error } = await lpuClient.manageSuperAdmins('ADD', clean);
      if (error || data?.status === 'error') {
        throw new Error(error?.message || data?.error?.message || 'Failed to add Admin.');
      }
      setEmail('');
      setFeedback({ type: 'success', text: `${clean} can now sign in as an Admin.` });
      await loadAdmins();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not add Admin.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (targetEmail: string) => {
    setSubmitting(true);
    setFeedback(null);
    try {
      const { data, error } = await lpuClient.manageSuperAdmins('REVOKE', targetEmail);
      if (error || data?.status === 'error') {
        throw new Error(error?.message || data?.error?.message || 'Failed to revoke Admin.');
      }
      setFeedback({ type: 'success', text: `Admin access revoked for ${targetEmail}.` });
      await loadAdmins();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not revoke Admin.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-['Outfit'] text-[#261812] dark:text-white">Manage Admins</h2>
          <p className="text-sm text-[#5a4136] dark:text-[#aeaeb2]">
            Authorized emails that can sign in and manage events as Admin. Head Admin accounts cannot be added here.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAdmins}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[#e2bfb0] dark:border-white/10 bg-white dark:bg-[#202023] text-[#5a4136] dark:text-[#aeaeb2] hover:bg-[#fee3d8]/50 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50"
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
        className="rounded-2xl border border-[#e2bfb0] dark:border-white/10 bg-white dark:bg-[#202023] p-5 flex flex-col sm:flex-row gap-3 shadow-xs"
      >
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="admin@lpu.in"
          className="flex-1 rounded-xl border border-[#e2bfb0] dark:border-white/10 bg-[#fff8f6] dark:bg-[#1c1c1e] px-3.5 py-2 text-sm text-[#261812] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#ff6b00]"
        />
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-[#ff6b00] hover:bg-[#a04100] text-white disabled:opacity-50 transition-colors cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Add Admin Email
        </button>
      </form>

      <div className="rounded-2xl border border-[#e2bfb0] dark:border-white/10 bg-white dark:bg-[#202023] divide-y divide-[#e2bfb0]/50 dark:divide-white/10 shadow-xs">
        {loading ? (
          <div className="p-6 text-sm text-[#5a4136] dark:text-[#aeaeb2] text-center">Loading Admins...</div>
        ) : items.length === 0 ? (
          <div className="p-6 text-sm text-[#5a4136] dark:text-[#aeaeb2] text-center">No Admin emails configured.</div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#fee3d8] dark:bg-orange-950/50 text-[#ff6b00] dark:text-orange-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#261812] dark:text-white truncate">{item.email}</div>
                  <div className="text-xs text-[#5a4136] dark:text-[#aeaeb2]">
                    {item.has_logged_in ? 'Active Admin account' : 'Pre-approved (activates on first OTP login)'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleRevoke(item.email)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50 cursor-pointer"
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
