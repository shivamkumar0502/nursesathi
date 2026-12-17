import { useEffect, useState } from 'react';
import { ArrowUp, ArrowDown, Trash2, Plus, RotateCcw, Save } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { put, post } from '../../lib/api';
import { useSite } from '../../lib/site';
import { Loader, ErrorBox } from '../../components/ui';
import Icon, { ICONS, COLORS } from '../../components/Icon';
import { Field, Toggle, TagsInput, LinesInput, ConfirmButton, PageTitle, useToast } from '../../components/admin/ui';

const LINK_HINTS = ['/classes', '/tests', '/tests?kind=pyq', '/notes', '/performance', '/explanations', '/jobs', '/ranks'];

function Section({ title, sub, children }) {
  return (
    <div className="card p-5">
      <h3 className="text-sm font-black text-slate-800">{title}</h3>
      {sub && <p className="mb-3 text-xs text-slate-500">{sub}</p>}
      <div className="mt-3 space-y-3">{children}</div>
    </div>
  );
}

export default function SettingsPage() {
  const toast = useToast();
  const { reloadSite } = useSite();
  const { data, error, loading, reload } = useApi('/admin/settings');
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) setS(data.site);
  }, [data]);

  if (loading || !s) return error ? <ErrorBox message={error} onRetry={reload} /> : <Loader />;

  const set = (k) => (e) => setS({ ...s, [k]: e?.target ? (e.target.type === 'number' ? Number(e.target.value) : e.target.value) : e });
  const text = (k, label, hint, placeholder) => (
    <Field label={label} hint={hint}>
      <input className="input" value={s[k] ?? ''} onChange={set(k)} placeholder={placeholder} />
    </Field>
  );

  const mods = s.modules || [];
  const setMod = (i, k, v) => setS({ ...s, modules: mods.map((m, j) => (j === i ? { ...m, [k]: v } : m)) });
  const moveMod = (i, d) => {
    const arr = [...mods];
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    setS({ ...s, modules: arr });
  };

  const save = async () => {
    setBusy(true);
    try {
      await put('/admin/settings', s);
      toast('Settings saved — the site is updated');
      reloadSite();
    } catch (e) {
      toast(e.message, 'error');
    }
    setBusy(false);
  };

  const reset = async () => {
    try {
      const d = await post('/admin/settings/reset');
      setS(d.site);
      reloadSite();
      toast('Settings reset to the original');
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <>
      <PageTitle
        title="Site settings"
        sub="Change every text and tile on the student site. Click Save when done."
        action={
          <div className="flex gap-2">
            <ConfirmButton onConfirm={reset} confirmText="Reset everything?" className="border border-rose-200 px-3 py-2">
              <RotateCcw className="mr-1 inline h-3.5 w-3.5" /> Reset
            </ConfirmButton>
            <button onClick={save} disabled={busy} className="btn-primary">
              <Save className="h-4 w-4" /> {busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Header" sub="The blue bar at the top of every page.">
          <div className="grid grid-cols-2 gap-3">
            {text('brandName', 'Brand (white part)')}
            {text('brandHighlight', 'Brand (yellow part)')}
          </div>
          {text('headerTagline', 'Small line under the brand')}
          <Toggle checked={s.showLiveBadge} onChange={set('showLiveBadge')} label='Show red "LIVE" badge' />
          {text('announcement', 'Yellow announcement bar (leave empty to hide)', null, 'NORCET 9 admit card is out!')}
          {text('announcementLink', 'Announcement link (optional)', 'A page like /jobs or a full https:// address')}
        </Section>

        <Section title="Home page hero" sub="The big blue card at the top of the home page.">
          <div className="grid grid-cols-2 gap-3">
            {text('heroEmoji', 'Emblem emoji')}
            {text('heroEmblemText', 'Emblem text')}
          </div>
          {text('heroKicker', 'Small line above the brand')}
          {text('heroSubtitle', 'Yellow line under the brand')}
          {text('heroRibbon', 'Yellow ribbon')}
          {text('heroDescription', 'Bottom line')}
        </Section>

        <Section title="Home page sections">
          <div className="grid grid-cols-2 gap-3">
            {text('modulesTitle', 'Tiles title')}
            {text('modulesBadge', 'Tiles right text')}
          </div>
          {text('featuredTitle', 'Featured tests title')}
          <div className="grid grid-cols-2 items-end gap-3">
            {text('jobsTitle', 'Job alerts title')}
            <div className="pb-2">
              <Toggle checked={s.showJobsOnHome} onChange={set('showJobsOnHome')} label="Show job alerts on home" />
            </div>
          </div>
          {text('mottoText', 'Motto (dark box at the bottom)')}
          {text('mottoSub', 'Motto small line')}
        </Section>

        <Section title="Tests and results">
          <Field
            label="Exam categories"
            hint="Comma separated. Filter chips on the Tests page. Keep 'Other Nursing' last: tests with any other exam name show there."
          >
            <TagsInput value={s.examCategories || []} onChange={set('examCategories')} />
          </Field>
          {text('cutoffLabel', 'Cut-off box title (result page)')}
          <Field label="Cut-off percent">
            <input type="number" min={0} max={100} className="input" value={s.cutoffPercent} onChange={set('cutoffPercent')} />
          </Field>
          {text('helpline', 'Helpline number (shown on solutions and the Premium box)')}
          {text('premiumWhatsapp', 'Premium WhatsApp number', '10-digit Indian mobile number; used only by the Premium WhatsApp button.', '9528934865')}
          {text('contactEmail', 'Contact email')}
        </Section>

        <Section
          title="Premium plan"
          sub="Shown when a student taps a Premium video, test or note. Students pay online (Razorpay), or you turn Premium on in Users."
        >
          {text('premiumTitle', 'Plan name', null, 'Nurse Sathi Premium')}
          {text('premiumPrice', 'Price text (optional)', null, '₹499 / 6 months')}
          <Field
            label="Plans for online payment"
            hint="Students pay these with Razorpay (when the server has Razorpay keys). Price in rupees."
          >
            <div className="space-y-2">
              {(s.premiumPlans || []).map((p, i) => {
                const setPlan = (k, v) => setS({ ...s, premiumPlans: s.premiumPlans.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
                return (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <input
                      className="input w-28 flex-1"
                      value={p.name}
                      onChange={(e) => setPlan('name', e.target.value)}
                      placeholder="6 Months"
                    />
                    <label className="flex items-center gap-1 text-xs text-slate-500">
                      <input
                        type="number"
                        min={1}
                        className="input w-20"
                        value={p.days}
                        onChange={(e) => setPlan('days', Number(e.target.value))}
                      />
                      days
                    </label>
                    <label className="flex items-center gap-1 text-xs text-slate-500">
                      ₹
                      <input
                        type="number"
                        min={1}
                        className="input w-24"
                        value={p.price}
                        onChange={(e) => setPlan('price', Number(e.target.value))}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setS({ ...s, premiumPlans: s.premiumPlans.filter((_, j) => j !== i) })}
                      className="rounded-lg px-2 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50"
                    >
                      Remove
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  setS({
                    ...s,
                    premiumPlans: [...(s.premiumPlans || []), { id: `p${Date.now().toString(36)}`, name: '', days: 30, price: 99 }],
                  })
                }
                className="btn-light px-3 py-1.5 text-xs"
              >
                + Add plan
              </button>
            </div>
          </Field>
          <Field label="Benefits" hint="One per line">
            <LinesInput value={s.premiumBenefits || []} onChange={set('premiumBenefits')} rows={3} />
          </Field>
          <Field label="How to buy">
            <textarea className="input" rows={2} value={s.premiumHowTo || ''} onChange={set('premiumHowTo')} />
          </Field>
        </Section>
      </div>

      <div className="mt-4">
        <Section title="Home page tiles" sub="The coloured buttons under the hero. Add, remove, reorder, or change where they go.">
          <datalist id="link-hints">
            {LINK_HINTS.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
          <div className="space-y-2">
            {mods.map((m, i) => {
              const c = COLORS[m.color] || COLORS.blue;
              return (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${c.bg}`}>
                    <Icon name={m.icon} className="h-5 w-5" />
                  </div>
                  <input
                    className="input w-32 flex-1"
                    value={m.label}
                    onChange={(e) => setMod(i, 'label', e.target.value)}
                    placeholder="Label"
                  />
                  <input
                    className="input w-32 flex-1"
                    value={m.sub}
                    onChange={(e) => setMod(i, 'sub', e.target.value)}
                    placeholder="Small text"
                  />
                  <select className="input w-36" value={m.icon} onChange={(e) => setMod(i, 'icon', e.target.value)}>
                    {Object.keys(ICONS).map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                  <select className="input w-28" value={m.color} onChange={(e) => setMod(i, 'color', e.target.value)}>
                    {Object.keys(COLORS).map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                  <input
                    className="input w-40 flex-1"
                    list="link-hints"
                    value={m.link}
                    onChange={(e) => setMod(i, 'link', e.target.value)}
                    placeholder="/tests"
                  />
                  <div className="flex">
                    <button
                      onClick={() => moveMod(i, -1)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                      aria-label="Move up"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => moveMod(i, 1)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setS({ ...s, modules: mods.filter((_, j) => j !== i) })}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                      aria-label="Remove tile"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <button
            onClick={() =>
              setS({
                ...s,
                modules: [...mods, { label: 'Job Alerts', sub: 'Latest Vacancies', icon: 'Briefcase', color: 'amber', link: '/jobs' }],
              })
            }
            className="btn-light px-3 py-1.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> Add tile
          </button>
        </Section>
      </div>

      <div className="mt-4 flex justify-end">
        <button onClick={save} disabled={busy} className="btn-primary">
          <Save className="h-4 w-4" /> {busy ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </>
  );
}
