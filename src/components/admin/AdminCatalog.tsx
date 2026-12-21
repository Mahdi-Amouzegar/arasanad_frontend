'use client';

/**
 * فاز ۱۲ — ویرایش درجای کاتالوگ توسط مدیر:
 *   - نرخ‌نامه (P12-03)
 *   - استانداردهای ظاهری با پیش‌نمایش زنده و klon (P12-04)
 *   - نمونه‌کارها با آپلود سهمرحله‌ای و انتشار (P12-05)
 *
 * ⚠️ دکمه‌های ویرایش فقط زمانی رندر می‌شوند که نقش کاربر «admin» باشد؛
 *    اعمال real authority البته در بکند با `requireAdmin` است.
 */

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '@/lib/account';
import { useAlert } from '@/components/ui/AlertProvider';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Input, Select } from '@/components/ui/Field';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  createAdminApi,
  type DesignPreset,
  type PortfolioItem,
  type ServiceType,
} from '@/lib/admin/api';
import { API_BASE } from '@/lib/api';

function useAdminApi() {
  const { authedRequest } = useAuth();
  return useMemo(() => createAdminApi(authedRequest), [authedRequest]);
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'عملیات انجام نشد';
}

function ErrorBar({ message }: { message: string }) {
  return (
    <div className="prj-alert" role="alert">
      <Icon name="alert" size={18} />
      <span>{message}</span>
    </div>
  );
}

/* ═══════════════════════ نرخ‌نامه (۱۲-ت) ═══════════════════════ */

