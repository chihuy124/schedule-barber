"use client";

import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export interface PhotoLightboxState {
  photos: string[];
  index: number;
  title: string;
  subtitle?: string;
}

interface PhotoLightboxProps {
  state: PhotoLightboxState | null;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}

/**
 * Full-screen photo viewer: swipe (mobile), arrow buttons, ←/→/Esc keys, thumbnails strip.
 */
export function PhotoLightbox({
  state,
  onClose,
  onIndexChange,
}: PhotoLightboxProps) {
  const touchStartX = useRef<number | null>(null);

  const total = state?.photos.length ?? 0;
  const index = state?.index ?? 0;

  useEffect(() => {
    if (!state) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowLeft" && total > 1) {
        onIndexChange((index - 1 + total) % total);
      } else if (e.key === "ArrowRight" && total > 1) {
        onIndexChange((index + 1) % total);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state, total, index, onClose, onIndexChange]);

  if (!state || total === 0) return null;

  const goPrev = () => onIndexChange((index - 1 + total) % total);
  const goNext = () => onIndexChange((index + 1) % total);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={state.title}
      onClick={onClose}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null || total <= 1) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const delta = endX - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(delta) < 40) return;
        if (delta > 0) goPrev();
        else goNext();
      }}
      className="fixed inset-0 z-[70] flex flex-col justify-between bg-black/95 p-4 backdrop-blur-md"
    >
      {/* Top bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3"
      >
        <div className="min-w-0">
          <div className="truncate font-serif text-base font-bold text-ivory sm:text-lg">
            {state.title}
          </div>
          <div className="text-xs text-muted">
            {state.subtitle && <span>{state.subtitle} · </span>}
            Ảnh{" "}
            <strong className="text-gold-light">
              {index + 1}/{total}
            </strong>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng xem ảnh"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-charcoal/90 text-ivory hover:border-gold hover:text-gold-light"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Center image + prev/next */}
      <div className="relative mx-auto my-3 flex w-full max-w-4xl flex-1 items-center justify-center overflow-hidden">
        {total > 1 && (
          <button
            type="button"
            aria-label="Ảnh trước"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            className="absolute left-1 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/70 text-ivory backdrop-blur hover:border-gold hover:text-gold-light sm:left-3"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <img
          src={state.photos[index]}
          alt={`${state.title} - ảnh ${index + 1}`}
          onClick={(e) => e.stopPropagation()}
          className="max-h-[72vh] max-w-full rounded-2xl border border-gold/20 object-contain shadow-2xl"
        />

        {total > 1 && (
          <button
            type="button"
            aria-label="Ảnh tiếp theo"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            className="absolute right-1 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/70 text-ivory backdrop-blur hover:border-gold hover:text-gold-light sm:right-3"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Thumbnails */}
      {total > 1 ? (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mx-auto flex max-w-full items-center gap-2 overflow-x-auto pb-1"
        >
          {state.photos.map((url, idx) => (
            <button
              key={`lb-thumb-${idx}`}
              type="button"
              onClick={() => onIndexChange(idx)}
              className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                idx === index
                  ? "border-gold ring-2 ring-gold/40"
                  : "border-white/15 opacity-60 hover:opacity-100"
              }`}
            >
              <img
                src={url}
                alt={`Ảnh ${idx + 1}`}
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      ) : (
        <div className="h-2" />
      )}
    </div>
  );
}
