import React from 'react';
import { formatEventTimeRange } from '@lpu-events/shared';
import { getEventImage, resolveDefaultEventImage } from '../../utils/images';
import { ProgressiveImage } from '../ProgressiveImage';

interface AdminEventCardProps {
  event: any;
  onPreview: (event: any) => void;
  isTrending?: boolean;
  badgeLabel?: string;
  actions?: React.ReactNode;
}

/**
 * Merges a live event row with an edit request's proposed payload for card & preview rendering.
 */
export function mergeEditRequestToEvent(req: any): any {
  const base = req.events || {};
  const proposed = req.proposed_payload || {};
  return {
    ...base,
    ...proposed,
    id: req.event_id || base.id,
    organizations: req.organizations || base.organizations,
    event_content_sections:
      Array.isArray(req.proposed_content_sections) && req.proposed_content_sections.length > 0
        ? req.proposed_content_sections
        : base.event_content_sections,
  };
}

/**
 * Shared visual event card matching the "All Active Events" grid card layout.
 */
export const AdminEventCard: React.FC<AdminEventCardProps> = ({
  event: evt,
  onPreview,
  isTrending = false,
  badgeLabel,
  actions,
}) => {
  const now = new Date();
  const start = new Date(evt.start_at);
  const end = new Date(evt.end_at);
  const isCancelled = evt.status === 'CANCELLED';
  const isPending = evt.status === 'PENDING_SUPER_ADMIN' || evt.status === 'PENDING_HEAD_ADMIN';
  const isLive = !isCancelled && !isPending && start <= now && end >= now && evt.status === 'PUBLISHED';
  const isUpcoming = !isCancelled && !isPending && start > now && evt.status === 'PUBLISHED';
  const isEnded = !isCancelled && !isPending && (end < now || evt.status === 'COMPLETED');
  const bannerUrl = getEventImage(evt, 'event-card');

  return (
    <div className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#e2bfb0] dark:border-[#5a4136] bg-white dark:bg-[#261812] shadow-sm hover:shadow-xl hover:border-[#ff6b00]/60 transition-all duration-300 transform hover:-translate-y-1">
      {/* Event Hero Banner Image with Overlays */}
      <div className="relative h-48 w-full overflow-hidden bg-[#fee3d8] dark:bg-[#3d2d26]">
        <ProgressiveImage
          src={bannerUrl}
          fallbackSrc={resolveDefaultEventImage(evt)}
          alt={evt.name}
          containerClassName="h-full w-full"
          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/40 pointer-events-none" />

        {/* Top Floating Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="px-3 py-1 bg-white/95 dark:bg-[#261812]/95 backdrop-blur-md text-[#ff6b00] rounded-xl font-bold text-[10px] uppercase tracking-wider shadow-sm border border-[#ff6b00]/20">
            {evt.categories?.name || 'Event'}
          </span>

          <div className="flex items-center gap-1.5">
            {isTrending && (
              <span className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 text-white text-[10px] font-black tracking-wide shadow-md flex items-center gap-1">
                <span>🔥</span>
                <span>TRENDING</span>
              </span>
            )}
            {(badgeLabel || isPending) && (
              <span className="px-2.5 py-1 rounded-xl bg-amber-500/95 text-white text-[10px] font-black tracking-wide backdrop-blur-md shadow-md">
                {badgeLabel || 'PENDING'}
              </span>
            )}
            {!badgeLabel && isCancelled && (
              <span className="px-2.5 py-1 rounded-xl bg-red-600/90 text-white text-[10px] font-black tracking-wide backdrop-blur-md shadow-md">
                CANCELLED
              </span>
            )}
            {!badgeLabel && isLive && (
              <span className="px-2.5 py-1 rounded-xl bg-emerald-500 text-white text-[10px] font-black tracking-wide flex items-center gap-1.5 shadow-md">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                LIVE NOW
              </span>
            )}
            {!badgeLabel && isUpcoming && (
              <span className="px-2.5 py-1 rounded-xl bg-blue-600/90 text-white text-[10px] font-black tracking-wide backdrop-blur-md shadow-md">
                UPCOMING
              </span>
            )}
            {!badgeLabel && isEnded && (
              <span className="px-2.5 py-1 rounded-xl bg-zinc-800/90 text-white text-[10px] font-bold backdrop-blur-md">
                COMPLETED
              </span>
            )}
          </div>
        </div>

        {/* Bottom Floating Info Over Banner */}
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

      {/* Card Body */}
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#ff6b00] uppercase tracking-wider">
            <span className="material-symbols-outlined text-[14px]">groups</span>
            <span className="line-clamp-1">{evt.organizations?.name || 'LPU Organization'}</span>
          </div>

          <h3
            onClick={() => onPreview(evt)}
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

        {/* Venue & Time Meta */}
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

        {/* Card Action Buttons Bar */}
        <div className="pt-3 border-t border-[#e2bfb0]/60 dark:border-[#5a4136]/60 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onPreview(evt)}
            className="px-3 py-2 rounded-xl bg-[#fee3d8] dark:bg-[#3d2d26] text-[#261812] dark:text-[#ffede6] hover:bg-[#ff6b00] hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
            title="View Event Details"
          >
            <span className="material-symbols-outlined text-[16px]">visibility</span>
            <span>Details</span>
          </button>

          {actions && <div className="flex items-center gap-1.5">{actions}</div>}
        </div>
      </div>
    </div>
  );
};