export function AdminPricingEditor() {
  const api = useAdminApi();
  const { showToast, showAlert } = useAlert();
  const [services, setServices] = useState<ServiceType[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const reload = useCallback(() => {
    let alive = true;
    setLoading(true);
    void api.serviceTypes()
      .then((data) => {
        if (!alive) return;
        setServices(data.services);
        setDrafts(Object.fromEntries(data.services.map((s) => [s.id, String(s.pricePerPage)])));
        setError(null);
      })
      .catch((caught) => { if (alive) setError(errorText(caught)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [api]);

  useEffect(() => reload(), [reload]);

  async function save(service: ServiceType) {
    const value = Number(drafts[service.id]);
    if (!Number.isInteger(value) || value < 0) { setError('نرخ باید عدد صحیح باشد'); return; }
    if (value === service.pricePerPage) return;
    const agreed = await showAlert({
      type: 'confirm',
      title: 'تغییر نرخ خدمت',
      message: `نرخ «${service.name}» از ${service.pricePerPage.toLocaleString('fa-IR')} به ${value.toLocaleString('fa-IR')} تومان تغییر می‌کند. سفارش‌های قبلی تحت تأثیر قرار نمی‌گیرند.`,
      confirmText: 'ذخیره نرخ',
      cancelText: 'انصراف',
    });
    if (!agreed) return;
    setBusy(service.id);
    try {
      await api.saveServiceType(service.id, { pricePerPage: value });
      showToast({ type: 'success', title: 'نرخ به‌روز شد' });
      void reload();
    } catch (caught) { setError(errorText(caught)); }
    finally { setBusy(null); }
  }

  async function toggle(service: ServiceType) {
    setBusy(service.id);
    try {
      await api.saveServiceType(service.id, { isActive: !service.isActive });
      void reload();
    } catch (caught) { setError(errorText(caught)); }
    finally { setBusy(null); }
  }

  if (loading) return <Skeleton height={160} />;
  if (error) return <ErrorBar message={error} />;

  return (
    <Card>
      <CardHeader title="ویرایش نرخ‌نامه (فقط مدیر)" />
      <CardBody>
        <div className="prj-table-wrap">
          <table className="prj-table">
            <thead><tr><th scope="col">خدمت</th><th scope="col">نرخ فعلی</th><th scope="col">نرخ جدید</th><th scope="col">وضعیت</th><th scope="col">اقدام</th></tr></thead>
            <tbody>
              {services.map((service) => (
                <tr key={service.id}>
                  <td>{service.name}</td>
                  <td><Money value={service.pricePerPage} /></td>
                  <td>
                    <Input
                      type="number" min={0} step={1000} inputMode="numeric"
                      aria-label={`نرخ ${service.name}`}
                      value={drafts[service.id] ?? ''}
                      onChange={(event) => setDrafts((prev) => ({ ...prev, [service.id]: event.target.value }))}
                    />
                  </td>
                  <td>{service.isActive ? 'فعال' : 'غیرفعال'}</td>
                  <td>
                    <div className="prj-action-cell">
                      <Button size="sm" variant="primary" disabled={busy === service.id} onClick={() => void save(service)}>ذخیره</Button>
                      <Button size="sm" variant="outline" disabled={busy === service.id} onClick={() => void toggle(service)}>
                        {service.isActive ? 'غیرفعال' : 'فعال'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="prj-note">هر تغییر در سوابق حسابرسی ثبت می‌شود و نرخ سفارش‌های ثبت‌شده تغییر نمی‌کند.</p>
      </CardBody>
    </Card>
  );
}

/* ═══════════════════ استانداردهای ظاهری (۱۲-ث) ═══════════════════ */

function presetPreview(spec: Record<string, unknown>): React.ReactNode {
  const fontFa = String(spec.fontFa ?? 'B Nazanin');
  const fontEn = String(spec.fontEn ?? 'Times New Roman');
  const bodySize = Number(spec.bodySize ?? 16);
  const headingSize = Number(spec.heading1Size ?? 18);
  const lineSpacing = Number(spec.lineSpacing ?? 1.5);
  return (
    <div className="adm-preset-preview" style={{ fontFamily: fontFa, lineHeight: lineSpacing }}>
      <strong style={{ fontSize: headingSize }}>عنوان سند</strong>
      <p style={{ fontSize: bodySize }}>متن فارسی نمونه —متن انگلیسی: <span style={{ fontFamily: fontEn }}>Sample text 123</span></p>
    </div>
  );
}

export function AdminDesignPresets() {
  const api = useAdminApi();
  const { showToast, showAlert } = useAlert();
  const [presets, setPresets] = useState<DesignPreset[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    let alive = true;
    setLoading(true);
    void api.designPresets()
      .then((data) => { if (alive) { setPresets(data.presets); setError(null); } })
      .catch((caught) => { if (alive) setError(errorText(caught)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [api]);

  useEffect(() => reload(), [reload]);

  const selected = presets.find((preset) => preset.id === selectedId) ?? null;

  useEffect(() => {
    if (!selected) { setDraft({}); return; }
    const spec = selected.spec;
    setDraft({
      name: selected.name,
      description: selected.description ?? '',
      fontFa: String(spec.fontFa ?? ''),
      fontEn: String(spec.fontEn ?? ''),
      bodySize: String(spec.bodySize ?? ''),
      heading1Size: String(spec.heading1Size ?? ''),
      lineSpacing: String(spec.lineSpacing ?? ''),
      paperSize: String(spec.paperSize ?? ''),
      marginsTop: String((spec.margins as Record<string, unknown> | undefined)?.top ?? ''),
      marginsBottom: String((spec.margins as Record<string, unknown> | undefined)?.bottom ?? ''),
      marginsLeft: String((spec.margins as Record<string, unknown> | undefined)?.left ?? ''),
      marginsRight: String((spec.margins as Record<string, unknown> | undefined)?.right ?? ''),
      paragraphIndent: String(spec.paragraphIndent ?? ''),
      reason: '',
    });
  }, [selected]);

  async function save() {
    if (!selected || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.saveDesignPreset(selected.id, {
        name: draft.name,
        description: draft.description,
        reason: draft.reason?.trim() || undefined,
        spec: {
          fontFa: draft.fontFa,
          fontEn: draft.fontEn,
          bodySize: Number(draft.bodySize),
          heading1Size: Number(draft.heading1Size),
          lineSpacing: Number(draft.lineSpacing),
          paperSize: draft.paperSize,
          margins: {
            top: Number(draft.marginsTop), bottom: Number(draft.marginsBottom),
            left: Number(draft.marginsLeft), right: Number(draft.marginsRight),
          },
          paragraphIndent: Number(draft.paragraphIndent),
        },
      });
      showToast({ type: 'success', title: 'استاندارد ذخیره شد' });
      void reload();
    } catch (caught) { setError(errorText(caught)); }
    finally { setBusy(false); }
  }

  async function reset() {
    if (!selected || busy) return;
    const agreed = await showAlert({
      type: 'confirm', title: 'بازگردانی الگوی طراحی',
      message: `مقادیر «${selected.displayName ?? selected.name}» به مقادیر پایه برگردانده می‌شود. سفارش‌های قبلی تغییر نمی‌کنند.`,
      confirmText: 'بازگردانی', cancelText: 'انصراف',
    });
    if (!agreed) return;
    setBusy(true);
    setError(null);
    try {
      await api.saveDesignPreset(selected.id, { reset: true, reason: draft.reason?.trim() || 'بازگردانی به مقادیر پایه' });
      showToast({ type: 'success', title: 'الگو به حالت پیش‌فرض بازگردانده شد' });
      void reload();
    } catch (caught) { setError(errorText(caught)); }
    finally { setBusy(false); }
  }

  async function toggle(preset: DesignPreset) {
    setBusy(true);
    try {
      await api.saveDesignPreset(preset.id, { isActive: !preset.isActive });
      void reload();
    } catch (caught) { setError(errorText(caught)); }
    finally { setBusy(false); }
  }

  async function clone(preset: DesignPreset) {
    setBusy(true);
    try {
      const result = await api.createDesignPreset({ name: `${preset.name} (کپی)`, cloneFrom: preset.id });
      setSelectedId(result.preset.id);
      showToast({ type: 'success', title: 'استاندارد کلون شد' });
      void reload();
    } catch (caught) { setError(errorText(caught)); }
    finally { setBusy(false); }
  }

  return (
    <div className="prj-stack">
      {error ? <ErrorBar message={error} /> : null}
      <Card>
        <CardHeader title="استانداردهای ظاهری" />
        <CardBody>
          {loading ? <Skeleton height={120} /> : presets.length === 0 ? (
            <EmptyState icon={<Icon name="settings" size={26} />} title="استانداردی تعریف نشده است" />
          ) : (
            <div className="adm-preset-list">
              {presets.map((preset) => (
                <div className="adm-preset-item" key={preset.id}>
                  <div><strong>{preset.displayName ?? preset.name}</strong> {preset.isActive ? null : <span className="prj-muted">(غیرفعال)</span>}</div>
                  <div className="prj-action-cell">
                    <Button size="sm" variant="outline" onClick={() => setSelectedId(preset.id)}>ویرایش</Button>
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => void clone(preset)}>کلون</Button>
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => void toggle(preset)}>{preset.isActive ? 'غیرفعال' : 'فعال'}</Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {selected ? (
        <Card>
          <CardHeader title={`ویرایش: ${selected.displayName ?? selected.name}`} />
          <CardBody>
            <div className="adm-form-grid">
              <label className="adm-field"><span>نام استاندارد</span><Input value={draft.name ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))} /></label>
              <label className="adm-field"><span>توضیح</span><Input value={draft.description ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, description: event.target.value }))} /></label>
              <label className="adm-field"><span>فونت فارسی</span><Input value={draft.fontFa ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, fontFa: event.target.value }))} /></label>
              <label className="adm-field"><span>فونت لاتین</span><Input value={draft.fontEn ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, fontEn: event.target.value }))} /></label>
              <label className="adm-field"><span>اندازه متن</span><Input type="number" min={6} max={72} value={draft.bodySize ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, bodySize: event.target.value }))} /></label>
              <label className="adm-field"><span>اندازه تیتر ۱</span><Input type="number" min={8} max={96} value={draft.heading1Size ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, heading1Size: event.target.value }))} /></label>
              <label className="adm-field"><span>فاصله خطوط</span><Input type="number" min={1} max={3} step={0.1} value={draft.lineSpacing ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, lineSpacing: event.target.value }))} /></label>
              <label className="adm-field"><span>اندازه کاغذ</span><Input value={draft.paperSize ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, paperSize: event.target.value }))} /></label>
              <label className="adm-field"><span>حاشیه بالا (cm)</span><Input type="number" min={0} max={10} step={0.1} value={draft.marginsTop ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, marginsTop: event.target.value }))} /></label>
              <label className="adm-field"><span>حاشیه پایین (cm)</span><Input type="number" min={0} max={10} step={0.1} value={draft.marginsBottom ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, marginsBottom: event.target.value }))} /></label>
              <label className="adm-field"><span>حاشیه چپ (cm)</span><Input type="number" min={0} max={10} step={0.1} value={draft.marginsLeft ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, marginsLeft: event.target.value }))} /></label>
              <label className="adm-field"><span>حاشیه راست (cm)</span><Input type="number" min={0} max={10} step={0.1} value={draft.marginsRight ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, marginsRight: event.target.value }))} /></label>
              <label className="adm-field"><span>تورفتگی (cm)</span><Input type="number" min={0} max={10} step={0.1} value={draft.paragraphIndent ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, paragraphIndent: event.target.value }))} /></label>
              <label className="adm-field"><span>علت تغییر (اختیاری)</span><Input value={draft.reason ?? ''} onChange={(event) => setDraft((prev) => ({ ...prev, reason: event.target.value }))} /></label>
            </div>
            <p className="prj-note">پیش‌نمایش زنده — فارسی و لاتین در کنار هم:</p>
            {presetPreview({
              fontFa: draft.fontFa, fontEn: draft.fontEn, bodySize: Number(draft.bodySize),
              heading1Size: Number(draft.heading1Size), lineSpacing: Number(draft.lineSpacing),
            })}
            <div className="prj-action-cell">
              <Button variant="primary" disabled={busy} onClick={() => void save()}>ذخیره استاندارد</Button>
              <Button variant="outline" disabled={busy} onClick={() => void reset()}>بازگردانی به پیش‌فرض</Button>
              <Button variant="ghost" onClick={() => setSelectedId(null)}>بستن</Button>
            </div>
            <p className="prj-note">تغییر استاندارد فقط بر سفارش‌های تازه اثر می‌گذارد؛ سفارش‌های قبلی Snapshot خود را حفظ می‌کنند.</p>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

