import { useRef, type TouchEvent } from 'react';

const MIN_DISTANCE = 60;
const EDGE = 24; // Bildschirmrand gehört der Zurück-Geste des Browsers
const DECIDE_WITHIN_MS = 300; // danach beginnt das Markieren von Tagen durch Gedrückthalten

/** Waagrechtes Wischen erkennen, ohne Scrollen, Zoomen oder das Markieren von Tagen zu stören. */
export function useSwipe(onSwipe: (direction: 'prev' | 'next') => void) {
  const start = useRef<{ x: number; y: number; time: number; horizontal: boolean } | null>(null);

  return {
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0];
      const atEdge = t.clientX < EDGE || t.clientX > window.innerWidth - EDGE;
      start.current = e.touches.length > 1 || atEdge ? null : { x: t.clientX, y: t.clientY, time: e.timeStamp, horizontal: false };
    },
    onTouchMove: (e: TouchEvent) => {
      const s = start.current;
      if (!s || s.horizontal) return;
      const dx = Math.abs(e.touches[0].clientX - s.x);
      const dy = Math.abs(e.touches[0].clientY - s.y);
      if (Math.max(dx, dy) < 10) return;
      if (dx > dy * 1.5 && e.timeStamp - s.time < DECIDE_WITHIN_MS) s.horizontal = true;
      else start.current = null;
    },
    onTouchEnd: (e: TouchEvent) => {
      const s = start.current;
      start.current = null;
      if (!s?.horizontal) return;
      const dx = e.changedTouches[0].clientX - s.x;
      const dy = e.changedTouches[0].clientY - s.y;
      if (Math.abs(dx) >= MIN_DISTANCE && Math.abs(dx) > Math.abs(dy) * 1.5) onSwipe(dx < 0 ? 'next' : 'prev');
    },
    onTouchCancel: () => {
      start.current = null;
    },
  };
}
