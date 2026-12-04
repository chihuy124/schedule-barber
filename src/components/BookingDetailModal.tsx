"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Ban,
  Banknote,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  History,
  Loader2,
  MessageCircle,
  Phone,
  RotateCcw,
  Scissors,
  Sparkles,
  User,
  X,
  ZoomIn,
} from "lucide-react";
import {
  PhotoLightbox,
  type PhotoLightboxState,
} from "@/components/PhotoLightbox";
import type {
  AdminBookingDetailResponse,
  BookingStatus,
  BookingWithDetails,
  HairRecord,
  PaymentMethod,
  PaymentStatus,
  Service,
} from "@/lib/types";
import {
  BOOKING_STATUS_META,
  formatDateVi,
  formatPhoneDisplay,
  formatVND,
} from "@/lib/utils";

interface BookingDetailModalProps {
  booking: BookingWithDetails;
  services: Service[];
  today: string;
  focusHair?: boolean;
  refreshKey: number;
  onClose: () => void;
  onSelectBooking: (booking: BookingWithDetails) => void;
  onUpdateStatus: (
    booking: BookingWithDetails,
    status: BookingStatus
  ) => Promise<void>;
  onUpdatePayment: (
    booking: BookingWithDetails,
    paymentStatus: PaymentStatus,
    paymentMethod?: PaymentMethod
  ) => Promise<void>;
  onSaveHairRecord: (booking: BookingWithDetails) => void;
  isPending: (key: string) => boolean;
  isAnyPendingWithPrefix: (prefix: string) => boolean;
}

