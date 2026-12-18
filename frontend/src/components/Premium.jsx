import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Check, Phone, MessageCircle, X, Lock, CreditCard, PartyPopper } from 'lucide-react';
import { get, post } from '../lib/api';
import { useSite } from '../lib/site';
import { useAuth } from '../lib/auth';
import { formatDate } from '../lib/format';

export function PremiumBadge({ className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 px-2 py-0.5 text-[10px] font-black uppercase text-amber-950 ${className}`}
    >
      <Crown className="h-3 w-3" /> Premium
    </span>
  );
}

export function FreeBadge({ className = '' }) {
  return (
    <span
      className={`inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black uppercase text-emerald-700 ${className}`}
    >
      Free
    </span>
  );
}

// Indian 10-digit numbers get the +91 country code for WhatsApp.
function whatsappLink(phone, text) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : '';
}

// Loads Razorpay Checkout only when a student starts a payment.
let checkoutScript = null;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (!checkoutScript) {
    checkoutScript = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = 'https://checkout.razorpay.com/v1/checkout.js';
      el.onload = resolve;
      el.onerror = () => {
        checkoutScript = null;
        reject(new Error('Could not load the payment page. Check your internet and try again.'));
      };
      document.body.appendChild(el);
    });
  }
  return checkoutScript;
}

// Plans the student can pay for online (shown only when Razorpay is set up).
function OnlinePlans({ onPaid }) {
  const { replaceUser } = useAuth();
  const [info, setInfo] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    get('/payments/plans')
      .then(setInfo)
      .catch(() => { setLoadError(true); setInfo({ enabled: false, plans: [] }); });
  }, []);

  if (!info) return <p className="text-xs text-slate-500">Checking online payment options…</p>;
  if (!info.enabled || !info.plans.length) return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
      Online payment is temporarily unavailable. Please use WhatsApp to contact our team, or try again later.
      {loadError && <span className="mt-1 block">Could not check payment options. Please refresh the page.</span>}
    </div>
  );

  const pay = async (plan) => {
    setErr('');
    setBusy(plan.id);
    try {
      await loadCheckout();
      const order = await post('/payments/order', { planId: plan.id });
      await new Promise((resolve, reject) => {
        const rzp = new window.Razorpay({
          key: order.keyId,
          order_id: order.orderId,
          amount: order.amount,
          currency: order.currency,
          name: order.name || 'Premium',
          description: `${plan.name} Premium`,
          prefill: order.prefill,
          theme: { color: '#0e5a85' },
          handler: async (resp) => {
            try {
              const d = await post('/payments/verify', resp);
              replaceUser(d.user);
              resolve();
            } catch (verifyError) {
              // Checkout succeeded, but the verify request may have failed in transit.
              // Give the signed Razorpay webhook time to activate Premium before asking
              // the student to contact support. Never ask them to pay again here.
              try {
                for (let attempt = 0; attempt < 12; attempt += 1) {
                  const status = await get(`/payments/status?orderId=${encodeURIComponent(resp.razorpay_order_id)}`);
                  if (status.status === 'paid') {
                    replaceUser(status.user);
                    resolve();
                    return;
                  }
                  await new Promise((done) => window.setTimeout(done, 1000));
                }
                reject(new Error('Payment received, but Premium activation is still pending. Please do not pay again. Refresh your account in a minute or contact our helpline with your payment ID.'));
              } catch {
                reject(new Error('We could not confirm this payment yet. Please do not pay again. Contact our helpline with your payment ID.'));
              }
            }
          },
          modal: { ondismiss: () => reject(new Error('')) },
        });
        rzp.on('payment.failed', (r) => reject(new Error(r?.error?.description || 'Payment failed. No money was taken.')));
        rzp.open();
      });
      onPaid();
    } catch (e) {
      if (e.message) setErr(e.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-2">
      <div className="text-xs font-black uppercase tracking-wide text-slate-500">Pay online (UPI, card, net banking)</div>
      {info.plans.map((p) => (
        <button
          key={p.id}
          disabled={Boolean(busy)}
          onClick={() => pay(p)}
          className="flex w-full items-center justify-between rounded-2xl border-2 border-slate-200 px-4 py-3 text-left transition hover:border-amber-500 hover:bg-amber-50 disabled:opacity-60"
        >
          <span>
            <span className="block text-sm font-black text-slate-900">{p.name}</span>
            <span className="text-[11px] text-slate-500">
              {p.days} days • ₹{Math.round(p.price / (p.days / 30))}/month
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-sm font-black text-amber-950">
            <CreditCard className="h-4 w-4" /> {busy === p.id ? 'Opening…' : `₹${p.price}`}
          </span>
        </button>
      ))}
      {err && <p className="rounded-xl bg-rose-50 p-2 text-xs font-semibold text-rose-700">{err}</p>}
    </div>
  );
}

// Explains Premium and how to get it. Shown when a student taps locked content.
export function PremiumModal({ onClose, itemTitle = '' }) {
  const { site } = useSite();
  const { user } = useAuth();
  const [paid, setPaid] = useState(false);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const title = site?.premiumTitle || 'Premium';
  const benefits = site?.premiumBenefits || [];
  // Use the current support number consistently for both WhatsApp and calls.
  // This intentionally overrides stale values saved in the site's settings.
  const helpline = '9528934865';
  const whatsappNumber = '9528934865';
  const msg = `Hi, I want ${title}.${user ? ` My account email: ${user.email}.` : ''}${itemTitle ? ` (For: ${itemTitle})` : ''}`;
  const wa = whatsappLink(whatsappNumber, msg);

  return (
    <div
      className="animate-fade fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/70 p-0 sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        <div className="relative bg-gradient-to-br from-nurse-900 to-nurse-700 p-5 text-white">
          <button onClick={onClose} className="absolute right-3 top-3 rounded-full p-2 text-nurse-200 hover:bg-white/10" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400 text-amber-950">
            <Crown className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-lg font-black">{title}</h2>
          {itemTitle && <p className="mt-0.5 text-xs text-nurse-200">“{itemTitle}” is part of Premium.</p>}
          {site?.premiumPrice && <div className="mt-2 text-2xl font-black text-amber-300">{site.premiumPrice}</div>}
        </div>
        <div className="space-y-4 p-5">
          {benefits.length > 0 && (
            <ul className="space-y-2 text-sm text-slate-700">
              {benefits.map((b, i) => (
                <li key={i} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {b}
                </li>
              ))}
            </ul>
          )}
          {paid ? (
            <div className="space-y-3 text-center">
              <PartyPopper className="mx-auto h-10 w-10 text-amber-500" />
              <p className="text-sm font-bold text-slate-800">Payment done. Premium is now on for your account!</p>
              <button onClick={() => window.location.reload()} className="btn-primary w-full">
                Start learning
              </button>
            </div>
          ) : !user ? (
            <Link to="/login" state={{ from: window.location.pathname }} className="btn-primary w-full" onClick={onClose}>
              <Lock className="h-4 w-4" /> Log in first
            </Link>
          ) : (
            <>
              <OnlinePlans onPaid={() => setPaid(true)} />
              {site?.premiumHowTo && (
                <p className="rounded-2xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">{site.premiumHowTo}</p>
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                {wa && (
                  <a href={wa} target="_blank" rel="noreferrer" className="btn-primary flex-1 bg-emerald-600 hover:bg-emerald-700">
                    <MessageCircle className="h-4 w-4" /> WhatsApp us
                  </a>
                )}
                {helpline && (
                  <a href={`tel:${helpline.replace(/[^\d+]/g, '')}`} className="btn-light flex-1">
                    <Phone className="h-4 w-4" /> Call {helpline}
                  </a>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// Small status line for the profile page.
export function PremiumStatus({ user }) {
  if (!user || user.role === 'admin') return null;
  if (user.isPremium)
    return (
      <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-black text-amber-950">
        <Crown className="h-3.5 w-3.5" /> Premium till {formatDate(user.premiumUntil)}
      </div>
    );
  return null;
}
