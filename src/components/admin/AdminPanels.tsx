'use client';

/**
 * فاز ۱۲ — پنلهای واقعی مدیریت: داشبورد، کاربران، تنظیمات، Audit و پیام‌ها.
 *
 * تمام اعداد و فهرست‌ها از بکند خوانده می‌شوند. هیچ مقدار ساختگی و هیچ دکمه‌ی
 * تغییر مستقیم موجودی کیف پول وجود ندارد (امنیت مالی).
 */

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { formatCountFa } from '@/lib/number-format.mjs';
import Link from 'next/link';
import { useAuth } from '@/lib/account';
import { useSiteConfig } from '@/lib/site-config';
import { useAlert } from '@/components/ui/AlertProvider';
import { Button } from '@/components/ui/Button';
import { ShowMoreButton, useVisibleSlice } from '@/components/ui/ShowMore';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { CurrencySettingsPanel } from './CurrencySettingsPanel';
import { AdminDesignPresets, DesignDefaultsCard } from './AdminCatalog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { Avatar } from '@/components/ui/Avatar';
import { JalaliDate } from '@/components/ui/JalaliDate';
import { Money } from '@/components/ui/Money';
import { Skeleton } from '@/components/ui/Skeleton';
import { SettingsGroup } from '@/components/ui/SettingsSections';
import {
  createAdminApi,
  type AdminApi,
  type AdminUser,
  type AuditEvent,
  type DashboardCard,
  type OperationsKpis,
  type SiteSettings,
} from '@/lib/admin/api';
import { StatCard } from '@/components/ui/StatCard';
import { createFinanceApi, type ReconciliationView } from '@/lib/finance/api';
import { dashboardCardVisual } from '@/lib/dashboard/cards';
import { useDashboardSyncController } from '@/components/system/DashboardSyncController';
import {
  customerAccessLabel,
  securityStatusLabel,
  walletTransactionLabel,
  type CustomerAccessStatus,
} from '@/lib/admin/labels';
import { OpeningBalanceDialog, type OpeningBalancePayload } from '@/components/finance/OpeningBalanceDialog';

function useAdminApi() {
  const { authedRequest } = useAuth();
  return useMemo(() => createAdminApi(authedRequest), [authedRequest]);
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'دریافت اطلاعات انجام نشد';
}

