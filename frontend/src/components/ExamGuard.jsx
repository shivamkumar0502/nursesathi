import { useEffect, useMemo, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { EyeOff } from 'lucide-react';

// Makes copying a live test harder. A website cannot switch off a phone's screenshot buttons
// (no browser allows it), so this does what is possible:
//  - the student's name and email are printed across the screen, so a leaked picture shows its source
//  - the questions are covered when the page loses focus or a screenshot shortcut is noticed
//  - copy, right-click, drag, save and print are off
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || '');

export function useExamGuard() {
  // '' = visible, 'away' = page not in focus (lifts by itself), 'shot' = shortcut noticed (student must tap)
  const [reason, setReason] = useState('');

  useEffect(() => {
    // flushSync: the cover has to be on screen before the screenshot tool reads it
    const cover = (why) => flushSync(() => setReason((cur) => (cur === 'shot' ? cur : why)));
    const lift = () => !document.hidden && setReason((cur) => (cur === 'away' ? '' : cur));
    const away = () => cover('away');
    const onVisibility = () => (document.hidden ? away() : lift());
    const onKey = (e) => {
      const key = String(e.key || '').toLowerCase();
      const command = e.ctrlKey || e.metaKey;
      // Print Screen, Win+Shift+S (Windows key) and Cmd+Shift+3/4/5 (Mac)
      if (key === 'printscreen' || (isMac() ? e.metaKey && e.shiftKey : key === 'meta')) {
        cover('shot');
        return;
      }
      if (command && ['p', 's', 'c', 'x', 'a', 'u'].includes(key)) e.preventDefault();
    };
    const onKeyUp = (e) => {
      // Windows reports Print Screen only on key-up, after the picture is on the clipboard
      if (e.key !== 'PrintScreen') return;
      cover('shot');
      navigator.clipboard?.writeText('Screenshots are not allowed during the test.').catch(() => {});
    };
    // Three-finger swipe is the screenshot gesture on many Android phones
    const onTouch = (e) => e.touches.length >= 3 && cover('shot');
    const block = (e) => e.preventDefault();
    const blocked = ['copy', 'cut', 'contextmenu', 'dragstart'];

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', away);
    window.addEventListener('focus', lift);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('touchstart', onTouch, { passive: true });
    blocked.forEach((name) => document.addEventListener(name, block));
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', away);
      window.removeEventListener('focus', lift);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('touchstart', onTouch);
      blocked.forEach((name) => document.removeEventListener(name, block));
    };
  }, []);

  return { reason, resume: () => setReason('') };
}

const escapeXml = (s) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

export default function ExamGuard({ guard, watermark }) {
  const background = useMemo(() => {
    const text = escapeXml(watermark.slice(0, 70));
    const width = Math.max(240, watermark.length * 7 + 40);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="150"><text x="50%" y="50%" text-anchor="middle" transform="rotate(-20 ${width / 2} 75)" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#102660" fill-opacity="0.13">${text}</text></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }, [watermark]);

  return createPortal(
    <>
      {watermark && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[45] print:hidden" style={{ backgroundImage: background }} />
      )}
      {guard.reason && (
        <div
          role="alertdialog"
          aria-label="Questions hidden"
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-nurse-950 p-6 text-center text-white print:hidden"
        >
          <EyeOff className="h-10 w-10 text-amber-400" />
          <h2 className="text-lg font-black">Questions are hidden</h2>
          <p className="max-w-xs text-sm text-nurse-200">
            Screenshots and screen recording are not allowed during the test. Your timer is still running.
          </p>
          <button type="button" onClick={guard.resume} className="mt-2 min-h-[44px] rounded-xl bg-amber-400 px-6 text-sm font-black text-nurse-950">
            Continue test
          </button>
        </div>
      )}
      <p className="hidden p-10 text-center text-lg font-bold print:block">Printing is not allowed during the test.</p>
    </>,
    document.body
  );
}