export function DesignDefaultsCard() {
  const api = useAdminApi();
  const { showToast } = useAlert();
  const [presets, setPresets] = useState<DesignPreset[]>([]);
  const [mode, setMode] = useState('standard');
  const [presetId, setPresetId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all([api.designPresets(), api.settings()])
      .then(([presetData, settingData]) => {
        if (!alive) return;
        setPresets(presetData.presets);
        setMode(settingData.settings['order.defaultDesignMode'] || 'standard');
        setPresetId(settingData.settings['order.defaultDesignPresetId'] || '');
        setError(null);
      })
      .catch((caught) => { if (alive) setError(errorText(caught)); });
    return () => { alive = false; };
  }, [api]);

  async function save() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.saveSettings({
        'order.defaultDesignMode': mode,
        'order.defaultDesignPresetId': presetId,
      }, reason.trim() || undefined);
      setReason('');
      showToast({ type: 'success', title: 'پیش‌فرض طراحی ذخیره شد' });
    } catch (caught) { setError(errorText(caught)); }
    finally { setBusy(false); }
  }

  const selected = presets.find((item) => item.id === presetId);
  return (
    <Card>
      <CardHeader title="پیش‌فرض طراحی سفارش" />
      <CardBody>
        <p className="prj-note">این مقدار در سفارش ساده، تیزپا و تلگرام یکسان اعمال می‌شود.</p>
        {error ? <ErrorBar message={error} /> : null}
        <div className="adm-form-grid">
          <label className="adm-field"><span>حالت طراحی</span>
            <Select value={mode} onChange={(event) => setMode(event.target.value)}>
              <option value="standard">استاندارد</option>
              <option value="custom">سفارشی</option>
            </Select>
          </label>
          <label className="adm-field"><span>الگوی پیش‌فرض سامانه</span>
            <Select value={presetId} onChange={(event) => setPresetId(event.target.value)}>
              <option value="">نخستین الگوی فعال</option>
              {presets.filter((item) => item.isActive).map((item) => (
                <option key={item.id} value={item.id}>{item.displayName ?? item.name}</option>
              ))}
            </Select>
          </label>
          <label className="adm-field"><span>علت تغییر (اختیاری)</span>
            <Input value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
        </div>
        {selected ? (
          <div className="adm-preset-preview" dir="rtl">
            <strong>{selected.displayName ?? selected.name}</strong>
            <p>قلم فارسی: {String(selected.spec.fontFa ?? '—')} — قلم لاتین: {String(selected.spec.fontEn ?? '—')}</p>
            <p>اندازه متن: {String(selected.spec.bodySize ?? '—')} — فاصله خطوط: {String(selected.spec.lineSpacing ?? '—')} — کاغذ: {String(selected.spec.paperSize ?? '—')}</p>
          </div>
        ) : null}
        <div className="prj-action-cell">
          <Button variant="primary" disabled={busy} onClick={() => void save()}>ذخیره پیش‌فرض طراحی</Button>
        </div>
      </CardBody>
    </Card>
  );
}

