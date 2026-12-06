import React, { useState, useEffect, useMemo, useRef, useCallback, useLayoutEffect } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  QrCode,
  CheckCircle2,
  ShieldAlert,
  ExternalLink,
  Users,
  Ticket,
  ChevronLeft,
  ChevronRight,
  X,
  Link2,
  Pencil,
} from 'lucide-react';
import {
  formatEventDateRange,
  formatEventTimeRange,
  resolveDefaultEventImage,
  generateQrDataUrl,
  getStudentEventUrl,
} from '@lpu-events/shared';
import {
  resolveCanonicalEventTabs,
  normalizeEventDetailPayload,
} from '@lpu-events/shared/eventCanonical';
import { getEventImage } from '../../utils/images';
import { ProgressiveImage } from '../ProgressiveImage';

interface StudentEventPreviewModalProps {
  event: any | null;
  onClose: () => void;
  onCopyLink: (id: string, name?: string) => void;
  onEditClick?: (eventId: string) => void;
}

export const StudentEventPreviewModal: React.FC<StudentEventPreviewModalProps> = ({
  event: rawEvent,
  onClose,
  onCopyLink,
  onEditClick,
}) => {
  const event = useMemo(() => {
    if (!rawEvent) return null;
    return normalizeEventDetailPayload<any>(rawEvent) || rawEvent;
  }, [rawEvent]);

  const [activeTab, setActiveTab] = useState<string>('about');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrModalOpen, setQrModalOpen] = useState(false);

  const tabs = useMemo(() => (event ? resolveCanonicalEventTabs(event) : []), [event]);

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((t) => t.id === activeTab)) {
      setActiveTab(tabs[0].id);
    }
  }, [tabs, activeTab]);

  useEffect(() => {
    setActiveTab('about');
    setQrModalOpen(false);
  }, [event?.id]);

  // Escape key closes QR lightbox first, otherwise closes preview modal
  useEffect(() => {
    if (!event) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (qrModalOpen) {
          setQrModalOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [event, qrModalOpen, onClose]);

  useEffect(() => {
    if (!event?.id) {
      setQrDataUrl('');
      return;
    }
    let isMounted = true;
    const canonicalUrl = getStudentEventUrl(event.id, event.name);
    generateQrDataUrl(canonicalUrl, { width: 360, margin: 2 })
      .then((url) => {
        if (isMounted) setQrDataUrl(url);
      })
      .catch((err) => {
        console.error('Failed to generate event QR code:', err);
      });
    return () => {
      isMounted = false;
    };
  }, [event?.id, event?.name]);

  const dateDisplay = useMemo(() => {
    if (!event || !event.start_at) return 'Date to be announced';
    return formatEventDateRange(event.start_at, event.end_at);
  }, [event]);

  const timeDisplay = useMemo(() => {
    if (!event || !event.start_at) return 'Time to be announced';
    return formatEventTimeRange(event.start_at, event.end_at) || 'Time to be announced';
  }, [event]);

  // Dynamic Auto-Fit System for Event Title (matches student EventDetailsView)
  const titleContainerRef = useRef<HTMLDivElement>(null);
  const titleTextRef = useRef<HTMLHeadingElement>(null);
  const [dynamicFontSize, setDynamicFontSize] = useState<number | null>(null);

  const calculateTitleFit = useCallback(() => {
    const container = titleContainerRef.current;
    const text = titleTextRef.current;
    if (!container || !text) return;

    const isMobile = window.innerWidth < 640;
    const isTablet = window.innerWidth < 1024;
    const maxFont = isMobile ? 32 : isTablet ? 40 : 48;
    const minFont = isMobile ? 22 : isTablet ? 24 : 26;

    if (container.clientWidth <= 0) return;

    let low = minFont;
    let high = maxFont;
    let optimal = minFont;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      text.style.fontSize = `${mid}px`;
      text.style.lineHeight = '1.18';
      const fitsWidth = text.scrollWidth <= text.clientWidth + 2;
      if (fitsWidth) {
        optimal = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    text.style.fontSize = `${optimal}px`;
    text.style.lineHeight = '1.18';
    setDynamicFontSize(optimal);
  }, []);

  useLayoutEffect(() => {
    if (!event) return;
    calculateTitleFit();
    if (document.fonts?.ready) {
      document.fonts.ready.then(calculateTitleFit);
    }
    const container = titleContainerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(() => calculateTitleFit());
    ro.observe(container);
    return () => ro.disconnect();
  }, [calculateTitleFit, event]);

  // Tab Sliding Carousel & Swipe Gestures
  const tabsScrollRef = useRef<HTMLDivElement>(null);
  const isDraggingTabsRef = useRef(false);
  const startXTabsRef = useRef(0);
  const scrollLeftTabsRef = useRef(0);
  const hasDraggedTabsRef = useRef(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkTabsScroll = useCallback(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 6);
  }, []);

  useEffect(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    checkTabsScroll();
    el.addEventListener('scroll', checkTabsScroll, { passive: true });
    window.addEventListener('resize', checkTabsScroll);
    return () => {
      el.removeEventListener('scroll', checkTabsScroll);
      window.removeEventListener('resize', checkTabsScroll);
    };
  }, [checkTabsScroll, tabs]);

  const handleTabsMouseDown = (e: React.MouseEvent) => {
    if (!tabsScrollRef.current) return;
    isDraggingTabsRef.current = true;
    hasDraggedTabsRef.current = false;
    startXTabsRef.current = e.pageX - tabsScrollRef.current.offsetLeft;
    scrollLeftTabsRef.current = tabsScrollRef.current.scrollLeft;
  };

  const handleTabsMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingTabsRef.current || !tabsScrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - tabsScrollRef.current.offsetLeft;
    const walk = (x - startXTabsRef.current) * 1.5;
    if (Math.abs(walk) > 4) hasDraggedTabsRef.current = true;
    tabsScrollRef.current.scrollLeft = scrollLeftTabsRef.current - walk;
  };

  const handleTabsMouseUpOrLeave = () => {
    isDraggingTabsRef.current = false;
  };

  const scrollTabsBy = (offset: number) => {
    tabsScrollRef.current?.scrollBy({ left: offset, behavior: 'smooth' });
  };

  const renderSectionContent = (content: any) => {
    if (!content) {
      return (
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg italic font-medium">
          No detailed content has been provided for this section yet.
        </p>
      );
    }

    let rawText: string | null = null;
    if (typeof content === 'string') {
      rawText = content;
    } else if (typeof content === 'object') {
      if (typeof content.text === 'string') {
        rawText = content.text;
      } else if (typeof content.description === 'string' && !content.items && !content.schedule) {
        rawText = content.description;
      } else if (typeof content.body === 'string') {
        rawText = content.body;
      } else if (typeof content.markdown === 'string') {
        rawText = content.markdown;
      }
    }

    if (rawText !== null) {
      const lines = rawText.split('\n');
      return (
        <div className="space-y-4 sm:space-y-5 text-base sm:text-lg md:text-[20px] text-gray-900 dark:text-zinc-50 leading-[1.7] sm:leading-[1.75] font-medium sm:font-semibold tracking-tight font-sans antialiased break-safe">
          {lines.map((line, i) => {
            const trimmed = line.trim();
            if (!trimmed) return <div key={i} className="h-3" />;

            if (trimmed.startsWith('### ')) {
              return (
                <h4 key={i} className="font-heading font-black text-lg sm:text-xl md:text-2xl text-gray-950 dark:text-white tracking-tight pt-3 pb-1">
                  {trimmed.replace(/^###\s*/, '')}
                </h4>
              );
            }
            if (trimmed.startsWith('## ')) {
              return (
                <h3 key={i} className="font-heading font-black text-xl sm:text-2xl md:text-3xl text-gray-950 dark:text-white tracking-tight pt-4 pb-1">
                  {trimmed.replace(/^##\s*/, '')}
                </h3>
              );
            }

            if (trimmed.startsWith('•') || trimmed.startsWith('-') || trimmed.startsWith('*')) {
              const clean = trimmed.replace(/^[-•*]\s*/, '');
              return (
                <div key={i} className="flex items-start gap-3.5 sm:gap-4 pl-0.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-[#FF5E00] to-[#FFA000] mt-2.5 shrink-0 shadow-[0_0_12px_rgba(255,94,0,0.5)]" />
                  <span className="text-gray-900 dark:text-zinc-100 leading-[1.7] font-medium sm:font-semibold">{clean}</span>
                </div>
              );
            }

            if (/^\d+[\.\)]\s/.test(trimmed)) {
              const match = trimmed.match(/^(\d+[\.\)])\s*(.*)$/);
              return (
                <div key={i} className="flex items-start gap-3.5 sm:gap-4 pl-0.5">
                  <span className="inline-flex items-center justify-center min-w-[28px] h-[28px] px-1.5 rounded-xl bg-orange-500/15 dark:bg-white/12 border border-orange-500/30 dark:border-white/20 text-orange-700 dark:text-amber-300 font-heading font-black text-xs sm:text-sm shrink-0 mt-0.5">
                    {match ? match[1].replace(/[\.\)]/, '') : i + 1}
                  </span>
                  <span className="text-gray-900 dark:text-zinc-100 leading-[1.7] font-medium sm:font-semibold">{match ? match[2] : trimmed}</span>
                </div>
              );
            }

            const colonMatch = trimmed.match(/^([A-Za-z0-9\s/&-]+):(\s+.*)$/);
            if (colonMatch && colonMatch[1].length < 35) {
              return (
                <p key={i} className="leading-[1.7]">
                  <strong className="font-heading font-black text-gray-950 dark:text-white mr-1.5">{colonMatch[1]}:</strong>
                  <span className="text-gray-900 dark:text-zinc-100 font-medium sm:font-semibold">{colonMatch[2]}</span>
                </p>
              );
            }

            return (
              <p key={i} className="leading-[1.7] text-gray-900 dark:text-zinc-100 font-medium sm:font-semibold">
                {line}
              </p>
            );
          })}
        </div>
      );
    }

    const scheduleItems =
      content.items && Array.isArray(content.items)
        ? content.items
        : content.schedule && Array.isArray(content.schedule)
          ? content.schedule
          : null;

    if (scheduleItems) {
      return (
        <div className="flex flex-col gap-3.5 sm:gap-4 font-sans">
          {scheduleItems.map((item: any, i: number) => (
            <div
              key={i}
              className="flex flex-col xs:flex-row gap-3 xs:gap-4 p-4 sm:p-5 rounded-2xl bg-white/60 dark:bg-white/[0.04] border border-white/90 dark:border-white/10 shadow-xs hover:border-orange-500/40 transition-colors"
            >
              <span className="font-heading font-black text-[#ea580c] dark:text-amber-300 text-xs sm:text-sm shrink-0 tracking-wider uppercase px-3.5 py-1.5 rounded-full bg-orange-500/15 dark:bg-white/10 border border-orange-500/25 dark:border-white/15 self-start">
                {item.time || `Phase ${i + 1}`}
              </span>
              <div className="flex flex-col">
                <span className="font-heading font-black text-lg sm:text-xl text-gray-950 dark:text-white break-safe">
                  {item.title || item.details || item.activity}
                </span>
                {item.description && (
                  <span className="text-sm sm:text-base text-gray-700 dark:text-zinc-200 mt-1 break-safe leading-relaxed font-medium">
                    {item.description}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      );
    }

    const faqItems =
      content.faqs && Array.isArray(content.faqs)
        ? content.faqs
        : content.faq && Array.isArray(content.faq)
          ? content.faq
          : null;

    if (faqItems) {
      return (
        <div className="flex flex-col gap-3.5 sm:gap-4 font-sans">
          {faqItems.map((faq: any, i: number) => (
            <div
              key={i}
              className="p-4 sm:p-5 rounded-2xl bg-white/60 dark:bg-white/[0.04] border border-white/90 dark:border-white/10 shadow-xs flex flex-col gap-2"
            >
              <div className="flex items-start gap-3">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-orange-500/15 dark:bg-orange-500/20 text-[#ea580c] shrink-0 mt-0.5 font-black text-xs font-heading">
                  Q
                </span>
                <span className="font-heading font-bold text-base sm:text-lg text-gray-950 dark:text-white">
                  {faq.question || faq.q}
                </span>
              </div>
              <div className="pl-9 text-sm sm:text-base text-gray-700 dark:text-zinc-200 font-medium leading-relaxed">
                {faq.answer || faq.a}
              </div>
            </div>
          ))}
        </div>
      );
    }

    const rulesList =
      content.rules_list && Array.isArray(content.rules_list)
        ? content.rules_list
        : content.rules && Array.isArray(content.rules)
          ? content.rules
          : null;

    if (rulesList) {
      return (
        <ul className="space-y-3.5 sm:space-y-4 text-base sm:text-lg text-gray-900 dark:text-zinc-100 font-sans">
          {rulesList.map((rule: any, i: number) => (
            <li
              key={i}
              className="flex items-start gap-3.5 sm:gap-4 p-4 sm:p-5 rounded-2xl bg-white/60 dark:bg-white/[0.04] border border-white/90 dark:border-white/10 shadow-xs"
            >
              <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
              <span className="break-safe leading-relaxed font-semibold text-gray-900 dark:text-white">
                {typeof rule === 'string' ? rule : rule.text || rule.title || JSON.stringify(rule)}
              </span>
            </li>
          ))}
        </ul>
      );
    }

    return (
      <div className="space-y-3 font-sans">
        {Object.entries(content).map(([k, v], i) => (
          <div
            key={i}
            className="p-4 sm:p-5 rounded-2xl bg-white/60 dark:bg-white/[0.04] border border-white/90 dark:border-white/10 shadow-xs"
          >
            <span className="text-xs uppercase tracking-wider font-heading font-black text-[#ea580c] block mb-1">
              {k.replace(/_/g, ' ')}
            </span>
            <span className="text-base text-gray-900 dark:text-zinc-100 font-semibold">
              {typeof v === 'string' ? v : JSON.stringify(v)}
            </span>
          </div>
        ))}
      </div>
    );
  };

  if (!event) return null;

  const hasExternalRegistration = Boolean(event?.external_registration_url);
  const isPaid = Boolean(
    (typeof event.price_amount === 'number' && event.price_amount > 0) ||
      (typeof event.price_amount === 'string' && Number(event.price_amount) > 0) ||
      event.pricing_type?.toUpperCase() === 'PAID'
  );
  const currentTab = tabs.find((t) => t.id === activeTab) || tabs[0];

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#f7f9fc]/95 dark:bg-[#0e0e12]/95 backdrop-blur-xl animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label={`Student View Details Preview: ${event.name}`}
    >
      <div className="min-h-full flex flex-col justify-between">
        <div className={`w-full max-w-5xl mx-auto px-4 sm:px-6 md:px-8 pt-4 sm:pt-6 ${hasExternalRegistration ? 'pb-12' : 'pb-12'}`}>
          {/* Top Inline Navigation Row (Matches Student + Superadmin Actions) */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 sm:mb-6">
            <button
              type="button"
              onClick={onClose}
              className="group inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-gray-800 dark:text-gray-200 hover:text-[#ea580c] transition-colors cursor-pointer touch-target font-heading glass-pill px-3.5 py-1.5 rounded-xl border border-white/95 dark:border-white/10 shadow-xs"
            >
              <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
              <span>Back to Active Events</span>
            </button>

            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => onCopyLink(event.id, event.name)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-full glass-pill border border-white/95 dark:border-white/10 text-xs font-bold text-gray-800 dark:text-gray-200 hover:text-[#ea580c] hover:border-orange-500/40 cursor-pointer transition-all shadow-xs touch-target"
              >
                <Link2 className="h-3.5 w-3.5 text-[#ea580c]" />
                <span>Copy Student URL</span>
              </button>

              {onEditClick && (
                <button
                  type="button"
                  onClick={() => {
                    const id = event.id;
                    onClose();
                    onEditClick(id);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-[#FF5E00] to-[#FFA000] text-white text-xs font-bold shadow-sm hover:shadow-md transition-all cursor-pointer touch-target"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit Event</span>
                </button>
              )}
            </div>
          </div>

          {/* Cancellation Notice Banner */}
          {event?.status === 'CANCELLED' && (
            <div className="mb-4 sm:mb-6 p-4 sm:p-5 rounded-2xl bg-rose-500/10 dark:bg-rose-950/40 border border-rose-500/30 dark:border-rose-800/60 flex items-start gap-3.5 shadow-sm">
              <ShieldAlert className="h-5 w-5 sm:h-6 sm:w-6 text-rose-500 shrink-0 mt-0.5" />
              <div className="flex flex-col gap-1 text-rose-950 dark:text-rose-200">
                <h4 className="font-heading font-black text-sm sm:text-base">Event Cancelled</h4>
                <p className="text-xs sm:text-sm font-medium leading-relaxed">
                  This event was cancelled by the organizers.
                  {event?.cancellation_reason && (
                    <span className="block mt-1 font-semibold text-rose-900 dark:text-rose-300">
                      Reason: {event.cancellation_reason}
                    </span>
                  )}
                </p>
              </div>
            </div>
          )}

          {/* Hero Banner Stage (Full 16:9 Presentation Stage) */}
          <div className="w-full aspect-[16/9] overflow-hidden rounded-[16px] sm:rounded-[30px] mb-5 sm:mb-8 relative glass-panel shadow-xl bg-black/5 dark:bg-white/5 flex items-center justify-center">
            <ProgressiveImage
              ambientBackdrop
              className="w-full h-full object-contain object-center relative z-10"
              containerClassName="absolute inset-0 w-full h-full flex items-center justify-center overflow-hidden"
              src={getEventImage(event, 'event-banner', 1440)}
              fallbackSrc={resolveDefaultEventImage(event)}
              alt={`${event.name} event banner — Lovely Professional University`}
            />

            {isPaid && (
              <div className="absolute top-3 right-3 sm:top-4 sm:right-4 md:top-5 md:right-5 z-20 pointer-events-none">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-full bg-black/65 dark:bg-black/75 backdrop-blur-md text-amber-300 border border-amber-400/35 text-[10px] sm:text-xs font-heading font-black uppercase tracking-wider shadow-lg">
                  Paid Event
                </span>
              </div>
            )}
          </div>

          {/* Auto-Fit Event Title */}
          <div ref={titleContainerRef} className="mb-4 sm:mb-6 min-w-0">
            <h1
              ref={titleTextRef}
              style={{
                ...(dynamicFontSize ? { fontSize: `${dynamicFontSize}px` } : {}),
                lineHeight: 1.18,
              }}
              className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-['Outfit',sans-serif] font-black tracking-tight text-[#070b14] dark:text-white drop-shadow-[0_1px_2px_rgba(255,255,255,0.85)] dark:drop-shadow-[0_4px_24px_rgba(0,0,0,0.7)] break-safe select-text transition-all duration-150"
            >
              {event.name}
            </h1>
          </div>

          {/* 12-Column Details Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 mb-6 sm:mb-10 items-stretch">
            {/* LEFT COLUMN: Date, Time & Venue */}
            <div className="col-span-1 md:col-span-7 lg:col-span-8 flex flex-col justify-between rounded-2xl sm:rounded-3xl glass-panel border border-white/85 dark:border-white/12 py-2.5 sm:py-3 md:py-3.5 px-4 sm:px-5 md:px-6 shadow-xl gap-1.5 sm:gap-2">
              <div className="flex items-center gap-3 sm:gap-3.5 md:gap-4 py-1.5 px-2.5 sm:px-3 md:px-3.5 rounded-xl sm:rounded-2xl hover:bg-white/40 dark:hover:bg-white/5 transition-colors">
                <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-orange-500/15 dark:bg-orange-500/20 text-[#ea580c] dark:text-orange-400 border border-orange-300/40 dark:border-orange-500/30 flex items-center justify-center shrink-0">
                  <Calendar className="h-4.5 w-4.5 sm:h-5 sm:w-5 stroke-[2.2]" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block text-[10px] sm:text-[10.5px] uppercase font-black tracking-wider text-[#ea580c] dark:text-orange-400 font-heading leading-tight">
                    Date
                  </span>
                  <span className="font-black font-heading text-xs sm:text-sm md:text-[15px] lg:text-base text-[#0f172a] dark:text-white tracking-tight truncate block leading-snug">
                    {dateDisplay}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 sm:gap-3.5 md:gap-4 py-1.5 px-2.5 sm:px-3 md:px-3.5 rounded-xl sm:rounded-2xl hover:bg-white/40 dark:hover:bg-white/5 transition-colors">
                <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-amber-500/15 dark:bg-amber-500/20 text-[#d97706] dark:text-amber-400 border border-amber-300/40 dark:border-amber-500/30 flex items-center justify-center shrink-0">
                  <Clock className="h-4.5 w-4.5 sm:h-5 sm:w-5 stroke-[2.2]" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block text-[10px] sm:text-[10.5px] uppercase font-black tracking-wider text-[#d97706] dark:text-amber-400 font-heading leading-tight">
                    Time
                  </span>
                  <span className="font-black font-heading text-xs sm:text-sm md:text-[15px] lg:text-base text-[#0f172a] dark:text-white tracking-tight truncate block leading-snug">
                    {timeDisplay}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-3 sm:gap-3.5 md:gap-4 py-1.5 px-2.5 sm:px-3 md:px-3.5 rounded-xl sm:rounded-2xl hover:bg-white/40 dark:hover:bg-white/5 transition-colors">
                <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-rose-500/15 dark:bg-rose-500/20 text-[#e11d48] dark:text-rose-400 border border-rose-300/40 dark:border-rose-500/30 flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin className="h-4.5 w-4.5 sm:h-5 sm:w-5 stroke-[2.2]" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block text-[10px] sm:text-[10.5px] uppercase font-black tracking-wider text-[#e11d48] dark:text-rose-400 font-heading leading-tight">
                    Venue
                  </span>
                  <span className="font-bold text-xs sm:text-sm md:text-[15px] lg:text-base text-[#0f172a] dark:text-white line-clamp-2 break-words block leading-snug">
                    {event.venue_name || 'LPU Campus'}
                  </span>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Launch Mobile Pass QR & Verified Organizer */}
            <div className="col-span-1 md:col-span-5 lg:col-span-4 flex flex-col justify-between gap-3 sm:gap-3.5 lg:gap-4">
              <div
                onClick={() => qrDataUrl && setQrModalOpen(true)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (qrDataUrl) setQrModalOpen(true);
                  }
                }}
                aria-label="Launch Mobile Pass - Click to enlarge QR code"
                className="hidden md:flex flex-1 items-center justify-between gap-3 sm:gap-4 rounded-2xl sm:rounded-3xl glass-panel border border-white/85 dark:border-white/12 py-3 px-3.5 sm:px-4 shadow-xl cursor-pointer hover:border-orange-500/50 dark:hover:border-orange-400/40 hover:shadow-2xl transition-all group overflow-hidden"
              >
                <div className="flex flex-col justify-between self-stretch min-w-0 pr-1 py-0.5">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0 shadow-[0_0_8px_rgba(16,185,129,0.7)]" />
                    <h4 className="font-heading font-black text-sm md:text-[15px] text-[#0f172a] dark:text-white tracking-tight leading-tight group-hover:text-[#ea580c] transition-colors truncate">
                      Launch Mobile Pass
                    </h4>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium leading-tight truncate my-1">
                    Scan with phone camera
                  </p>
                  <div className="flex items-center gap-1.5 text-[10.5px] sm:text-[11px] text-[#ea580c] font-bold">
                    <span className="group-hover:underline">Tap to expand QR</span>
                    <span className="transition-transform group-hover:translate-x-1">→</span>
                  </div>
                </div>

                <div className="aspect-square w-[68px] h-[68px] md:w-[76px] md:h-[76px] bg-white rounded-xl sm:rounded-2xl p-1.5 shadow-sm border border-orange-500/25 dark:border-white/15 flex items-center justify-center shrink-0 group-hover:scale-[1.04] transition-all">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR code to launch mobile pass for ${event.name}`}
                      className="w-full h-full object-contain rounded-lg"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-gray-400 font-mono">
                      QR
                    </div>
                  )}
                </div>
              </div>

              <div className="flex-1 flex items-center gap-3 sm:gap-4 rounded-xl sm:rounded-2xl md:rounded-3xl glass-panel border border-white/85 dark:border-white/12 py-3 px-3.5 sm:px-4 shadow-lg md:shadow-xl overflow-hidden">
                <div className="w-[52px] h-[52px] sm:w-[56px] sm:h-[56px] md:w-[60px] md:h-[60px] rounded-xl sm:rounded-2xl bg-gradient-to-br from-orange-500/20 via-orange-500/10 to-amber-500/20 text-[#ea580c] dark:text-orange-400 border border-orange-300/40 dark:border-orange-500/30 flex items-center justify-center shrink-0">
                  <Users className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2.2]" />
                </div>
                <div className="flex flex-col justify-center min-w-0 flex-1 pr-1 gap-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9.5px] sm:text-[10px] uppercase font-black tracking-wider text-[#ea580c] dark:text-orange-400 font-heading leading-none">
                      Organized by
                    </span>
                    <CheckCircle2 className="h-3 w-3 text-emerald-500 shrink-0" />
                  </div>
                  <div className="py-0.5">
                    <h4 className="font-heading font-black text-xs sm:text-[13.5px] md:text-[14px] text-[#0f172a] dark:text-white truncate block leading-tight">
                      {event.organizations?.name || 'Lovely Professional University'}
                    </h4>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-medium">Verified Host</span>
                      <span className="text-[10px] text-slate-300 dark:text-zinc-600">·</span>
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">Official Organization</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section Navigation Tabs (Frosted Dock Capsule) */}
          {tabs.length > 0 && (
            <div className="relative mb-5 sm:mb-8 glass-tabs-dock rounded-2xl sm:rounded-full p-1.5 sm:p-2 border border-white/90 dark:border-white/12">
              <div
                className={`absolute left-2 top-1/2 -translate-y-1/2 z-20 pointer-events-none transition-opacity duration-200 ${
                  canScrollLeft ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <button
                  type="button"
                  onClick={() => scrollTabsBy(-200)}
                  aria-label="Scroll tabs left"
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/95 dark:bg-[#1e1e24]/95 text-slate-700 dark:text-zinc-100 shadow-[0_2px_10px_rgba(0,0,0,0.15)] border border-white dark:border-white/15 flex items-center justify-center hover:bg-gradient-to-r hover:from-[#FF5E00] hover:to-[#FFA000] hover:text-white transition-all cursor-pointer pointer-events-auto hidden sm:flex active:scale-90"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
              </div>

              <div
                className={`absolute right-2 top-1/2 -translate-y-1/2 z-20 pointer-events-none transition-opacity duration-200 ${
                  canScrollRight ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <button
                  type="button"
                  onClick={() => scrollTabsBy(200)}
                  aria-label="Scroll tabs right"
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/95 dark:bg-[#1e1e24]/95 text-slate-700 dark:text-zinc-100 shadow-[0_2px_10px_rgba(0,0,0,0.15)] border border-white dark:border-white/15 flex items-center justify-center hover:bg-gradient-to-r hover:from-[#FF5E00] hover:to-[#FFA000] hover:text-white transition-all cursor-pointer pointer-events-auto hidden sm:flex active:scale-90"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div
                ref={tabsScrollRef}
                onMouseDown={handleTabsMouseDown}
                onMouseMove={handleTabsMouseMove}
                onMouseUp={handleTabsMouseUpOrLeave}
                onMouseLeave={handleTabsMouseUpOrLeave}
                className="w-full overflow-x-auto scroll-smooth hide-scrollbar select-none cursor-grab active:cursor-grabbing [touch-action:pan-x] overscroll-x-contain py-0.5"
              >
                <div className="flex items-center gap-1.5 sm:gap-2 w-max min-w-full px-1.5 sm:px-2">
                  {tabs.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={(e) => {
                          if (hasDraggedTabsRef.current) return;
                          setActiveTab(tab.id);
                          e.currentTarget.scrollIntoView({
                            behavior: 'smooth',
                            inline: 'center',
                            block: 'nearest',
                          });
                        }}
                        className={`px-4 sm:px-5 py-2 sm:py-2.5 rounded-full text-xs sm:text-[13px] font-heading whitespace-nowrap transition-all duration-200 cursor-pointer touch-target outline-none shrink-0 tracking-tight ${
                          isActive
                            ? '!bg-gradient-to-r !from-[#FF5500] !via-[#FF6D00] !to-[#FFA000] !text-white font-black shadow-[0_4px_14px_rgba(255,85,0,0.32),inset_0_1px_1px_rgba(255,255,255,0.45)] scale-[1.01]'
                            : 'text-slate-700 dark:text-zinc-200 font-bold hover:text-[#ea580c] dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.08] !bg-transparent border-transparent'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Tab Content Card */}
          <div className="relative glass-panel glass-details-content-card rounded-[18px] sm:rounded-[30px] md:rounded-[36px] px-5 py-6 sm:p-8 md:p-10 lg:p-12 mb-4 border border-white/90 dark:border-white/10 overflow-hidden">
            <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-br from-orange-500/15 via-amber-500/8 to-transparent rounded-full blur-3xl pointer-events-none hidden sm:block dark:hidden" />
            <div className="absolute bottom-0 left-0 w-80 h-80 bg-gradient-to-tr from-rose-500/10 via-transparent to-transparent rounded-full blur-3xl pointer-events-none hidden sm:block dark:hidden" />

            <div className="relative z-10">
              {currentTab && renderSectionContent(currentTab.content)}
            </div>
          </div>
        </div>

        {/* Sticky Bottom Action Dock (Matches Student Persistent Action Dock) */}
        {hasExternalRegistration && (
          <div className="sticky bottom-0 left-0 right-0 z-40 bg-white/94 dark:bg-[#16161a]/96 backdrop-blur-2xl border-t border-white/95 dark:border-white/12 shadow-[0_-8px_30px_rgba(15,23,42,0.10)] dark:shadow-[0_-8px_30px_rgba(0,0,0,0.5)] py-3 sm:py-3.5">
            <div className="max-w-5xl mx-auto px-4 sm:px-8 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-orange-500/15 dark:bg-orange-500/20 text-[#ea580c] dark:text-orange-400 border border-orange-300/40 dark:border-orange-500/30 flex items-center justify-center shrink-0">
                  <Ticket className="h-5 w-5 stroke-[2.2]" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-zinc-400 font-heading leading-tight truncate">
                    {isPaid ? 'Ticket Price' : 'Admission'}
                  </span>
                  <span className="text-2xl sm:text-3xl font-black font-heading text-[#0f172a] dark:text-white tracking-tight leading-none truncate">
                    {isPaid && event?.price_amount !== undefined && event?.price_amount !== null
                      ? `₹${event.price_amount}`
                      : isPaid
                        ? 'Paid'
                        : 'Free Entry'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {event?.status === 'CANCELLED' ? (
                  <div className="px-5 py-2.5 sm:px-7 sm:py-3 rounded-full bg-rose-500/15 dark:bg-rose-950/50 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-heading font-black text-xs sm:text-sm select-none">
                    Event Cancelled
                  </div>
                ) : (
                  <a
                    href={event.external_registration_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 sm:gap-2.5 px-6 sm:px-9 py-2.5 sm:py-3.5 rounded-full bg-gradient-to-r from-[#FF5E00] to-[#FFA000] text-white font-heading font-black text-sm sm:text-base tracking-wide hover:shadow-[0_10px_30px_rgba(255,94,0,0.45)] hover:scale-[1.02] active:scale-95 transition-all cursor-pointer shadow-[0_4px_18px_rgba(255,94,0,0.35)] touch-target"
                  >
                    <Ticket className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2.2]" />
                    <span>Book Ticket</span>
                    <ExternalLink className="h-3.5 w-3.5 sm:h-4 sm:w-4 stroke-[2.5]" />
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Enlarged QR Code Lightbox Modal */}
      {qrModalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md animate-fadeIn"
          onClick={() => setQrModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Enlarged Event QR Code"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-[28px] sm:rounded-[32px] glass-panel border border-white/90 dark:border-white/15 p-6 sm:p-7 shadow-[0_25px_60px_rgba(0,0,0,0.4)] flex flex-col items-center text-center gap-4 bg-white/95 dark:bg-[#1e1e24]/95"
          >
            <button
              type="button"
              onClick={() => setQrModalOpen(false)}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 flex items-center justify-center text-gray-600 dark:text-gray-300 transition-colors cursor-pointer"
              aria-label="Close QR Modal"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex flex-col gap-1 pr-6 pl-1">
              <span className="font-heading font-black text-xs uppercase tracking-wider text-[#ea580c] flex items-center justify-center gap-1.5">
                <QrCode className="h-4 w-4" /> Launch Mobile Pass
              </span>
              <h3 className="font-heading font-black text-lg sm:text-xl text-gray-950 dark:text-white line-clamp-1">
                {event.name}
              </h3>
            </div>

            <div className="w-56 h-56 sm:w-64 sm:h-64 p-3 bg-white rounded-2xl sm:rounded-3xl shadow-md border border-orange-500/25 flex items-center justify-center">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR code to launch mobile pass for ${event.name}`}
                  className="w-full h-full object-contain rounded-xl"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-400 font-mono text-sm">
                  Generating QR...
                </div>
              )}
            </div>

            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 font-medium leading-relaxed max-w-xs">
              Point your phone's camera at this QR code to instantly launch and view your mobile pass for this event.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
