'use client';

/**
 * فاز ۱۲٫۶۶ بستهٔ ۷ — «یادآوری مانده حساب» در پنل مدیر.
 *
 * ⚠️ مبلغ بدهی و موجودی کیف پول فقط از Backend خوانده می‌شوند و مدیر نمی‌تواند
 *    آن‌ها را دستی وارد یا تغییر دهد. ارسال نیازمند پیش‌نمایش و تأیید صریح است.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/account';
import { useAlert } from '@/components/ui/AlertProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Field';
import { JalaliDate } from '@/components/ui/JalaliDate';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';

interface ReminderCustomer {
  customerId: string;
  displayName: string;
  username: string;
  receivables: number;
  creditBalance: number;
  walletAvailable: number;
  walletReserved: number;
  lastSettlementAt: string | null;
}

interface Preview {
  customer: { id: string; username: string; displayName: string };
  debtAmount: number;
  walletAmount: number;
  message: string;
  link: string;
  quietHours: { quietHoursEnabled: boolean; quietStart: number; quietEnd: number; allowedNow: boolean; tehranHour: number };
  dedupe: { blocked: boolean; windowHours: number; lastReminder: { id: string; createdAt: string; status: string; debtAmount: number } | null };
}

interface ReminderHistoryRow {
  id: string;
  customerName: string;
  actorUsername: string | null;
  debtAmount: number;
  walletAmount: number;
  channel: string;
  status: string;
  error: string | null;
  createdAt: string;
  providerMessageId: string | null;
}

const STATUS_LABEL: Record<string, string> = {
  sent: 'ارسال شده',
  queued: 'در صف تلگرام',
  failed: 'ناموفق',
  in_app_only: 'فقط درون‌برنامه‌ای',
};

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (status === 'sent') return 'success';
  if (status === 'queued') return 'warning';
  if (status === 'failed') return 'danger';
  if (status === 'in_app_only') return 'info';
  return 'neutral';
}

export function AdminBalanceRemindersPanel() {
  const { authedRequest } = useAuth();
  const { showToast } = useAlert();
  const [customers, setCustomers] = useState<ReminderCustomer[]>([]);
  const [policy, setPolicy] = useState<{ quietHoursEnabled: boolean; quietStart: number; quietEnd: number; allowedNow: boolean } | null>(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [channel, setChannel] = useState<'inapp' | 'telegram'>('inapp');
  const [history, setHistory] = useState<ReminderHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [policyDraft, setPolicyDraft] = useState({ enabled: true, start: '9', end: '21' });

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await authedRequest<{
        customers: ReminderCustomer[];
        quietHours: { quietHoursEnabled: boolean; quietStart: number; quietEnd: number; allowedNow: boolean };
      }>('/admin/balance-reminders/customers');
      setCustomers(data.customers ?? []);
      setPolicy(data.quietHours ?? null);
      if (data.quietHours) {
        setPolicyDraft({
          enabled: data.quietHours.quietHoursEnabled,
          start: String(data.quietHours.quietStart),
          end: String(data.quietHours.quietEnd),
        });
      }
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'دریافت فهرست مشتریان انجام نشد');
    } finally {
      setLoading(false);
    }
  }, [authedRequest]);

  const loadHistory = useCallback(async (customerId: string) => {
    try {
      const data = await authedRequest<{ reminders: ReminderHistoryRow[] }>(
        `/admin/balance-reminders/history?customerId=${encodeURIComponent(customerId)}`,
      );
      setHistory(data.reminders ?? []);
    } catch {
      setHistory([]);
    }
  }, [authedRequest]);

  const loadPreview = useCallback(async (customerId: string) => {
    if (!customerId) {
      setPreview(null);
      return;
    }
    try {
      const data = await authedRequest<Preview>(
        `/admin/balance-reminders/${encodeURIComponent(customerId)}/preview`,
      );
      setPreview(data);
      setError(null);
    } catch (caught) {
      setPreview(null);
      setError(caught instanceof Error ? caught.message : 'دریافت پیش‌نمایش انجام نشد');
    }
  }, [authedRequest]);

  useEffect(() => { void loadCustomers(); }, [loadCustomers]);

  useEffect(() => {
    if (!selectedId) {
      setPreview(null);
      setHistory([]);
      return;
    }
    void loadPreview(selectedId);
    void loadHistory(selectedId);
  }, [selectedId, loadPreview, loadHistory]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return customers;
    return customers.filter((row) =>
      row.displayName.toLowerCase().includes(needle)
      || row.username.toLowerCase().includes(needle));
  }, [customers, search]);

  async function savePolicy() {
    setBusy(true);
    try {
      const result = await authedRequest<{ policy: { quietHoursEnabled: boolean; quietStart: number; quietEnd: number } }>(
        '/admin/notification-policy',
        {
          method: 'PATCH',
          body: {
            quietHoursEnabled: true,
            quietStart: Number(policyDraft.start),
            quietEnd: Number(policyDraft.end),
          },
        },
      );
      setPolicy({ ...result.policy, allowedNow: policy?.allowedNow ?? true });
      showToast({ type: 'success', title: 'سیاست ساعت ارسال ذخیره شد' });
      await loadCustomers();
    } catch (caught) {
      showToast({
        type: 'error', title: 'ذخیره سیاست انجام نشد',
        message: caught instanceof Error ? caught.message : 'خطای شبکه',
      });
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!preview) return;
    if (!preview.quietHours.allowedNow) {
      setError('خارج از بازهٔ مجاز ارسال است؛ در ساعت‌های مجاز دوباره تلاش کنید.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await authedRequest<{ status: string; paymentReference?: string }>(
        `/admin/balance-reminders/${encodeURIComponent(preview.customer.id)}/send`,
        {
          method: 'POST',
          body: {
            channel,
            confirm: true,
            clientNonce: `rem-${crypto.randomUUID().replace(/-/g, '')}`,
          },
        },
      );
      showToast({
        type: 'success',
        title: 'یادآوری ثبت شد',
        message: `وضعیت: ${STATUS_LABEL[result.status] ?? result.status}`,
      });
      await loadPreview(preview.customer.id);
      await loadHistory(preview.customer.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'ارسال یادآوری انجام نشد');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="prj-stack">
      {error ? <div className="prj-alert" role="alert">{error}</div> : null}

      <Card>
        <CardHeader title="سیاست ساعت ارسال یادآوری" />
        <CardBody>
          <p className="prj-note">
            بازهٔ مجاز ارسال ۰۹:۰۰ تا ۲۱:۰۰ به وقت تهران است و خارج از آن ارسال ممنوع است.
            مدیر فقط می‌تواند بازه را داخل این محدوده محدود کند؛ خاموش کردن آن مجاز نیست.
            اعلان‌های ضروری عملیاتی و امنیتی از این محدودیت مستثنا هستند.
          </p>
          <div className="fin-form">
            <label htmlFor="nh-start">ساعت شروع بازهٔ مجاز (به وقت تهران)</label>
            <Input
              id="nh-start" type="number" min={9} max={21} value={policyDraft.start}
              onChange={(event) => setPolicyDraft((prev) => ({ ...prev, start: event.target.value }))}
            />
            <label htmlFor="nh-end">ساعت پایان بازهٔ مجاز (به وقت تهران)</label>
            <Input
              id="nh-end" type="number" min={9} max={21} value={policyDraft.end}
              onChange={(event) => setPolicyDraft((prev) => ({ ...prev, end: event.target.value }))}
            />
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void savePolicy()}>
              ذخیره سیاست
            </Button>
          </div>
          {policy ? (
            <p className="prj-note">
              وضعیت فعلی: {policy.allowedNow ? 'درون بازهٔ مجاز' : 'خارج از بازهٔ مجاز'}
            </p>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="انتخاب مشتری اعتباری" />
        <CardBody>
          {loading ? <Skeleton height={120} /> : (
            <>
              <div className="adm-form-inline">
                <Input
                  aria-label="جستجوی مشتری"
                  placeholder="جستجو بر اساس نام یا نام کاربری"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              {visible.length === 0 ? (
                <EmptyState title="مشتری اعتباری یافت نشد" />
              ) : (
                <div className="prj-table-wrap">
                  <table className="prj-table">
                    <thead>
                      <tr>
                        <th scope="col">مشتری</th>
                        <th scope="col">مانده بدهی</th>
                        <th scope="col">موجودی کیف پول</th>
                        <th scope="col">آخرین تسویه</th>
                        <th scope="col">انتخاب</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((row) => (
                        <tr key={row.customerId}>
                          <td>
                            <strong>{row.displayName}</strong>
                            <div className="prj-muted">@{row.username}</div>
                          </td>
                          <td><Money value={row.receivables} /></td>
                          <td><Money value={row.walletAvailable} /></td>
                          <td>{row.lastSettlementAt ? <JalaliDate value={row.lastSettlementAt} variant="date" /> : '—'}</td>
                          <td>
                            <Button
                              size="sm"
                              variant={selectedId === row.customerId ? 'primary' : 'outline'}
                              onClick={() => setSelectedId(row.customerId)}
                            >
                              {selectedId === row.customerId ? 'انتخاب‌شده' : 'انتخاب'}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </CardBody>
      </Card>

      {preview ? (
        <Card>
          <CardHeader title={`پیش‌نمایش یادآوری برای ${preview.customer.displayName}`} />
          <CardBody>
            <div className="fin-stats">
              <div><span>مانده بدهی (محاسبهٔ سرور)</span><strong><Money value={preview.debtAmount} /></strong></div>
              <div><span>موجودی کیف پول (محاسبهٔ سرور)</span><strong><Money value={preview.walletAmount} /></strong></div>
              <div>
                <span>وضعیت ارسال تکراری</span>
                <strong>{preview.dedupe.blocked ? 'مسدود (۲۴ ساعت)' : 'مجاز'}</strong>
              </div>
              <div>
                <span>بازهٔ ارسال</span>
                <strong>{preview.quietHours.allowedNow ? 'مجاز' : 'خارج از بازه'}</strong>
              </div>
            </div>
            <p className="prj-note">متن پیام (مبالغ از دفتر حساب سرور و واحد نمایش مدیر):</p>
            <blockquote className="prj-note">{preview.message}</blockquote>
            <p className="prj-note">لینک صفحهٔ تسویه: <code>{preview.link}</code></p>

            <div className="fin-form">
              <label htmlFor="rem-channel">کانال مجاز</label>
              <Select
                id="rem-channel"
                value={channel}
                onChange={(event) => setChannel(event.target.value === 'telegram' ? 'telegram' : 'inapp')}
              >
                <option value="inapp">اعلان درون‌برنامه‌ای (پایه)</option>
                <option value="telegram">اعلان درون‌برنامه‌ای + Telegram</option>
              </Select>
              <Button
                size="sm" variant="primary" disabled={busy || preview.dedupe.blocked || !preview.quietHours.allowedNow}
                onClick={() => void send()}
              >
                تأیید و ارسال یادآوری
              </Button>
            </div>
            {preview.dedupe.blocked ? (
              <p className="prj-note" role="status">
                پیام یکسان در ۲۴ ساعت گذشته ارسال شده است؛ در صورت تغییر مالی بدهی، پیام جدید مجاز می‌شود.
              </p>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      {selectedId ? (
        <Card>
          <CardHeader title="سابقهٔ یادآوری‌های این مشتری" />
          <CardBody>
            {history.length === 0 ? <EmptyState title="یادآوری‌ای ثبت نشده است" /> : (
              <div className="prj-table-wrap">
                <table className="prj-table">
                  <thead>
                    <tr>
                      <th scope="col">زمان</th>
                      <th scope="col">کانال</th>
                      <th scope="col">بدهی محاسبه‌شده</th>
                      <th scope="col">کیف پول</th>
                      <th scope="col">وضعیت</th>
                      <th scope="col">مدیر</th>
                      <th scope="col">خطا / شناسه پیام</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((row) => (
                      <tr key={row.id}>
                        <td><JalaliDate value={row.createdAt} variant="date" /></td>
                        <td>{row.channel === 'telegram' ? 'Telegram + درون‌برنامه' : 'درون‌برنامه‌ای'}</td>
                        <td><Money value={row.debtAmount} /></td>
                        <td><Money value={row.walletAmount} /></td>
                        <td><Badge tone={statusTone(row.status)}>{STATUS_LABEL[row.status] ?? row.status}</Badge></td>
                        <td>{row.actorUsername ? `@${row.actorUsername}` : '—'}</td>
                        <td>
                          {row.error ? <span className="prj-muted">{row.error}</span> : null}
                          {row.providerMessageId ? <span className="prj-muted"> {row.providerMessageId}</span> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