/* ═════════════════════════ نمونه‌کارها (۱۲-ج) ═════════════════════════ */

function imageSrc(item: PortfolioItem): string | null {
  if (!item.imageSrc) return null;
  if (item.imageKind === 'static') return item.imageSrc;
  if (item.imageKind === 'parspack') return `${API_BASE}${item.imageSrc}`;
  return null;
}

export function AdminPortfolio() {
  const api = useAdminApi();
  const { showToast, showAlert } = useAlert();
  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [newItem, setNewItem] = useState({ title: '', category: '', description: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reload = useCallback(() => {
    let alive = true;
    setLoading(true);
    void api.portfolio()
      .then((data) => { if (alive) { setItems(data.items); setError(null); } })
      .catch((caught) => { if (alive) setError(errorText(caught)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [api]);

  useEffect(() => reload(), [reload]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newItem.title.trim() || !newItem.category.trim()) { setError('عنوان و دسته الزامیاند'); return; }
    setBusyId('new');
    try {
      await api.createPortfolioItem(newItem);
      setNewItem({ title: '', category: '', description: '' });
      showToast({ type: 'success', title: 'نمونه‌کار اضافه شد' });
      void reload();
    } catch (caught) { setError(errorText(caught)); }
    finally { setBusyId(null); }
  }

  async function toggle(item: PortfolioItem) {
    setBusyId(item.id);
    try {
      await api.savePortfolioItem(item.id, { isPublished: !item.isPublished });
      showToast({ type: 'success', title: item.isPublished ? 'انتشار لغو شد' : 'نمونه‌کار منتشر شد' });
      void reload();
    } catch (caught) { setError(errorText(caught)); }
    finally { setBusyId(null); }
  }

  async function move(item: PortfolioItem, direction: -1 | 1) {
    const index = items.findIndex((candidate) => candidate.id === item.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target]!, next[index]!];
    setItems(next);
    try {
      await api.reorderPortfolio(next.map((candidate) => candidate.id));
    } catch (caught) {
      setError(errorText(caught));
      void reload();
    }
  }

  async function remove(item: PortfolioItem) {
    // حذف فیزیکی وجود ندارد؛ فقط لغو انتشار.
    const agreed = await showAlert({
      type: 'confirm',
      title: 'لغو انتشار نمونه‌کار',
      message: `«${item.title}» از صفحه عمومی حذف می‌شود ولی رکورد آن باقی می‌ماند.`,
      confirmText: 'لغو انتشار',
      cancelText: 'انصراف',
    });
    if (agreed && item.isPublished) await toggle(item);
  }

  return (
    <div className="prj-stack">
      {error ? <ErrorBar message={error} /> : null}
      <Card>
        <CardHeader title="افزودن نمونه‌کار" />
        <CardBody>
          <form className="adm-form-grid" onSubmit={(event) => void create(event)}>
            <label className="adm-field"><span>عنوان</span><Input value={newItem.title} onChange={(event) => setNewItem((prev) => ({ ...prev, title: event.target.value }))} /></label>
            <label className="adm-field"><span>دسته</span><Input value={newItem.category} onChange={(event) => setNewItem((prev) => ({ ...prev, category: event.target.value }))} /></label>
            <label className="adm-field"><span>توضیح</span><Input value={newItem.description} onChange={(event) => setNewItem((prev) => ({ ...prev, description: event.target.value }))} /></label>
            <div><Button type="submit" variant="primary" disabled={busyId === 'new'}>افزودن</Button></div>
          </form>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="فهرست نمونه‌کارها" />
        <CardBody>
          {loading ? <Skeleton height={120} /> : items.length === 0 ? (
            <EmptyState icon={<Icon name="package" size={26} />} title="نمونهای ثبت نشده است" />
          ) : (
            <div className="adm-portfolio-list">
              {items.map((item) => (
                <div className="adm-portfolio-item" key={item.id}>
                  <div className="adm-portfolio-thumb">
                    {imageSrc(item)
                      ? <img src={imageSrc(item)!} alt={item.title} loading="lazy" />
                      : <Icon name="package" size={28} />}
                  </div>
                  <div className="adm-portfolio-body">
                    <strong>{item.title}</strong>
                    <div className="prj-muted">{item.category} {item.isPublished ? null : '· منتشر نشده'}</div>
                    <div className="prj-action-cell">
                      <Button size="sm" variant="outline" disabled={busyId === item.id} onClick={() => void toggle(item)}>{item.isPublished ? 'لغو انتشار' : 'انتشار'}</Button>
                      <Button size="sm" variant="ghost" onClick={() => void move(item, -1)} aria-label="بالا"><Icon semantic="ui.chevronUp" size={16} /></Button>
                      <Button size="sm" variant="ghost" onClick={() => void move(item, 1)} aria-label="پایین"><Icon semantic="ui.chevronDown" size={16} /></Button>
                      {item.isPublished ? <Button size="sm" variant="ghost" onClick={() => void remove(item)}>حذف از نمایش</Button> : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="prj-note">تصاویر نمونه‌کارها دارایی ثابت سایت‌اند و در مخزن Frontend، مسیر public/images/portfolio/ نگهداری می‌شوند. برای تغییر تصویر، فایل را در همان مخزن اضافه یا جایگزین کنید و مسیری مانند /images/portfolio/sample-1.avif را در رکورد نمونه‌کار ثبت نمایید. آپلود تصویر به ParsPack غیرفعال است.</p>
          <p className="prj-note">حذف فیزیکی وجود ندارد؛ لغو انتشار تنها نمایش عمومی را متوقف می‌کند و رکورد و سوابق باقی می‌مانند.</p>
        </CardBody>
      </Card>
    </div>
  );
}