function formatCreatedAtVi(raw: string): string {
  if (!raw) return "";
  // SQLite datetime('now') is UTC "YYYY-MM-DD HH:MM:SS"
  const iso = raw.includes("T") ? raw : `${raw.replace(" ", "T")}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function zaloPhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function BookingDetailModal({
  booking: bookingProp,
  services,
  today,
  focusHair = false,
  refreshKey,
  onClose,
  onSelectBooking,
  onUpdateStatus,
  onUpdatePayment,
  onSaveHairRecord,
  isPending,
  isAnyPendingWithPrefix,
}: BookingDetailModalProps) {
  const [detail, setDetail] = useState<AdminBookingDetailResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [lightbox, setLightbox] = useState<PhotoLightboxState | null>(null);
  const hairSectionRef = useRef<HTMLDivElement | null>(null);
  const didAutoScrollRef = useRef(false);
  const requestIdRef = useRef(0);

  const bookingId = bookingProp.id;

  const loadDetail = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/bookings/${bookingId}`, {
        cache: "no-store",
      });
      const json = await res.json();
      // Ignore stale responses when admin quickly switches between bookings
      if (requestId !== requestIdRef.current) return;
      if (!res.ok) {
        setError(json.error || "Không thể tải chi tiết lịch hẹn.");
        return;
      }
      setDetail(json as AdminBookingDetailResponse);
    } catch {
      if (requestId === requestIdRef.current) {
        setError("Không thể kết nối máy chủ.");
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [bookingId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail, refreshKey]);

  // Reset auto-scroll when switching booking
  useEffect(() => {
    didAutoScrollRef.current = false;
    setDetail(null);
  }, [bookingId]);

  // Auto-scroll to hair record section when opened via "Xem hồ sơ tóc"
  useEffect(() => {
    if (!focusHair || !detail || didAutoScrollRef.current) return;
    didAutoScrollRef.current = true;
    requestAnimationFrame(() => {
      hairSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }, [focusHair, detail]);

  // Close on Escape (unless lightbox is open, which handles its own Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !lightbox) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightbox, onClose]);

  const bk =
    detail && detail.booking.id === bookingProp.id ? detail.booking : bookingProp;
  const meta = BOOKING_STATUS_META[bk.status];
  const isClosedStatus = ["completed", "cancelled", "no_show"].includes(
    bk.status
  );
  const canTakePayment = !["cancelled", "no_show"].includes(bk.status);

  // Per-service price breakdown (shown only when it matches the booked total)
  const serviceLines = bk.service_ids.map((id, idx) => {
    const svc = services.find((s) => s.id === id);
    return {
      key: `${id}-${idx}`,
      name: bk.service_names[idx] ?? svc?.name ?? `Dịch vụ #${id}`,
      price: svc?.price ?? null,
      duration: svc?.duration_minutes ?? null,
    };
  });
  const breakdownSum = serviceLines.reduce((s, l) => s + (l.price ?? 0), 0);
  const showBreakdownPrices =
    serviceLines.length > 1 &&
    serviceLines.every((l) => l.price !== null) &&
    breakdownSum === bk.total_price;

  const bookingHairRecords: HairRecord[] =
    detail && detail.booking.id === bk.id ? detail.booking_hair_records : [];

  const openPhotos = (rec: HairRecord, index = 0) => {
    if (rec.photo_urls.length === 0) return;
    setLightbox({
      photos: rec.photo_urls,
      index,
      title: rec.style_name,
      subtitle: formatDateVi(rec.cut_date, today),
    });
  };

  const handleCopyPhone = () => {
    navigator.clipboard?.writeText(bk.customer_phone);
    setCopiedPhone(true);
    setTimeout(() => setCopiedPhone(false), 1600);
  };

  const renderHairRecordCard = (rec: HairRecord, compact = false) => (
    <div
      key={rec.id}
      className="space-y-3 rounded-2xl border border-gold/25 bg-obsidian/70 p-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-serif text-base font-bold text-ivory">
            {rec.style_name}
          </div>
          <div className="text-[11px] text-muted">
            {formatDateVi(rec.cut_date, today)}
            {rec.barber_name ? ` · Thợ ${rec.barber_name}` : ""}
          </div>
        </div>
        {rec.photo_urls.length > 0 && (
          <button
            type="button"
            onClick={() => openPhotos(rec, 0)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-2.5 py-1.5 text-[11px] font-semibold text-gold-light hover:bg-gold hover:text-obsidian"
          >
            <ZoomIn className="h-3.5 w-3.5" />
            Xem {rec.photo_urls.length} ảnh
          </button>
        )}
      </div>

      {rec.photo_urls.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-0.5">
          {rec.photo_urls.map((url, idx) => (
            <button
              key={`${rec.id}-p-${idx}`}
              type="button"
              onClick={() => openPhotos(rec, idx)}
              aria-label={`Xem ảnh ${idx + 1} của ${rec.style_name}`}
              className={`relative shrink-0 overflow-hidden rounded-xl border border-gold/25 bg-charcoal transition hover:border-gold ${
                compact ? "h-16 w-16" : "h-24 w-24"
              }`}
            >
              <img
                src={url}
                alt={`${rec.style_name} - ảnh ${idx + 1}`}
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {rec.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {rec.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-gold/25 bg-gold/10 px-2 py-0.5 text-[10px] font-medium text-gold-light"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {rec.technical_note && (
        <div className="rounded-xl border border-white/5 bg-charcoal/80 p-3 text-xs leading-relaxed text-ivory/85">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-gold">
            Công thức kỹ thuật
          </span>
          {rec.technical_note}
        </div>
      )}
    </div>
  );

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Chi tiết lịch hẹn ${bk.code}`}
          onClick={(e) => e.stopPropagation()}
          className="card-classic flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl shadow-2xl sm:rounded-3xl"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-gold-light">
                  {bk.code}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${meta?.colorClass}`}
                >
                  {meta?.label ?? bk.status}
                </span>
                {bk.source === "walk_in" && (
                  <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-300">
                    Vãng lai
                  </span>
                )}
                {loading && detail && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-gold" />
                )}
              </div>
              <h3 className="truncate font-serif text-xl font-bold text-ivory">
                {bk.customer_name}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng chi tiết"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-surface text-muted hover:border-gold/40 hover:text-ivory"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {/* Time & barber */}
            <div className="grid gap-3 rounded-2xl border border-white/5 bg-obsidian/55 p-4 sm:grid-cols-3">
              <div className="flex items-start gap-2.5">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                <div>
                  <div className="text-[11px] text-muted">Ngày hẹn</div>
                  <div className="text-sm font-semibold text-ivory">
                    {formatDateVi(bk.date, today)}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                <div>
                  <div className="text-[11px] text-muted">Khung giờ</div>
                  <div className="text-sm font-semibold text-gold-light">
                    {bk.start_time} – {bk.end_time}{" "}
                    <span className="text-xs font-normal text-muted">
                      ({bk.total_duration}p)
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Scissors className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                <div>
                  <div className="text-[11px] text-muted">Thợ thực hiện</div>
                  <div className="text-sm font-semibold text-ivory">
                    {bk.barber_name}
                  </div>
                </div>
              </div>
            </div>

            {/* Contact */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/5 bg-obsidian/40 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <User className="h-4 w-4 text-gold" />
                <div>
                  <div className="text-[11px] text-muted">Số điện thoại</div>
                  <div className="font-mono text-sm font-semibold text-ivory">
                    {formatPhoneDisplay(bk.customer_phone)}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`tel:${bk.customer_phone}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/35 hover:bg-emerald-500/25"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Gọi
                </a>
                <a
                  href={`https://zalo.me/${zaloPhone(bk.customer_phone)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-300 ring-1 ring-sky-500/35 hover:bg-sky-500/25"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Zalo
                </a>
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-surface px-3 py-2 text-xs font-medium text-ivory hover:border-gold/40"
                >
                  {copiedPhone ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-muted" />
                  )}
                  {copiedPhone ? "Đã copy" : "Copy SĐT"}
                </button>
              </div>
            </div>

            {/* Services */}
            <div className="space-y-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">
                Dịch vụ
              </h4>
              <div className="divide-y divide-white/5 rounded-2xl border border-white/5 bg-obsidian/40">
                {serviceLines.map((line) => (
                  <div
                    key={line.key}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                  >
                    <span className="text-ivory/90">
                      {line.name}
                      {line.duration ? (
                        <span className="ml-1.5 text-xs text-muted">
                          · {line.duration}p
                        </span>
                      ) : null}
                    </span>
                    {showBreakdownPrices && line.price !== null && (
                      <span className="shrink-0 text-xs text-muted">
                        {formatVND(line.price)}
                      </span>
                    )}
                  </div>
                ))}
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-xs uppercase tracking-wider text-muted">
                    Tổng tiền
                  </span>
                  <span className="font-serif text-lg font-bold text-gold-light">
                    {formatVND(bk.total_price)}
                  </span>
                </div>
              </div>
              {bk.note && (
                <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-3.5 py-2.5 text-xs italic text-amber-200/90">
                  Ghi chú: &ldquo;{bk.note}&rdquo;
                </p>
              )}
              <p className="text-[11px] text-muted">
                Đặt lúc {formatCreatedAtVi(bk.created_at)} ·{" "}
                {bk.source === "walk_in" ? "Thêm tại tiệm" : "Khách đặt online"}
              </p>
            </div>

            {/* Hair record for THIS booking */}
            <div ref={hairSectionRef} className="scroll-mt-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">
                  <Sparkles className="h-3.5 w-3.5" />
                  Hồ sơ tóc lần này
                </h4>
                <button
                  type="button"
                  onClick={() => onSaveHairRecord(bk)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gold/35 bg-gold/10 px-2.5 py-1.5 text-[11px] font-semibold text-gold-light hover:bg-gold hover:text-obsidian"
                >
                  <Camera className="h-3.5 w-3.5" />
                  {bookingHairRecords.length > 0
                    ? "Thêm hồ sơ"
                    : "Lưu Hồ sơ tóc"}
                </button>
              </div>

              {loading && !detail ? (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/5 bg-obsidian/40 py-6 text-xs text-muted">
                  <Loader2 className="h-4 w-4 animate-spin text-gold" />
                  Đang tải hồ sơ tóc...
                </div>
              ) : bookingHairRecords.length > 0 ? (
                <div className="space-y-3">
                  {bookingHairRecords.map((rec) => renderHairRecordCard(rec))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-gold/25 bg-obsidian/40 px-4 py-5 text-center text-xs text-muted">
                  Chưa lưu hồ sơ tóc cho lần cắt này.
                </div>
              )}

              {detail?.latest_other_hair_record && (
                <div className="space-y-2 pt-1">
                  <div className="text-[11px] font-medium text-muted">
                    Hồ sơ gần nhất trước đó:
                  </div>
                  {renderHairRecordCard(detail.latest_other_hair_record, true)}
                </div>
              )}
            </div>

            {/* Customer history */}
            <div className="space-y-2.5">
              <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">
                <History className="h-3.5 w-3.5" />
                Lịch sử khách
              </h4>

              {error ? (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                  {error}
                </div>
              ) : !detail ? (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/5 bg-obsidian/40 py-6 text-xs text-muted">
                  <Loader2 className="h-4 w-4 animate-spin text-gold" />
                  Đang tải lịch sử...
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-xl border border-white/5 bg-obsidian/50 px-3 py-2.5">
                      <div className="text-[10px] text-muted">Đã cắt</div>
                      <div className="font-serif text-lg font-bold text-emerald-300">
                        {detail.stats.completed_count} lần
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/5 bg-obsidian/50 px-3 py-2.5">
                      <div className="text-[10px] text-muted">Đã chi</div>
                      <div className="font-serif text-lg font-bold text-gold-light">
                        {formatVND(detail.stats.total_spent)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/5 bg-obsidian/50 px-3 py-2.5">
                      <div className="text-[10px] text-muted">Không đến / Hủy</div>
                      <div className="font-serif text-lg font-bold text-ivory">
                        {detail.stats.no_show_count} / {detail.stats.cancelled_count}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/5 bg-obsidian/50 px-3 py-2.5">
                      <div className="text-[10px] text-muted">Lần đầu</div>
                      <div className="text-sm font-semibold text-ivory">
                        {detail.stats.first_visit_date
                          ? formatDateVi(detail.stats.first_visit_date, today)
                          : "—"}
                      </div>
                    </div>
                  </div>

                  {detail.recent_bookings.length === 0 ? (
                    <p className="rounded-xl border border-white/5 bg-obsidian/40 px-3.5 py-3 text-center text-xs text-muted">
                      Đây là lịch hẹn đầu tiên của khách.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/5 rounded-2xl border border-white/5 bg-obsidian/40">
                      {detail.recent_bookings.map((rb) => {
                        const rbMeta = BOOKING_STATUS_META[rb.status];
                        return (
                          <button
                            key={rb.id}
                            type="button"
                            onClick={() => onSelectBooking(rb)}
                            className="flex w-full flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs transition hover:bg-white/[0.03]"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-ivory">
                                {formatDateVi(rb.date, today)} · {rb.start_time}
                              </div>
                              <div className="truncate text-muted">
                                {rb.service_names.join(" + ")}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-gold-light">
                                {formatVND(rb.total_price)}
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] ${rbMeta?.colorClass}`}
                              >
                                {rbMeta?.label ?? rb.status}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Footer actions */}
          <div className="space-y-2.5 border-t border-white/10 bg-charcoal/95 px-5 py-3.5">
            {canTakePayment && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                {bk.payment_status === "paid" ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Đã thu {formatVND(bk.total_price)} (
                      {bk.payment_method === "transfer"
                        ? "Chuyển khoản"
                        : "Tiền mặt"}
                      )
                    </span>
                    <button
                      type="button"
                      disabled={isAnyPendingWithPrefix(`pay:${bk.id}:`)}
                      onClick={() => onUpdatePayment(bk, "unpaid")}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-700/80 px-2.5 py-1 text-[11px] text-muted hover:text-ivory disabled:opacity-50"
                    >
                      {isPending(`pay:${bk.id}:unpaid:none`) ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3 w-3" />
                      )}
                      Hoàn tác chưa thu
                    </button>
                  </>
                ) : (
                  <div className="flex w-full flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isAnyPendingWithPrefix(`pay:${bk.id}:`)}
                      onClick={() => onUpdatePayment(bk, "paid", "cash")}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                    >
                      {isPending(`pay:${bk.id}:paid:cash`) ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Banknote className="h-3.5 w-3.5" />
                      )}
                      Đã nhận tiền mặt
                    </button>
                    <button
                      type="button"
                      disabled={isAnyPendingWithPrefix(`pay:${bk.id}:`)}
                      onClick={() => onUpdatePayment(bk, "paid", "transfer")}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-xs font-semibold text-gold-light hover:bg-gold hover:text-obsidian disabled:opacity-50"
                    >
                      {isPending(`pay:${bk.id}:paid:transfer`) ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CreditCard className="h-3.5 w-3.5" />
                      )}
                      Đã nhận chuyển khoản
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {!isClosedStatus && (
                <>
                  <button
                    type="button"
                    disabled={isAnyPendingWithPrefix(`status:${bk.id}:`)}
                    onClick={() => onUpdateStatus(bk, "completed")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50"
                  >
                    {isPending(`status:${bk.id}:completed`) ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    Hoàn thành
                  </button>
                  <button
                    type="button"
                    disabled={isAnyPendingWithPrefix(`status:${bk.id}:`)}
                    onClick={() => onUpdateStatus(bk, "no_show")}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 px-2.5 py-2 text-xs text-red-300 hover:bg-red-500/10 disabled:opacity-50"
                  >
                    {isPending(`status:${bk.id}:no_show`) ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Ban className="h-3.5 w-3.5" />
                    )}
                    Không đến
                  </button>
                  <button
                    type="button"
                    disabled={isAnyPendingWithPrefix(`status:${bk.id}:`)}
                    onClick={() => onUpdateStatus(bk, "cancelled")}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-2 text-xs text-zinc-400 hover:text-ivory disabled:opacity-50"
                  >
                    {isPending(`status:${bk.id}:cancelled`) && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Hủy
                  </button>
                </>
              )}
              <a
                href={`/booking/${bk.code}`}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs font-medium text-ivory hover:border-gold/40 hover:text-gold-light"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Mở vé của khách
              </a>
            </div>
          </div>
        </div>
      </div>

      <PhotoLightbox
        state={lightbox}
        onClose={() => setLightbox(null)}
        onIndexChange={(index) =>
          setLightbox((prev) => (prev ? { ...prev, index } : null))
        }
      />
    </>
  );
}
