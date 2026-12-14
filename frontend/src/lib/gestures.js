import { useEffect, useRef } from 'react';

// Swipe left / right on touch screens. Ignores mostly-vertical moves so
// normal scrolling still works. Spread the result on the element:
//   <div {...useSwipe({ onLeft: next, onRight: prev })}>
export function useSwipe({ onLeft, onRight, min = 60 }) {
  const start = useRef(null);
  return {
    onTouchStart: (e) => {
      const t = e.touches[0];
      start.current = { x: t.clientX, y: t.clientY, time: Date.now() };
    },
    onTouchEnd: (e) => {
      const s = start.current;
      start.current = null;
      if (!s || Date.now() - s.time > 600) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (Math.abs(dx) < min || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      if (dx < 0) onLeft?.();
      else onRight?.();
    },
  };
}

// Keyboard shortcuts (tablets with keyboards, laptops). Skips typing in inputs.
export function useKeys(map, enabled = true) {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      const fn = ref.current[e.key] || ref.current[e.key.toLowerCase()];
      if (fn) {
        e.preventDefault();
        fn(e);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