function ErrorBar({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="prj-alert" role="alert">
      <Icon name="alert" size={18} />
      <span>{message}</span>
      <Button variant="ghost" size="sm" onClick={retry}>
        تلاش دوباره
      </Button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

/* ═══════════════════════════ داشبورد (۱۲-ب) ═══════════════════════════ */

export function AdminDashboard() {
  const { authedRequest } = useAuth();
  const api = useAdminApi();
  const financeApi = useMemo(() => createFinanceApi(authedRequest), [authedRequest]);
  const [cards, setCards] = useState<DashboardCard[]>([]);
  const [operations, setOperations] = useState<OperationsKpis | null>(null);
  const [overview, setOverview] = useState<{
    users: number;
    revenue: number;
    escrow: number;
    refunds: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const requestSeqRef = useRef(0);

  const fetchSection = useCallback(
    async (section: string) => {
      if (section !== 'cards') return { data: [], dataVersion: 0 };
      const result = await api.dashboardCards();
      return { data: result.data, dataVersion: result.dataVersion };
    },
    [api],
  );
  const mergeSection = useCallback(
    (_current: DashboardCard[], section: string, data: unknown) =>
      section === 'cards' && Array.isArray(data) ? (data as DashboardCard[]) : _current,
    [],
  );
  const controller = useDashboardSyncController<DashboardCard[]>({
    role: 'admin',
    view: cards,
    setView: setCards,
    fetchSection,
    mergeSection,
  });
  const { versionAtRequest, isStaleResponse } = controller;

  useEffect(() => {
    let alive = true;
    const requestId = ++requestSeqRef.current;
    const versionWhenRequested = versionAtRequest();
    setLoading(true);
    // چهار منبع مستقل موازی: شمارش‌ها، مالی، تعداد کاربران و KPIهای عملیاتی غیرمالی.
    void Promise.all([
      api.dashboard(),
      financeApi.reconciliation().catch(() => null),
      api.users().catch(() => null),
      api.operationsKpis().catch(() => null),
    ])
      .then(([dashboard, reconciliation, users, ops]) => {
        if (!alive || requestId !== requestSeqRef.current) return;
        if (isStaleResponse(versionWhenRequested)) return;
        setCards(dashboard.cards);
        setOperations(ops);
        const totals: ReconciliationView['totals'] | undefined = reconciliation?.totals;
        setOverview({
          users: users?.page?.total ?? 0,
          revenue: Number(totals?.revenueTotal ?? 0),
          escrow: Number(totals?.escrowTotal ?? 0),
          refunds: Number(totals?.refundPaid ?? 0),
        });
        setError(null);
      })
      .catch((caught) => {
        if (alive && requestId === requestSeqRef.current) setError(errorText(caught));
      })
      .finally(() => {
        if (alive && requestId === requestSeqRef.current) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [api, financeApi, isStaleResponse, reloadKey, versionAtRequest]);

  const primary = cards.slice(0, 4);

  return (
    <div className="prj-stack">
      {error ? <ErrorBar message={error} retry={reload} /> : null}
      <Card>
        <CardHeader
          title="نمای کلی سامانه"
          icon={<Icon semantic="navigation.dashboard" size={18} />}
          actions={
            <Button variant="ghost" size="sm" onClick={reload} aria-label="بازخوانی">
              <Icon name="refresh" size={16} />
            </Button>
          }
        />
        <CardBody>
          {loading ? (
            <div className="adm-stats-grid">
              {[0, 1, 2, 3].map((n) => (
                <Skeleton key={n} height={72} />
              ))}
            </div>
          ) : (
            <div className="adm-stats-grid">
              {primary.map((card) => {
                const visual = dashboardCardVisual(card.id);
                return (
                  <Link href={card.href} className="adm-stat-link" key={card.id}>
                    <span className={`stat stat--icon stat--${visual.tone}`}>
                      <span className="stat__icon" aria-hidden="true">
                        <Icon semantic={visual.icon} size={20} filled />
                      </span>
                      <span className="stat__label">{card.label}</span>
                      <span className="stat__value">
                        {card.value === 0 ? '—' : card.value.toLocaleString('fa-IR')}
                      </span>
                      <span className="stat__hint">
                        {card.value === 0 ? 'موردی نیست' : 'مشاهده فهرست'}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="آمار مالی و کاربران"
          icon={<Icon semantic="finance.revenue" size={18} />}
        />
        <CardBody>
          {loading || !overview ? (
            <div className="fin-stats">
              {[0, 1, 2, 3].map((n) => (
                <Skeleton key={n} height={64} />
              ))}
            </div>
          ) : (
            <div className="fin-stats">
              <div>
                <span>کل کاربران</span>
                <strong>{overview.users.toLocaleString('fa-IR')}</strong>
              </div>
              <div>
                <span>وجه تسویه‌شدهٔ امانی</span>
                <strong>
                  <Money value={overview.revenue} />
                </strong>
              </div>
              <div>
                <span>موجودی امانی سفارش‌ها</span>
                <strong>
                  <Money value={overview.escrow} />
                </strong>
              </div>
              <div>
                <span>برگشت وجه پرداخت‌شده</span>
                <strong>
                  <Money value={overview.refunds} />
                </strong>
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="شاخص‌های عملیاتی (غیرمالی)"
          icon={<Icon semantic="reports.analytics" size={18} />}
        />
        <CardBody>
          {loading ? (
            <div className="adm-stats-grid">
              {[0, 1, 2, 3, 4].map((n) => (
                <Skeleton key={n} height={86} />
              ))}
            </div>
          ) : !operations ? (
            <EmptyState
              icon={<Icon semantic="ui.info" size={26} />}
              title="شاخص‌های عملیاتی در دسترس نیست"
              description="اتصال به سرور برقرار نشد؛ با بازخوانی دوباره تلاش کنید."
              action={
                <Button variant="outline" size="sm" onClick={reload}>
                  تلاش دوباره
                </Button>
              }
            />
          ) : (
            <div className="adm-stats-grid">
              <StatCard
                label="مشتریان فعال"
                value={operations.activeCustomers.toLocaleString('fa-IR')}
                hint="دارای سفارش غیرلغوشده"
                icon={<Icon semantic="users.customer" size={20} filled />}
                tone="primary"
              />
              <StatCard
                label="در انتظار بررسی"
                value={operations.awaitingReviewOrders.toLocaleString('fa-IR')}
                hint="سفارش‌های تازه"
                icon={<Icon semantic="status.awaitingReview" size={20} filled />}
                tone="warning"
              />
              <StatCard
                label="اعلان‌های ۳۰ روز اخیر"
                value={operations.notifications30d.toLocaleString('fa-IR')}
                hint="اعلان درون‌سامانه‌ای"
                icon={<Icon semantic="notifications.alert" size={20} filled />}
                tone="info"
              />
              <StatCard
                label="یادآوری‌های ۲۴ ساعت اخیر"
                value={operations.reminders24h.sent.toLocaleString('fa-IR')}
                hint={`ناموفق: ${operations.reminders24h.failed.toLocaleString('fa-IR')} · در صف: ${operations.reminders24h.queued.toLocaleString('fa-IR')}`}
                icon={<Icon semantic="finance.reminder" size={20} filled />}
                tone={operations.reminders24h.failed > 0 ? 'warning' : 'success'}
              />
              <StatCard
                label="فایل‌های ثبت‌شده ۳۰ روز اخیر"
                value={operations.files30d.toLocaleString('fa-IR')}
                hint="فایل بارگذاری‌شده"
                icon={<Icon semantic="files.document" size={20} filled />}
                tone="primary"
              />
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="صف‌های کاری"
          icon={<Icon semantic="navigation.operations" size={18} />}
        />
        <CardBody>
          <div className="adm-stats-grid">
            {cards.slice(4).map((card) => {
              const visual = dashboardCardVisual(card.id);
              return (
                <Link href={card.href} className="adm-stat-link" key={card.id}>
                  <span className={`stat stat--${visual.tone}`}>
                    <span className="stat__icon" aria-hidden="true">
                      <Icon semantic={visual.icon} size={20} filled />
                    </span>
                    <span className="stat__label">{card.label}</span>
                    <span className="stat__value">
                      {card.value === 0 ? '—' : card.value.toLocaleString('fa-IR')}
                    </span>
                    <span className="stat__hint">
                      {card.value === 0 ? 'موردی نیست' : 'مشاهده فهرست'}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="میانبر‌ها" icon={<Icon semantic="ui.sparkles" size={18} />} />
        <CardBody>
          <div className="adm-shortcuts">
            <Link href="/admin/orders/" className="btn btn--secondary btn--sm">
              جدول سفارشات
            </Link>
            <Link href="/admin/projects/" className="btn btn--secondary btn--sm">
              فهرست سفارش‌ها
            </Link>
            <Link href="/admin/payments/" className="btn btn--secondary btn--sm">
              صف پرداخت‌ها
            </Link>
            <Link href="/admin/users/" className="btn btn--secondary btn--sm">
              کاربران
            </Link>
            <Link href="/admin/reconciliation/" className="btn btn--secondary btn--sm">
              گزارش مغایرت
            </Link>
            <Link href="/admin/audit/" className="btn btn--secondary btn--sm">
              سوابق حسابرسی
            </Link>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

/* ═══════════════════════════ کاربران (۱۲-پ) ═══════════════════════════ */

export function AdminUsers() {
  const api = useAdminApi();
  const { authedRequest } = useAuth();
  const { confirmWithReason, showToast } = useAlert();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [pendingCredit, setPendingCredit] = useState<{ user: AdminUser; reason: string } | null>(null);
  const [draft, setDraft] = useState('');
  const [selected, setSelected] = useState<Awaited<
    ReturnType<AdminApi['userDetail']>
  > | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const {
    visible: pagedUsers,
    remaining: moreUsers,
    showMore: showMoreUsers,
  } = useVisibleSlice(users);

  const reload = useCallback(() => {
    let alive = true;
    setLoading(true);
    void api
      .users(draft || undefined)
      .then((data) => {
        if (alive) {
          setUsers(data.users);
          setError(null);
        }
      })
      .catch((caught) => {
        if (alive) setError(errorText(caught));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [api, draft]);

  useEffect(() => reload(), [reload]);

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void reload();
  }

  async function openUser(id: string) {
    setError(null);
    try {
      setSelected(await api.userDetail(id));
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  /** فاز ۱۲٫۳۱ — تنها مسیر تغییر وضعیت از جدول و پروفایل، با تأیید و دلیل. */
  async function changeStatus(user: AdminUser, status: CustomerAccessStatus) {
    if (user.customerAccess === status || busyUser) return;
    const { confirmed, reason } = await confirmWithReason({
      type: status === 'disabled' ? 'danger-confirm' : 'confirm',
      title: 'تغییر وضعیت دسترسی مشتری',
      message:
        status === 'disabled'
          ? 'مشتری فقط سوابق و فایل‌های مجاز قبلی خود را می‌بیند و نمی‌تواند عملیات یا پیام تاز‌های ثبت کند. بدهی‌ها و سفارش‌های قبلی تغییری نمی‌کنند.'
          : status === 'credit'
            ? 'مشتری می‌تواند سفارش نقدی و اعتباری ثبت کند. مجوز اعتبار او فعال می‌شود.'
            : 'مشتری فقط می‌تواند سفارش نقدی ثبت کند؛ مجوز اعتبار او لغو می‌شود و بدهی‌های قبلی دست‌نخورده می‌مانند.',
      confirmText: 'تأیید تغییر وضعیت',
      reason: { label: 'دلیل تغییر وضعیت', defaultValue: 'تغییر وضعیت توسط مدیر', minLength: 5 },
    });
    if (!confirmed || reason.length < 5) return;
    // فاز ۱۲٫۳۳: ورود به حالت اعتباری تنها پس از ثبت/تأیید مانده افتتاحیه.
    if (status === 'credit') {
      setPendingCredit({ user, reason });
      return;
    }
    setBusyUser(user.id);
    try {
      const result = await api.updateUserAccessStatus(user.id, { status, reason });
      const updated = result.user;
      setUsers((list) => list.map((item) => (item.id === updated.id ? updated : item)));
      setSelected((current) => (current && current.user.id === updated.id
        ? { ...current, user: updated }
        : current));
      showToast({ type: 'success', title: 'وضعیت مشتری به‌روز شد' });
    } catch (caught) {
      setError(errorText(caught));
      showToast({ type: 'error', title: 'تغییر وضعیت انجام نشد', message: errorText(caught) });
      void reload();
    } finally {
      setBusyUser(null);
    }
  }

  async function submitCreditActivation(payload: OpeningBalancePayload) {
    if (!pendingCredit || busyUser) return;
    setBusyUser(pendingCredit.user.id);
    try {
      await authedRequest('/admin/credit/activate', {
        method: 'POST',
        body: {
          userId: pendingCredit.user.id,
          status: 'credit',
          reason: pendingCredit.reason,
          idempotencyKey: `credit_${crypto.randomUUID().replace(/-/g, '')}`,
          openingBalance: payload,
        },
      });
      showToast({ type: 'success', title: 'اعتبار و مانده افتتاحیه ثبت شد' });
      setPendingCredit(null);
      await reload();
    } catch (caught) {
      showToast({ type: 'error', title: 'فعال‌سازی اعتبار انجام نشد', message: errorText(caught) });
    } finally {
      setBusyUser(null);
    }
  }

  return (
    <div className="prj-stack">
      {error ? (
        <ErrorBar
          message={error}
          retry={() => {
            void reload();
          }}
        />
      ) : null}
      <Card>
        <CardHeader title="جستجوی کاربران" />
        <CardBody>
          <form className="adm-form-inline" onSubmit={onSearch}>
            <Input
              aria-label="جستجو"
              placeholder="نام کاربری یا نام"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
            <Button type="submit" variant="primary" size="sm">
              <Icon name="search" size={16} /> جستجو
            </Button>
          </form>
          {loading ? (
            <Skeleton height={96} />
          ) : users.length === 0 ? (
            <EmptyState
              icon={<Icon name="user" size={26} />}
              title="کاربری یافت نشد"
              description="جستجو را با نام کاربری دیگری امتحان کنید."
            />
          ) : (
            <div className="prj-table-wrap">
              <table className="prj-table">
                <thead>
                  <tr>
                    <th scope="col">کاربر</th>
                    <th scope="col">نقش</th>
                    <th scope="col">وضعیت</th>
                    <th scope="col">تاریخ عضویت</th>
                    <th scope="col">اقدام</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedUsers.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <strong>@{user.username}</strong>
                        <div className="prj-muted">{user.displayName}</div>
                      </td>
                      <td>{user.role === 'admin' ? 'مدیر' : 'سفارش‌دهنده'}</td>
                      <td>
                        {user.role === 'admin' ? (
                          'فعال'
                        ) : user.status !== 'active' ? (
                          securityStatusLabel(user.status)
                        ) : (
                          <Select
                            aria-label={`وضعیت ${user.username}`}
                            value={user.customerAccess}
                            disabled={busyUser === user.id}
                            onChange={(event) =>
                              void changeStatus(user, event.target.value as CustomerAccessStatus)
                            }
                          >
                            <option value="normal">عادی</option>
                            <option value="credit">اعتباری</option>
                            <option value="disabled">غیرفعال</option>
                          </Select>
                        )}
                      </td>
                      <td>
                        <JalaliDate value={user.createdAt} variant="relative" />
                      </td>
                      <td>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void openUser(user.id)}
                        >
                          مشاهده
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <ShowMoreButton remaining={moreUsers} onClick={showMoreUsers} />
        </CardBody>
      </Card>

      {selected ? (
        <Card>
          <CardHeader
            title={
              <div className="adm-profile-title">
                <Avatar
                  src={selected.user.avatarUrl}
                  name={selected.user.displayName}
                  size="md"
                  fallbackOnError
                />
                <div>
                  <strong>
                    {[selected.user.firstName, selected.user.lastName].filter(Boolean).join(' ')
                      || selected.user.displayName}
                  </strong>
                  <span>@{selected.user.username}</span>
                </div>
              </div>
            }
            actions={
              <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>
                بستن
              </Button>
            }
          />
          <CardBody>
            <div className="adm-profile-status">
              <span>وضعیت دسترسی</span>
              {selected.user.role === 'admin' ? (
                <strong>فعال</strong>
              ) : selected.user.status !== 'active' ? (
                <strong>{securityStatusLabel(selected.user.status)}</strong>
              ) : (
                <Select
                  aria-label="وضعیت دسترسی مشتری"
                  value={selected.user.customerAccess}
                  disabled={busyUser === selected.user.id}
                  onChange={(event) =>
                    void changeStatus(selected.user, event.target.value as CustomerAccessStatus)
                  }
                >
                  <option value="normal">عادی</option>
                  <option value="credit">اعتباری</option>
                  <option value="disabled">غیرفعال</option>
                </Select>
              )}
              <span className="prj-muted">
                {customerAccessLabel(selected.user.customerAccess)}
                {' — '}
                {selected.user.customerAccess === 'disabled'
                  ? 'دسترسی فقط‌خواندنی: مشتری سوابق قبلی خود را می‌بیند، ولی عملیات جدید نمی‌تواند ثبت کند'
                  : selected.user.creditEnabled
                    ? 'مجوز اعتبار: فعال'
                    : 'مجوز اعتبار: غیرفعال'}
              </span>
            </div>
            <div className="fin-stats">
              <div>
                <span>موجودی آزاد</span>
                <strong>
                  <Money value={selected.wallet?.available ?? 0} />
                </strong>
              </div>
              <div>
                <span>رزرو‌شده</span>
                <strong>
                  <Money value={selected.wallet?.reserved ?? 0} />
                </strong>
              </div>
              <div>
                <span>تعداد سفارش‌ها</span>
                <strong>{selected.projects.length.toLocaleString('fa-IR')}</strong>
              </div>
            </div>
            <p className="prj-note">
              موجودی فقط‌خواندنی است؛ تغییر مستقیم موجودی کیف پول ممنوع است و تنها از طریق
              سند مالی مجاز است.
            </p>
            {selected.transactions.length > 0 ? (
              <div className="prj-table-wrap">
                <table className="prj-table">
                  <thead>
                    <tr>
                      <th scope="col">نوع تراکنش</th>
                      <th scope="col">مبلغ</th>
                      <th scope="col">تاریخ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.transactions.slice(0, 20).map((tx) => (
                      <tr key={tx.id}>
                        <td>{walletTransactionLabel(tx.kind)}</td>
                        <td>
                          <Money value={tx.amount} />
                        </td>
                        <td>
                          <JalaliDate value={tx.createdAt} variant="relative" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </CardBody>
        </Card>
      ) : null}
      <OpeningBalanceDialog
        open={pendingCredit !== null}
        customerLabel={pendingCredit ? `@${pendingCredit.user.username}` : ''}
        busy={busyUser !== null}
        onCancel={() => setPendingCredit(null)}
        onSubmit={(payload) => void submitCreditActivation(payload)}
      />
    </div>
  );
}

/* ═══════════════════════════ تنظیمات (۱۲-ح) ═══════════════════════════ */

const SETTING_LABELS: Record<string, string> = {
  'site.title': 'عنوان سایت',
  'site.description': 'توضیح سایت',
  'site.contactEmail': 'ایمیل تماس',
  'site.contactPhone': 'تلفن تماس',
  'site.address': 'نشانی',
  'site.hours': 'ساعات پاسخگویی',
  'site.telegramHandle': 'نام کاربری تلگرام',
  'site.baleHandle': 'نام کاربری بله',
  'site.typeiranLabel': 'عنوان پنل کاربری تایپیران',
  'site.typeiranUrl': 'نشانی پنل کاربری تایپیران',
  'bank.name': 'بانک مقصد',
  'bank.accountHolder': 'نام صاحب حساب',
  'bank.cardNumber': 'شماره کارت',
  'bank.sheba': 'شماره شبا',
  noticeText: 'پیام عمومی',
  'order.defaultOutputFormat': 'فرمت پیش‌فرض خروجی',
  'site.heroMode': 'حالت نمایش سفارش‌ها در صفحهٔ اصلی',
  'site.heroDemoPaused': 'توقف موتور نمایشی صفحهٔ اصلی',
};

/**
 * فاز ۱۲٫۶۵-۲: کلیدهایی که کارت عمومی «اطلاعات سایت» نباید به‌صورت Input خام
 * نشان دهد؛ کنترل اختصاصی و اعتبارسنجی‌شدهٔ آن‌ها پایین‌تر رندر می‌شود.
 */
const DEDICATED_SETTING_KEYS = new Set(['site.heroMode', 'site.heroDemoPaused', 'order.defaultOutputFormat']);

/**
 * فاز ۱۲٫۶۵-۲ — کنترل‌های اختصاصی تنظیمات نمایش.
 *
 * ⚠️ علت وجود این کامپوننت: کارت عمومی «اطلاعات سایت» هر کلید `site.*` را
 *    به‌صورت Input خام رندر می‌کرد، پس `site.heroMode` فقط یک جعبهٔ متنی با
 *    کلید لاتین بود و `order.defaultOutputFormat` (چون با `site.` شروع نمی‌شود)
 *    هیچ‌جا نمایش داده نمی‌شد. هر دو اکنون کنترل معنادار و اعتبارسنجی‌شده دارند.
 */
function DisplaySettings({
  settings,
  loading,
  onChange,
}: {
  settings: SiteSettings;
  loading: boolean;
  onChange: (key: string, value: string) => void;
}) {
  const config = useSiteConfig('');
  const formats = config.order.allowedOutputFormats;
  const currentFormat = settings['order.defaultOutputFormat'] ?? '';
  const mode = settings['site.heroMode'] === 'live' ? 'live' : 'demo';
  const maintenanceOn = settings['site.maintenanceMode'] === '1';
  const paused = settings['site.heroDemoPaused'] === '1';

  /**
   * ⚠️ فاز ۱۲٫۶۵-۲: مقدار نمایش‌داده‌شده در Select اگر در تنظیمات خالی باشد،
   *    «گزینهٔ اول» است؛ ولی state خالی می‌ماند و هنگام ذخیره، رشتهٔ خالی به
   *    سرور می‌رفت و کل ذخیره با ۴۰۰ رد می‌شد. اکنون همان مقدار نمایش‌داده‌شده
   *    در state هم نوشته می‌شود تا آنچه می‌بینید همان باشد که ذخیره می‌شود.
   */
  useEffect(() => {
    if (loading) return;
    if (currentFormat) return;
    const first = formats[0];
    if (first) onChange('order.defaultOutputFormat', first);
  }, [loading, currentFormat, formats, onChange]);

  return (
    <>
      <Card>
        <CardHeader title="فرمت پیش‌فرض خروجی سفارش" />
        <CardBody>
          <p className="prj-note">
            این مقدار فقط روی سفارش‌های تازه اثر دارد و سفارش‌های قبلی را بازنویسی
            نمی‌کند. فهرست گزینه‌ها از مرجع مرکزی بک‌اند خوانده می‌شود و در فرانت
            هاردکد نیست.
          </p>
          {loading ? (
            <Skeleton height={44} />
          ) : formats.length === 0 ? (
            <p className="prj-note">فهرست فرمت‌های مجاز در دسترس نیست؛ بعداً دوباره تلاش کنید.</p>
          ) : (
            <Field label="فرمت پیش‌فرض">
              <Select
                value={currentFormat || formats[0]}
                onChange={(event) => onChange('order.defaultOutputFormat', event.target.value)}
              >
                {formats.map((format) => (
                  <option key={format} value={format}>{format}</option>
                ))}
              </Select>
            </Field>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="وضعیت کلی سایت (حالت نگهداری)" />
        <CardBody>
          <p className="prj-note">
            در حالت نگهداری، تمام درخواست‌های نوشتنی و خواندنی کاربران در
            <strong> Backend </strong>
            متوقف می‌شود (نه فقط دکمه‌ها)؛ ورود و مسیرهای مدیریتی باز می‌مانند تا
            بتوانید وضعیت را بررسی و خاموش کنید.
          </p>
          {loading ? (
            <Skeleton height={44} />
          ) : (
            <>
              <span className="field__label" id="site-mode-label">وضعیت</span>
              <div className="calc-toggle" role="group" aria-labelledby="site-mode-label">
                <button
                  type="button"
                  aria-pressed={!maintenanceOn}
                  onClick={() => onChange('site.maintenanceMode', '0')}
                >
                  فعال
                </button>
                <button
                  type="button"
                  aria-pressed={maintenanceOn}
                  onClick={() => onChange('site.maintenanceMode', '1')}
                >
                  نگهداری
                </button>
              </div>
              <Field label="پیام صفحهٔ نگهداری (اختیاری)">
                <Input
                  value={settings['site.maintenanceMessage'] ?? ''}
                  onChange={(event) => onChange('site.maintenanceMessage', event.target.value)}
                  maxLength={300}
                  placeholder="مثلاً: به‌روزرسانی تا ساعت ۱۴ — لطفاً بعداً مراجعه کنید"
                />
              </Field>
              <p className="prj-note">
                وضعیت فعلی: <strong>{maintenanceOn ? 'نگهداری' : 'فعال'}</strong>
                {' · '}
                <Link href="/" target="_blank" rel="noreferrer">مشاهدهٔ سایت</Link>
              </p>
            </>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="دسترسی به بخش‌های دیگر تنظیمات" />
        <CardBody>
          <p className="prj-note">
            این دو بخش صفحهٔ مستقل دارند و از همین‌جا در دسترس‌اند. عملیات خطرناک
            فقط وقتی فعال است که پرچم <code>DANGER_ZONE_ENABLED</code> در Worker
            روشن باشد و در همان حالت هم تأیید چندمرحله‌ای دارد.
          </p>
          <div className="row">
            <Link href="/admin/storage/" className="btn btn--outline btn--sm">
              تنظیمات ذخیره‌سازی و انتقال فایل
            </Link>
            <Link href="/admin/danger/" className="btn btn--outline btn--sm">
              منطقه پرخطر (Danger Zone)
            </Link>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="نمایش سفارش‌ها در صفحهٔ اصلی" />
        <CardBody>
          <p className="prj-note">
            بخش هیروی صفحهٔ اصلی می‌تواند سفارش‌های نمایشی یا حداکثر پنج سفارش واقعی
            اخیر را نشان دهد. پیش‌فرض «نمایشی» است تا هیچ دادهٔ واقعی بدون فعال‌سازی
            صریح شما در صفحهٔ عمومی دیده نشود.
          </p>
          {loading ? (
            <Skeleton height={44} />
          ) : (
            <>
              <span className="field__label" id="hero-mode-label">حالت نمایش</span>
              <div className="calc-toggle" role="group" aria-labelledby="hero-mode-label">
                <button
                  type="button"
                  aria-pressed={mode === 'demo'}
                  onClick={() => onChange('site.heroMode', 'demo')}
                >
                  نمایشی (Demo)
                </button>
                <button
                  type="button"
                  aria-pressed={mode === 'live'}
                  onClick={() => onChange('site.heroMode', 'live')}
                >
                  واقعی (Live)
                </button>
              </div>
              <p className="prj-note">
                در حالت واقعی فقط نوع خدمت، تعداد صفحه، تاریخ تحویل و وضعیت نمایش داده
                می‌شود؛ نام مشتری، شناسه، کد سفارش، توضیحات و فایل‌ها هرگز منتشر نمی‌شوند.
              </p>

              <label className="adm-check">
                <input
                  type="checkbox"
                  checked={paused}
                  onChange={(event) => onChange('site.heroDemoPaused', event.target.checked ? '1' : '0')}
                />
                <span>توقف موتور نمایشی (وقتی حالت «نمایشی» فعال است)</span>
              </label>
              <p className="prj-note">
                حالت فعلی: <strong>{mode === 'live' ? 'واقعی' : 'نمایشی'}</strong>
                {mode === 'demo' ? (paused ? ' — متوقف' : ' — در حال اجرا') : ' — موتور نمایشی خاموش است'}
                {' · '}
                <Link href="/" target="_blank" rel="noreferrer">مشاهدهٔ صفحهٔ اصلی</Link>
              </p>
            </>
          )}
        </CardBody>
      </Card>
    </>
  );
}

export function AdminSettings() {
  const api = useAdminApi();
  const { showToast } = useAlert();
  const [settings, setSettings] = useState<SiteSettings>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void api
      .settings()
      .then((data) => {
        if (alive) {
          setSettings(data.settings);
          setError(null);
        }
      })
      .catch((caught) => {
        if (alive) setError(errorText(caught));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [api]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.saveSettings(settings);
      setSettings(result.settings);
      showToast({
        type: 'success',
        title: 'تنظیمات ذخیره شد',
        message: `${formatCountFa(result.updated)} مورد به‌روز شد.`,
      });
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="prj-stack">
      {error ? <ErrorBar message={error} retry={() => window.location.reload()} /> : null}
      <SettingsGroup id="settings-general" title="عمومی، واحد پول و ظاهر" description="واحد پول، فرمت پیش‌فرض و پوستهٔ نمایشی">
        <CurrencySettingsPanel />
        <DesignDefaultsCard />
        <AdminDesignPresets />
      </SettingsGroup>
      <form onSubmit={(event) => void save(event)} className="prj-stack">
        <SettingsGroup id="settings-site" title="اطلاعات سایت و تماس" description="کانال‌ها و معرفی عمومی سامانه">
        <Card>
          <CardHeader title="اطلاعات سایت و تماس" />
          <CardBody>
            <p className="prj-note">
              این فیلدها مرجع واحد نمایش عمومی‌اند: ایمیل و تلفن در فوتر و صفحه تماس،
              تلگرام و بله در فوتر و ستون کناری، و TypeIran در فوتر نمایش داده می‌شوند.
            </p>
            {loading ? (
              <Skeleton height={160} />
            ) : (
              <div className="adm-form-grid">
                {Object.keys(settings)
                  .filter((key) => key.startsWith('site.') && !DEDICATED_SETTING_KEYS.has(key))
                  .map((key) => (
                    <Field key={key} label={SETTING_LABELS[key] ?? key}>
                      {key === 'site.description' ? (
                        <Textarea
                          value={settings[key] ?? ''}
                          onChange={(event) =>
                            setSettings((prev) => ({
                              ...prev,
                              [key]: event.target.value,
                            }))
                          }
                          rows={3}
                        />
                      ) : (
                        <Input
                          value={settings[key] ?? ''}
                          onChange={(event) =>
                            setSettings((prev) => ({
                              ...prev,
                              [key]: event.target.value,
                            }))
                          }
                        />
                      )}
                    </Field>
                  ))}
              </div>
            )}
          </CardBody>
        </Card>
        </SettingsGroup>
        <SettingsGroup id="settings-finance" title="مالی و حساب بانکی" description="مقصد واریز و متن‌های اعلان مالی">
        <Card>
          <CardHeader title="حساب بانکی مقصد و متن‌ها" />
          <CardBody>
            {loading ? (
              <Skeleton height={120} />
            ) : (
              <div className="adm-form-grid">
                {Object.keys(settings)
                  .filter((key) => key.startsWith('bank.') || key === 'noticeText')
                  .map((key) => (
                    <Field key={key} label={SETTING_LABELS[key] ?? key}>
                      {key === 'noticeText' ? (
                        <Textarea
                          value={settings[key] ?? ''}
                          onChange={(event) =>
                            setSettings((prev) => ({
                              ...prev,
                              [key]: event.target.value,
                            }))
                          }
                          rows={3}
                        />
                      ) : (
                        <Input
                          value={settings[key] ?? ''}
                          onChange={(event) =>
                            setSettings((prev) => ({
                              ...prev,
                              [key]: event.target.value,
                            }))
                          }
                        />
                      )}
                    </Field>
                  ))}
              </div>
            )}
            <p className="prj-note">
              فقط کلیدهای مجاز ذخیره می‌شوند. کلیدها، رمزها و توکن‌ها هرگز در دیتابیس یا
              خروجی استاتیک نوشته نمی‌شوند.
            </p>
          </CardBody>
        </Card>
        </SettingsGroup>
        <SettingsGroup id="settings-display" title="وضعیت سایت، دسترسی و نمایش" description="نگهداری، پیوندها و بخش هیرو">
        <DisplaySettings
          settings={settings}
          loading={loading}
          onChange={(key, value) => setSettings((prev) => ({ ...prev, [key]: value }))}
        />
        </SettingsGroup>
        <div>
          <Button type="submit" variant="primary" disabled={busy || loading}>
            ذخیره تنظیمات
          </Button>
        </div>
      </form>
    </div>
  );
}

/* ═══════════════════════════ Audit (۱۲-د) ═══════════════════════════ */

/**
 * فاز ۱۲٫۳۸ — نمایش انسانی Audit.
 * ⚠️ JSON خام هرگز حالت عادی نمایش نیست؛ در نبود نمای سرور (نسخهٔ قدیمی)
 *    فقط تعداد فیلدها نشان داده می‌شود تا اطلاعات حساس لو نرود.
 */
function fallbackAuditDisplay(event: AuditEvent) {
  const count = (value: unknown): number => {
    if (!value || typeof value !== 'object') return 0;
    return Array.isArray(value) ? value.length : Object.keys(value as object).length;
  };
  return {
    actionLabel: event.action.replace(/[._-]/g, ' '),
    entityLabel: event.entityType ?? 'سامانه',
    actorLabel: event.actorUserId
      ? `${event.actorRole === 'admin' ? 'مدیر' : 'کاربر'} · ${event.actorUserId.slice(0, 8)}`
      : 'سامانه',
    tehranTime: '',
    changes: [],
    beforeLines: [],
    afterLines: [],
    complex: count(event.before) + count(event.after) > 3,
    unknown: true,
    note: 'نمای تفصیلی این رویداد در دسترس نیست.',
  };
}

function auditView(event: AuditEvent) {
  return event.display ?? fallbackAuditDisplay(event);
}

function ChangeLines({ lines }: { lines: Array<{ label: string; value: string }> }) {
  if (lines.length === 0) return <span className="prj-muted">—</span>;
  return (
    <ul className="adm-audit-lines">
      {lines.map((line, index) => (
        <li key={`${line.label}-${index}`}>
          <strong>{line.label}:</strong> {line.value}
        </li>
      ))}
    </ul>
  );
}

export function AdminAudit() {
  const api = useAdminApi();
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [action, setAction] = useState('');
  const [actor, setActor] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const {
    visible: pagedEvents,
    remaining: moreEvents,
    showMore: showMoreEvents,
  } = useVisibleSlice(events);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void api
      .audit({ action, actor })
      .then((data) => {
        if (alive) {
          setEvents(data.events);
          setError(null);
        }
      })
      .catch((caught) => {
        if (alive) setError(errorText(caught));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [api, action, actor]);

  return (
    <div className="prj-stack">
      {error ? <ErrorBar message={error} retry={() => window.location.reload()} /> : null}
      <Card>
        <CardHeader title="سوابق حسابرسی" />
        <CardBody>
          <div className="adm-form-inline">
            <Input
              aria-label="فیلتر عملیات"
              placeholder="نوع عملیات"
              value={action}
              onChange={(event) => setAction(event.target.value)}
            />
            <Input
              aria-label="فیلتر کاربر"
              placeholder="شناسه کاربر"
              value={actor}
              onChange={(event) => setActor(event.target.value)}
            />
          </div>
          {loading ? (
            <Skeleton height={96} />
          ) : events.length === 0 ? (
            <EmptyState
              icon={<Icon name="receipt" size={26} />}
              title="رویدادی یافت نشد"
              description="پس از نخستین عملیات مدیریتی، رویداد‌ها این‌جا ثبت می‌شوند."
            />
          ) : (
            <div className="prj-table-wrap">
              <table className="prj-table">
                <thead>
                  <tr>
                    <th scope="col">زمان</th>
                    <th scope="col">عملیات</th>
                    <th scope="col">موجودیت</th>
                    <th scope="col">قبل</th>
                    <th scope="col">بعد</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedEvents.map((event) => {
                    const view = auditView(event);
                    const open = expanded === event.id;
                    const changed = view.changes.filter((item) => item.changed);
                    return (
                      <Fragment key={event.id}>
                        <tr>
                          <td>
                            <JalaliDate value={event.createdAt} variant="relative" />
                            {view.tehranTime ? (
                              <span className="adm-audit-clock">
                                {view.tehranTime} <span className="prj-muted">(تهران)</span>
                              </span>
                            ) : null}
                          </td>
                          <td>
                            <strong>{view.actionLabel}</strong>
                            {view.unknown ? (
                              <span className="prj-muted adm-audit-code">{event.action}</span>
                            ) : null}
                          </td>
                          <td>
                            <span>{view.entityLabel}</span>
                            {event.entityId ? (
                              <span className="prj-muted adm-audit-code">
                                {event.entityId.slice(0, 12)}
                              </span>
                            ) : null}
                            <span className="prj-muted">{view.actorLabel}</span>
                          </td>
                          <td className="adm-audit-cell">
                            {changed.length > 0 ? (
                              <ChangeLines lines={changed.map((item) => ({ label: item.label, value: item.before }))} />
                            ) : (
                              <ChangeLines lines={view.beforeLines.slice(0, 3)} />
                            )}
                          </td>
                          <td className="adm-audit-cell">
                            {changed.length > 0 ? (
                              <ChangeLines lines={changed.map((item) => ({ label: item.label, value: item.after }))} />
                            ) : (
                              <ChangeLines lines={view.afterLines.slice(0, 3)} />
                            )}
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              aria-expanded={open}
                              onClick={() => setExpanded(open ? null : event.id)}
                            >
                              {open ? 'بستن جزئیات' : 'جزئیات'}
                            </button>
                          </td>
                        </tr>
                        {open ? (
                          <tr className="adm-audit-detail">
                            <td colSpan={5}>
                              <p className="prj-note">
                                {view.note || 'تغییرات ثبت‌شدهٔ این رویداد؛ داده‌های حساس نمایش داده نمی‌شوند.'}
                              </p>
                              {changed.length > 0 ? (
                                <div className="prj-table-wrap">
                                  <table className="prj-table">
                                    <thead>
                                      <tr>
                                        <th scope="col">فیلد</th>
                                        <th scope="col">قبل</th>
                                        <th scope="col">بعد</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {changed.map((item) => (
                                        <tr key={item.field}>
                                          <td>{item.label}</td>
                                          <td>{item.before}</td>
                                          <td>{item.after}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              ) : null}
                              {view.complex ? (
                                <div className="adm-audit-raw-safe">
                                  <div><strong>قبل:</strong> <ChangeLines lines={view.beforeLines} /></div>
                                  <div><strong>بعد:</strong> <ChangeLines lines={view.afterLines} /></div>
                                </div>
                              ) : null}
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <ShowMoreButton remaining={moreEvents} onClick={showMoreEvents} />
        </CardBody>
      </Card>
    </div>
  );
}

/* ═══════════════════════════ پیام‌ها (۱۲-ب) ═══════════════════════════ */

export function AdminMessages() {
  const api = useAdminApi();
  const [rows, setRows] = useState<
    Awaited<ReturnType<AdminApi['messages']>>['conversations']
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const {
    visible: pagedRows,
    remaining: moreRows,
    showMore: showMoreRows,
  } = useVisibleSlice(rows);

  useEffect(() => {
    let alive = true;
    void api
      .messages()
      .then((data) => {
        if (alive) {
          setRows(data.conversations);
          setError(null);
        }
      })
      .catch((caught) => {
        if (alive) setError(errorText(caught));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [api]);

  return (
    <div className="prj-stack">
      {error ? <ErrorBar message={error} retry={() => window.location.reload()} /> : null}
      <Card>
        <CardHeader
          title="گفتگو‌های اخیر"
          actions={
            <Link href="/admin/messages/" className="btn btn--ghost btn--sm">
              <Icon name="refresh" size={16} />
            </Link>
          }
        />
        <CardBody>
          {loading ? (
            <Skeleton height={96} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<Icon name="message" size={26} />}
              title="گفتگویی وجود ندارد"
              description="پس از نخستین پیام سفارش‌دهنده، گفتگو‌ها این‌جا دیده می‌شوند."
            />
          ) : (
            <div className="prj-table-wrap">
              <table className="prj-table">
                <thead>
                  <tr>
                    <th scope="col">طرف مقابل</th>
                    <th scope="col">آخرین پیام</th>
                    <th scope="col">زمان</th>
                    <th scope="col">اقدام</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.map((row) => (
                    <tr key={row.id}>
                      <td>{row.peerName}</td>
                      <td className="prj-muted">{row.preview ?? '—'}</td>
                      <td>
                        <JalaliDate value={row.lastMessageAt} variant="relative" />
                      </td>
                      <td>
                        <Link
                          href={`/panel/messages/?conversation=${encodeURIComponent(row.id)}`}
                          className="btn btn--outline btn--sm"
                        >
                          گفتگو
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <ShowMoreButton remaining={moreRows} onClick={showMoreRows} />
        </CardBody>
      </Card>
    </div>
  );
}
