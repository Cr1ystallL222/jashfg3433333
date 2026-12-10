"use client";

import { useState, type KeyboardEventHandler, type UIEventHandler } from "react";

/** Общая логика для горизонтальных лент со snap по карточке / столбцу. */
export function useHorizontalSnap(itemCount: number) {
  const [activeIndex, setActiveIndex] = useState(0);

  const stepOf = (track: HTMLDivElement) => {
    const width = (track.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return width + gap;
  };

  const onScroll: UIEventHandler<HTMLDivElement> = (event) => {
    const track = event.currentTarget;
    const step = stepOf(track);
    if (step === 0) return;
    const next = Math.round(track.scrollLeft / step);
    setActiveIndex((current) => (current === next ? current : next));
  };

  const onKeyDown: KeyboardEventHandler<HTMLDivElement> = (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const track = event.currentTarget;
    if (track.scrollWidth <= track.clientWidth) return;
    const step = stepOf(track);
    if (step === 0) return;
    event.preventDefault();
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const column = Math.round(track.scrollLeft / step);
    const target = Math.max(0, Math.min(itemCount - 1, column + direction));
    track.scrollTo({ left: target * step, behavior: "smooth" });
  };

  return { activeIndex, onScroll, onKeyDown };
}
