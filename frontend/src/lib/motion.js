// Small, dependency-free helpers for the 3D look.
// Everything here only changes CSS variables or classes; the browser animates
// transform/opacity on the GPU, so React never re-renders on pointer moves.
import { useEffect } from 'react';

const mq = (q) => typeof window !== 'undefined' && window.matchMedia?.(q).matches;

export const prefersReducedMotion = () => mq('(prefers-reduced-motion: reduce)');
export const canHoverPrecisely = () => mq('(hover: hover) and (pointer: fine)');

// Mark slow or data-saving devices once, so CSS can turn off the ambient loops
// (the 3D layout stays, only the always-running animations stop).
export function markDeviceTier() {
  if (typeof document === 'undefined') return;
  const nav = navigator;
  const cores = nav.hardwareConcurrency || 4;
  const memory = nav.deviceMemory || 4;
  const saveData = nav.connection?.saveData === true;
  if (saveData || cores <= 2 || memory <= 2 || prefersReducedMotion()) {
    document.documentElement.classList.add('lite');
  }
}

// Tilts an element towards the pointer (mouse/trackpad only; touch scrolling stays smooth).
export function useTilt(ref, { max = 8 } = {}) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !canHoverPrecisely() || prefersReducedMotion()) return undefined;
    let frame = 0;
    let rect = null;
    const move = (e) => {
      rect = rect || el.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.setProperty('--ry', `${((x - 0.5) * 2 * max).toFixed(2)}deg`);
        el.style.setProperty('--rx', `${((0.5 - y) * 2 * max).toFixed(2)}deg`);
        el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
        el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      });
    };
    const enter = () => {
      rect = el.getBoundingClientRect();
      el.classList.add('is-tilting');
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      rect = null;
      el.classList.remove('is-tilting');
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    };
    el.addEventListener('pointerenter', enter, { passive: true });
    el.addEventListener('pointermove', move, { passive: true });
    el.addEventListener('pointerleave', leave, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, [ref, max]);
}

// Pauses an element's CSS animations while it is off screen.
export function usePauseOffscreen(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([entry]) => {
      el.classList.toggle('is-offscreen', !entry.isIntersecting);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
}
