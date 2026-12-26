import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Lock, Scale, Unlock, X } from 'lucide-react';
import type {
  AppSettings,
  Category,
  PrintCopies,
  ScaleStatus,
  Supervisor,
  WeightRecord,
} from './shared/types';
import { errorMessage } from './utils/format';
import { ScaleLogo } from './components/ScaleLogo';
import WeighScreen from './components/WeighScreen';
import PendingScreen from './components/PendingScreen';
import LogScreen from './components/LogScreen';
import AdminScreen from './components/AdminScreen';
import { PrintPreviewModal } from './components/PrintPreviewModal';
import EditWeightModal from './components/EditWeightModal';

type Tab = 'weigh' | 'pending' | 'log' | 'admin';

interface ToastState {
  type: 'success' | 'error';
  msg: string;
}

interface PrintState {
  record: WeightRecord;
  copies: PrintCopies;
}

export default function App() {
  const [bootError, setBootError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<Tab>('weigh');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [scaleStatus, setScaleStatus] = useState<ScaleStatus | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [pendingRecords, setPendingRecords] = useState<WeightRecord[]>([]);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [settlingRecord, setSettlingRecord] = useState<WeightRecord | null>(null);
  const [printState, setPrintState] = useState<PrintState | null>(null);
  const [editingRecord, setEditingRecord] = useState<WeightRecord | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | null>(null);

  const notify = useCallback((type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const reloadLists = useCallback(async () => {
    const [cats, sups, pending] = await Promise.all([
      window.beskool.listCategories(true),
      window.beskool.listSupervisors(true),
      window.beskool.listWeighings({ status: 'partial' }),
    ]);
    setCategories(cats);
    setSupervisors(sups);
    setPendingRecords(pending);
  }, []);

  const refreshScale = useCallback(async () => {
    try {
      setScaleStatus(await window.beskool.getScaleStatus());
    } catch {
      // scale status is cosmetic; ignore failures
    }
  }, []);

  // Initial parallel load
  useEffect(() => {
    (async () => {
      if (!window.beskool) {
        setBootError('تعذر الوصول إلى جسر التطبيق (window.beskool) — تأكد من تشغيل التطبيق عبر Electron.');
        setLoading(false);
        return;
      }
      try {
        const [settingsRes, unlocked, scale] = await Promise.all([
          window.beskool.getSettings(),
          window.beskool.isAdminUnlocked(),
          window.beskool.getScaleStatus().catch(() => null),
        ]);
        setSettings(settingsRes);
        setAdminUnlocked(unlocked);
        setScaleStatus(scale);
        await reloadLists();
      } catch (err) {
        setBootError(errorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, [reloadLists]);

  // Keep scale status fresh
  useEffect(() => {
    if (loading || bootError) return;
    const id = window.setInterval(() => void refreshScale(), 15000);
    return () => window.clearInterval(id);
  }, [loading, bootError, refreshScale]);

  if (bootError) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6" dir="rtl">
        <div className="w-full max-w-md rounded-2xl border border-[var(--danger)]/30 bg-white p-8 text-center shadow-sm">
          <AlertTriangle size={32} className="mx-auto mb-3 text-[var(--danger)]" />
          <h1 className="mb-2 text-lg font-bold text-[var(--danger)]">خطأ في التشغيل</h1>
          <p className="text-sm text-[#41484D]">{bootError}</p>
        </div>
      </div>
    );
  }

  if (loading || !settings) {
    return (
      <div className="flex min-h-screen items-center justify-center" dir="rtl">
        <div className="text-center">
          <Scale size={40} className="mx-auto mb-3 animate-pulse text-[var(--primary)]" />
          <p className="text-sm text-[#717784]">جارٍ تحميل ميزان بيسكول…</p>
        </div>
      </div>
    );
  }

  const scalePill =
    scaleStatus?.connected && scaleStatus.mode === 'serial'
      ? `RS-232 متصل — ${scaleStatus.message}`
      : 'إدخال يدوي — جاهز لـ RS-232';

  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: 'weigh', label: 'الميزان' },
    { id: 'pending', label: 'المعلّقة', badge: pendingRecords.length },
    { id: 'log', label: 'السجل' },
    { id: 'admin', label: 'الإدارة' },
  ];

  return (
    <div className="min-h-screen" dir="rtl">
      {/* Persistent top header */}
      <header className="sticky top-0 z-20 border-b border-[var(--surface-border)] bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <ScaleLogo logoDataUrl={settings.logo_data_url} size="sm" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-bold text-[#0F4C6B]">{settings.factory_name}</h1>
            <p className="truncate text-xs text-[#717784]">
              {settings.factory_subtitle || 'نظام إدارة وزن الشاحنات'}
            </p>
          </div>
          <span
            className={
              'rounded-full px-3 py-1 text-xs font-semibold ' +
              (scaleStatus?.connected && scaleStatus.mode === 'serial'
                ? 'bg-[var(--secondary-soft)] text-[var(--secondary)]'
                : 'bg-[var(--primary-soft)] text-[var(--primary-container)]')
            }
          >
            {scalePill}
          </span>
        </div>

        <nav className="mx-auto flex max-w-6xl gap-1 px-4 pb-2">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ' +
                  (active
                    ? 'bg-[var(--primary)] text-white'
                    : 'text-[#0F4C6B] hover:bg-[var(--surface-low)]')
                }
              >
                {t.id === 'admin' &&
                  (adminUnlocked ? <Unlock size={14} /> : <Lock size={14} />)}
                {t.label}
                {t.badge !== undefined && t.badge > 0 && (
                  <span
                    className={
                      'num inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold ' +
                      (active ? 'bg-white/20 text-white' : 'bg-[var(--warning-soft)] text-[var(--warning)]')
                    }
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Toast */}
      {toast && (
        <div
          className={
            'sticky top-[76px] z-30 mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-xl px-4 py-2 text-sm font-semibold shadow-sm ' +
            (toast.type === 'success'
              ? 'bg-[var(--secondary-soft)] text-[var(--secondary-ink)]'
              : 'bg-[var(--danger-soft)] text-[var(--danger)]')
          }
        >
          <span>{toast.msg}</span>
          <button onClick={() => setToast(null)} aria-label="إغلاق" className="opacity-70 hover:opacity-100">
            <X size={16} />
          </button>
        </div>
      )}

      <main className="mx-auto max-w-6xl pb-10">
        {tab === 'weigh' && (
          <WeighScreen
            settings={settings}
            categories={categories}
            supervisors={supervisors}
            pendingRecords={pendingRecords}
            settlingRecord={settlingRecord}
            onCancelSettling={() => setSettlingRecord(null)}
            onStartSettle={(record) => setSettlingRecord(record)}
            onGoPending={() => setTab('pending')}
            onDataChanged={async () => {
              await reloadLists();
              await refreshScale();
            }}
            onCategoryAdded={(cat) => setCategories((prev) => [...prev, cat])}
            onPrintRecord={(record, copies) => setPrintState({ record, copies })}
            onNotify={notify}
          />
        )}

        {tab === 'pending' && (
          <PendingScreen
            records={pendingRecords}
            onSettle={(record) => {
              setSettlingRecord(record);
              setTab('weigh');
            }}
          />
        )}

        {tab === 'log' && (
          <LogScreen
            categories={categories}
            supervisors={supervisors}
            adminUnlocked={adminUnlocked}
            defaultCopies={settings.default_copies}
            onSettle={(record) => {
              setSettlingRecord(record);
              setTab('weigh');
            }}
            onPrint={(record, copies) => setPrintState({ record, copies })}
            onEdit={(record) => setEditingRecord(record)}
            onRequestAdminUnlock={() => setTab('admin')}
            onDataChanged={reloadLists}
            onNotify={notify}
          />
        )}

        {tab === 'admin' && (
          <AdminScreen
            settings={settings}
            adminUnlocked={adminUnlocked}
            onUnlocked={async () => {
              setAdminUnlocked(true);
              await reloadLists();
            }}
            onLocked={async () => setAdminUnlocked(false)}
            onSettingsChanged={(s) => setSettings(s)}
            onListsChanged={reloadLists}
            onNotify={notify}
          />
        )}
      </main>

      {printState && (
        <PrintPreviewModal
          record={printState.record}
          settings={settings}
          initialCopies={printState.copies}
          onClose={() => setPrintState(null)}
          onNotify={notify}
        />
      )}

      {editingRecord && (
        <EditWeightModal
          record={editingRecord}
          categories={categories}
          supervisors={supervisors}
          onClose={() => setEditingRecord(null)}
          onSaved={async () => {
            setEditingRecord(null);
            await reloadLists();
          }}
          onNotify={notify}
        />
      )}
    </div>
  );
}