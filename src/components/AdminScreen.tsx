import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Cable,
  Database,
  FileText,
  History,
  KeyRound,
  Lock,
  LockKeyhole,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Tags,
  Trash2,
  Users,
  Upload,
} from 'lucide-react';
import type {
  AppSettings,
  AuditLogEntry,
  Category,
  PrintCopies,
  Supervisor,
} from '../shared/types';
import { errorMessage, formatDateTime } from '../utils/format';
import { ScaleLogo } from './ScaleLogo';

interface AdminScreenProps {
  settings: AppSettings;
  adminUnlocked: boolean;
  onUnlocked: () => Promise<void>;
  onLocked: () => Promise<void>;
  onSettingsChanged: (s: AppSettings) => void;
  onListsChanged: () => Promise<void>;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

const inputCls =
  'w-full rounded-lg border border-[#C1C7CE] bg-white px-3 py-2 text-sm text-[#0F4C6B] ' +
  'placeholder:text-[#717784] focus:outline-none focus:ring-2 focus:ring-[#00354D]/30';

const labelCls = 'mb-1 block text-xs font-semibold text-[#0F4C6B]';

const btnPrimary =
  'inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white ' +
  'hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed';

const btnGhost =
  'inline-flex items-center gap-1.5 rounded-lg border border-[#C1C7CE] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F4C6B] ' +
  'hover:bg-[var(--surface-low)] disabled:opacity-50';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

type SubTab = 'categories' | 'supervisors' | 'header' | 'security' | 'audit';

const SUB_TABS: { id: SubTab; label: string; icon: typeof Tags }[] = [
  { id: 'categories', label: 'التصانيف', icon: Tags },
  { id: 'supervisors', label: 'المشرفون', icon: Users },
  { id: 'header', label: 'هيدر الفاتورة والمصنع', icon: FileText },
  { id: 'security', label: 'الأمان والنسخ الاحتياطي والميزان', icon: ShieldCheck },
  { id: 'audit', label: 'سجل التعديلات', icon: History },
];

export default function AdminScreen({
  settings,
  adminUnlocked,
  onUnlocked,
  onLocked,
  onSettingsChanged,
  onListsChanged,
  onNotify,
}: AdminScreenProps) {
  const [activeTab, setActiveTab] = useState<SubTab>('categories');

  // ---------- password gate ----------
  const [password, setPassword] = useState('');
  const [gateBusy, setGateBusy] = useState(false);
  const [gateError, setGateError] = useState('');

  async function handleUnlock() {
    if (!password.trim()) return;
    setGateBusy(true);
    setGateError('');
    try {
      const res = await window.beskool.unlockAdmin(password);
      if (res.ok) {
        setPassword('');
        await onUnlocked();
        onNotify('success', 'تم فتح الإدارة');
      } else {
        setGateError(res.message ?? 'كلمة السر غير صحيحة');
      }
    } catch (err) {
      setGateError(errorMessage(err));
    } finally {
      setGateBusy(false);
    }
  }

  async function handleLock() {
    try {
      await window.beskool.lockAdmin();
      await onLocked();
      onNotify('success', 'تم قفل الإدارة');
    } catch (err) {
      onNotify('error', errorMessage(err));
    }
  }

  if (!adminUnlocked) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-[var(--surface-border)] bg-white p-8 shadow-sm">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--primary-soft)]">
              <LockKeyhole size={24} className="text-[var(--primary)]" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#0F4C6B]">قسم الإدارة محمي بكلمة سر</h2>
              <p className="text-xs text-[#717784]">أدخل كلمة سر المشرف للدخول إلى لوحة الإدارة</p>
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleUnlock();
            }}
            className="space-y-3"
          >
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="كلمة السر"
              autoFocus
              className={inputCls}
            />
            {settings.has_default_password && (
              <p className="rounded-lg bg-[var(--warning-soft)] px-3 py-2 text-xs text-[var(--warning)]">
                لم يتم تغيير كلمة السر بعد — الكلمة الافتراضية الأولى هي{' '}
                <span className="num font-bold">1234</span>. يُنصح بتغييرها من قسم الأمان.
              </p>
            )}
            {gateError && (
              <p className="rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
                {gateError}
              </p>
            )}
            <button type="submit" disabled={gateBusy || !password.trim()} className={btnPrimary + ' w-full justify-center'}>
              <Lock size={16} />
              {gateBusy ? 'جارٍ التحقق…' : 'فتح الإدارة'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4" dir="rtl">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--surface-border)] bg-white p-4">
        <div className="flex items-center gap-2">
          <ShieldCheck size={22} className="text-[var(--primary)]" />
          <h1 className="text-lg font-bold text-[#0F4C6B]">لوحة الإدارة والإعدادات</h1>
        </div>
        <button onClick={() => void handleLock()} className={btnGhost}>
          <Lock size={14} />
          قفل الإدارة
        </button>
      </div>

      {settings.has_default_password && (
        <div className="rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-soft)] px-4 py-3 text-sm text-[var(--warning)]">
          ⚠ كلمة سر الإدارة لا تزال الافتراضية (<span className="num font-bold">1234</span>) —
          غيّرها من قسم «الأمان والنسخ الاحتياطي والميزان» لحماية البيانات.
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {SUB_TABS.map((t) => (
          <TabButton key={t.id} tab={t} activeTab={activeTab} setActiveTab={setActiveTab} />
        ))}
      </div>

      {activeTab === 'categories' && <CategoriesPanel onNotify={onNotify} onListsChanged={onListsChanged} />}
      {activeTab === 'supervisors' && <SupervisorsPanel onNotify={onNotify} onListsChanged={onListsChanged} />}
      {activeTab === 'header' && (
        <HeaderPanel
          settings={settings}
          onSettingsChanged={onSettingsChanged}
          onNotify={onNotify}
        />
      )}
      {activeTab === 'security' && (
        <SecurityPanel settings={settings} onSettingsChanged={onSettingsChanged} onListsChanged={onListsChanged} onNotify={onNotify} />
      )}
      {activeTab === 'audit' && <AuditPanel />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Shared sub-tab button                                               */
/* ------------------------------------------------------------------ */

function TabButton({
  tab,
  activeTab,
  setActiveTab,
}: {
  tab: { id: SubTab; label: string; icon: typeof Tags };
  activeTab: SubTab;
  setActiveTab: (t: SubTab) => void;
}) {
  const active = activeTab === tab.id;
  const Icon = tab.icon;
  return (
    <button
      onClick={() => setActiveTab(tab.id)}
      className={
        'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ' +
        (active
          ? 'bg-[var(--primary)] text-white'
          : 'border border-[#C1C7CE] bg-white text-[#0F4C6B] hover:bg-[var(--surface-low)]')
      }
    >
      <Icon size={15} />
      {tab.label}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Categories                                                          */
/* ------------------------------------------------------------------ */

function CategoriesPanel({
  onNotify,
  onListsChanged,
}: {
  onNotify: (type: 'success' | 'error', msg: string) => void;
  onListsChanged: () => Promise<void>;
}) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      setCategories(await window.beskool.listCategories(true));
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function addCategory() {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    try {
      await window.beskool.createCategory(name);
      setNewName('');
      await load();
      await onListsChanged();
      onNotify('success', 'تمت إضافة التصنيف');
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function renameCategory(cat: Category) {
    const name = editingName.trim();
    if (!name) return;
    setBusy(true);
    try {
      await window.beskool.updateCategory(cat.id, name, cat.is_active);
      setEditingId(null);
      await load();
      await onListsChanged();
      onNotify('success', 'تم تعديل اسم التصنيف');
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function toggleCategory(cat: Category) {
    setBusy(true);
    try {
      await window.beskool.updateCategory(cat.id, cat.name, !cat.is_active);
      await load();
      await onListsChanged();
      onNotify('success', cat.is_active ? 'تم إيقاف التصنيف' : 'تم تفعيل التصنيف');
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function moveCategory(cat: Category, direction: 'up' | 'down') {
    setBusy(true);
    try {
      setCategories(await window.beskool.reorderCategory(cat.id, direction));
      await onListsChanged();
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[var(--surface-border)] bg-white p-4 space-y-3">
      <div className="flex gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="اسم التصنيف الجديد"
          className={inputCls}
        />
        <button onClick={() => void addCategory()} disabled={busy || !newName.trim()} className={btnPrimary}>
          <Plus size={16} />
          إضافة
        </button>
      </div>

      {loading ? (
        <p className="py-6 text-center text-sm text-[#717784]">جارٍ التحميل…</p>
      ) : categories.length === 0 ? (
        <p className="py-6 text-center text-sm text-[#717784]">لا توجد تصنيفات بعد.</p>
      ) : (
        <ul className="divide-y divide-[var(--surface-border)]">
          {categories.map((cat) => (
            <li key={cat.id} className="flex items-center gap-2 py-2">
              {editingId === cat.id ? (
                <>
                  <input
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    className={inputCls}
                    autoFocus
                  />
                  <button onClick={() => void renameCategory(cat)} disabled={busy} className={btnGhost}>
                    <Save size={14} />
                    حفظ
                  </button>
                  <button onClick={() => setEditingId(null)} className={btnGhost}>
                    إلغاء
                  </button>
                </>
              ) : (
                <>
                  <span className={'flex-1 text-sm ' + (cat.is_active ? 'text-[#0D1C2E]' : 'text-[#717784] line-through')}>
                    {cat.name}
                  </span>
                  <button
                    onClick={() => void moveCategory(cat, 'up')}
                    disabled={busy}
                    className={btnGhost}
                    title="تحريك لأعلى"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    onClick={() => void moveCategory(cat, 'down')}
                    disabled={busy}
                    className={btnGhost}
                    title="تحريك لأسفل"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    onClick={() => {
                      setEditingId(cat.id);
                      setEditingName(cat.name);
                    }}
                    className={btnGhost}
                    title="تعديل الاسم"
                  >
                    <Pencil size={14} />
                  </button>
                  <button onClick={() => void toggleCategory(cat)} disabled={busy} className={btnGhost}>
                    {cat.is_active ? 'إيقاف' : 'تفعيل'}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Supervisors                                                         */
/* ------------------------------------------------------------------ */

function SupervisorsPanel({
  onNotify,
  onListsChanged,
}: {
  onNotify: (type: 'success' | 'error', msg: string) => void;
  onListsChanged: () => Promise<void>;
}) {
  const [supervisors, setSupervisors] = useState<Supervisor[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingPhone, setEditingPhone] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      setSupervisors(await window.beskool.listSupervisors(true));
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function addSupervisor() {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    try {
      await window.beskool.createSupervisor(name, newPhone.trim() || undefined);
      setNewName('');
      setNewPhone('');
      await load();
      await onListsChanged();
      onNotify('success', 'تمت إضافة المشرف');
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveSupervisor(sup: Supervisor) {
    const name = editingName.trim();
    if (!name) return;
    setBusy(true);
    try {
      await window.beskool.updateSupervisor(sup.id, name, editingPhone.trim(), sup.is_active);
      setEditingId(null);
      await load();
      await onListsChanged();
      onNotify('success', 'تم تعديل بيانات المشرف');
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function toggleSupervisor(sup: Supervisor) {
    setBusy(true);
    try {
      await window.beskool.updateSupervisor(sup.id, sup.name, sup.phone, !sup.is_active);
      await load();
      await onListsChanged();
      onNotify('success', sup.is_active ? 'تم إيقاف المشرف' : 'تم تفعيل المشرف');
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[var(--surface-border)] bg-white p-4 space-y-3">
      <div className="flex flex-wrap gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="اسم المشرف"
          className={inputCls}
        />
        <input
          value={newPhone}
          onChange={(e) => setNewPhone(e.target.value)}
          placeholder="رقم التليفون (اختياري)"
          className={inputCls}
        />
        <button onClick={() => void addSupervisor()} disabled={busy || !newName.trim()} className={btnPrimary}>
          <Plus size={16} />
          إضافة
        </button>
      </div>

      {loading ? (
        <p className="py-6 text-center text-sm text-[#717784]">جارٍ التحميل…</p>
      ) : supervisors.length === 0 ? (
        <p className="py-6 text-center text-sm text-[#717784]">لا يوجد مشرفون بعد.</p>
      ) : (
        <ul className="divide-y divide-[var(--surface-border)]">
          {supervisors.map((sup) => (
            <li key={sup.id} className="flex flex-wrap items-center gap-2 py-2">
              {editingId === sup.id ? (
                <>
                  <input
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    placeholder="الاسم"
                    className={inputCls}
                  />
                  <input
                    value={editingPhone}
                    onChange={(e) => setEditingPhone(e.target.value)}
                    placeholder="رقم التليفون"
                    className={inputCls}
                  />
                  <button onClick={() => void saveSupervisor(sup)} disabled={busy} className={btnGhost}>
                    <Save size={14} />
                    حفظ
                  </button>
                  <button onClick={() => setEditingId(null)} className={btnGhost}>
                    إلغاء
                  </button>
                </>
              ) : (
                <>
                  <span className={'flex-1 text-sm ' + (sup.is_active ? 'text-[#0D1C2E]' : 'text-[#717784] line-through')}>
                    {sup.name}
                    {sup.phone ? <span className="num mr-2 text-xs text-[#717784]">{sup.phone}</span> : null}
                  </span>
                  <button
                    onClick={() => {
                      setEditingId(sup.id);
                      setEditingName(sup.name);
                      setEditingPhone(sup.phone);
                    }}
                    className={btnGhost}
                  >
                    <Pencil size={14} />
                    تعديل
                  </button>
                  <button onClick={() => void toggleSupervisor(sup)} disabled={busy} className={btnGhost}>
                    {sup.is_active ? 'إيقاف' : 'تفعيل'}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Header / factory settings + logo                                    */
/* ------------------------------------------------------------------ */

function HeaderPanel({
  settings,
  onSettingsChanged,
  onNotify,
}: {
  settings: AppSettings;
  onSettingsChanged: (s: AppSettings) => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const [factoryName, setFactoryName] = useState(settings.factory_name);
  const [subtitle, setSubtitle] = useState(settings.factory_subtitle);
  const [prefix, setPrefix] = useState(settings.receipt_prefix);
  const [address, setAddress] = useState(settings.address);
  const [phone, setPhone] = useState(settings.phone);
  const [taxNo, setTaxNo] = useState(settings.tax_or_reg_no);
  const [copies, setCopies] = useState<PrintCopies>(settings.default_copies);
  const [footerNote, setFooterNote] = useState(settings.receipt_footer_note);
  const [logoPreview, setLogoPreview] = useState<string | null>(settings.logo_data_url);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function handleLogoFile(file: File | null) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'].includes(file.type)) {
      onNotify('error', 'صيغة اللوجو غير مدعومة — المسموح: PNG / JPEG / SVG / WEBP');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      onNotify('error', 'حجم اللوجو كبير جدًا — الحد الأقصى 2 ميجابايت');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setLogoPreview(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => onNotify('error', 'تعذر قراءة ملف اللوجو');
    reader.readAsDataURL(file);
  }

  async function save() {
    if (!factoryName.trim()) {
      onNotify('error', 'اسم المصنع مطلوب');
      return;
    }
    setSaving(true);
    try {
      const updated = await window.beskool.updateSettings({
        factory_name: factoryName.trim(),
        factory_subtitle: subtitle.trim(),
        logo_data_url: logoPreview,
        address: address.trim(),
        phone: phone.trim(),
        tax_or_reg_no: taxNo.trim(),
        receipt_prefix: prefix.trim(),
        default_copies: copies,
        receipt_footer_note: footerNote.trim(),
      });
      onSettingsChanged(updated);
      onNotify('success', 'تم حفظ إعدادات الهيدر');
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[var(--surface-border)] bg-white p-4 space-y-4">
      {/* Logo picker */}
      <div className="flex flex-wrap items-center gap-4 rounded-xl bg-[var(--surface-low)] p-3">
        <ScaleLogo logoDataUrl={logoPreview} size="lg" />
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => fileRef.current?.click()}
            className={btnGhost}
          >
            <Upload size={14} />
            اختيار لوجو المصنع
          </button>
          <button
            onClick={() => setLogoPreview(null)}
            className={btnGhost}
          >
            <Trash2 size={14} />
            استعادة الأيقونة الافتراضية
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/svg+xml,image/webp"
          className="hidden"
          onChange={(e) => {
            handleLogoFile(e.target.files?.[0] ?? null);
            e.target.value = '';
          }}
        />
        <p className="text-xs text-[#717784]">PNG / JPEG / SVG / WEBP — بحد أقصى 2 ميجابايت</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={labelCls}>اسم المصنع *</label>
          <input value={factoryName} onChange={(e) => setFactoryName(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>الوصف الفرعي</label>
          <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>بادئة رقم الوصل</label>
          <input value={prefix} onChange={(e) => setPrefix(e.target.value)} className={inputCls + ' num'} />
        </div>
        <div>
          <label className={labelCls}>العنوان</label>
          <input value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>رقم التليفون</label>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls + ' num'} />
        </div>
        <div>
          <label className={labelCls}>السجل / الضريبية (اختياري)</label>
          <input value={taxNo} onChange={(e) => setTaxNo(e.target.value)} className={inputCls + ' num'} />
        </div>
        <div>
          <label className={labelCls}>عدد النسخ الافتراضي (في ورقة A4 واحدة)</label>
          <select
            value={copies}
            onChange={(e) => setCopies(Number(e.target.value) as PrintCopies)}
            className={inputCls}
          >
            <option value={1}>1</option>
            <option value={2}>2</option>
            <option value={3}>3</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls}>نص تذييل الفاتورة</label>
          <textarea
            value={footerNote}
            onChange={(e) => setFooterNote(e.target.value)}
            rows={2}
            className={inputCls}
          />
        </div>
      </div>

      <button onClick={() => void save()} disabled={saving} className={btnPrimary}>
        <Save size={16} />
        {saving ? 'جارٍ الحفظ…' : 'حفظ الإعدادات'}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Security / backup / scale                                           */
/* ------------------------------------------------------------------ */

function SecurityPanel({
  settings,
  onSettingsChanged,
  onListsChanged,
  onNotify,
}: {
  settings: AppSettings;
  onSettingsChanged: (s: AppSettings) => void;
  onListsChanged: () => Promise<void>;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  // Change password
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  // Backup / restore
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);

  // Scale settings
  const [scaleMode, setScaleMode] = useState(settings.scale_mode);
  const [serialPort, setSerialPort] = useState(settings.serial_port);
  const [baudRate, setBaudRate] = useState(String(settings.baud_rate));
  const [scaleBusy, setScaleBusy] = useState(false);

  async function changePassword() {
    if (newPw.length < 4) {
      onNotify('error', 'كلمة السر الجديدة يجب ألا تقل عن 4 أحرف');
      return;
    }
    if (newPw !== confirmPw) {
      onNotify('error', 'تأكيد كلمة السر غير متطابق');
      return;
    }
    setPwBusy(true);
    try {
      const res = await window.beskool.changeAdminPassword(currentPw, newPw);
      if (res.ok) {
        setCurrentPw('');
        setNewPw('');
        setConfirmPw('');
        onNotify('success', res.message ?? 'تم تغيير كلمة السر');
      } else {
        onNotify('error', res.message ?? 'فشل تغيير كلمة السر');
      }
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setPwBusy(false);
    }
  }

  async function backup() {
    setBackupBusy(true);
    try {
      const res = await window.beskool.createBackup();
      onNotify(res.ok ? 'success' : 'error', res.message ?? (res.ok ? 'تم النسخ الاحتياطي' : 'فشل النسخ الاحتياطي'));
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setBackupBusy(false);
    }
  }

  async function restore() {
    const ok = window.confirm(
      'تحذير: استعادة النسخة الاحتياطية ستستبدل كل البيانات الحالية. هل أنت متأكد؟',
    );
    if (!ok) return;
    setRestoreBusy(true);
    try {
      const res = await window.beskool.restoreBackup();
      if (res.ok) {
        onNotify('success', res.message ?? 'تمت الاستعادة بنجاح');
        const fresh = await window.beskool.getSettings();
        onSettingsChanged(fresh);
        await onListsChanged();
      } else {
        onNotify('error', res.message ?? 'فشلت الاستعادة');
      }
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setRestoreBusy(false);
    }
  }

  async function saveScale() {
    const baud = Number(baudRate);
    if (!Number.isFinite(baud) || baud <= 0) {
      onNotify('error', 'قيمة سرعة الميزان (baud rate) غير صالحة');
      return;
    }
    setScaleBusy(true);
    try {
      const updated = await window.beskool.updateSettings({
        scale_mode: scaleMode,
        serial_port: serialPort.trim(),
        baud_rate: baud,
      });
      onSettingsChanged(updated);
      onNotify('success', 'تم حفظ إعدادات الميزان');
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setScaleBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Change password */}
      <div className="rounded-2xl border border-[var(--surface-border)] bg-white p-4 space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[#0F4C6B]">
          <KeyRound size={16} />
          تغيير كلمة سر الإدارة
        </h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className={labelCls}>كلمة السر الحالية</label>
            <input type="password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>كلمة السر الجديدة (4 أحرف على الأقل)</label>
            <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>تأكيد كلمة السر</label>
            <input type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} className={inputCls} />
          </div>
        </div>
        <button
          onClick={() => void changePassword()}
          disabled={pwBusy || !currentPw || !newPw || !confirmPw}
          className={btnPrimary}
        >
          {pwBusy ? 'جارٍ التغيير…' : 'تغيير كلمة السر'}
        </button>
      </div>

      {/* Backup & restore */}
      <div className="rounded-2xl border border-[var(--surface-border)] bg-white p-4 space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[#0F4C6B]">
          <Database size={16} />
          النسخ الاحتياطي واستعادة البيانات
        </h3>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => void backup()} disabled={backupBusy} className={btnPrimary}>
            <Archive size={16} />
            {backupBusy ? 'جارٍ النسخ…' : 'نسخ احتياطي لقاعدة البيانات'}
          </button>
          <button onClick={() => void restore()} disabled={restoreBusy} className={btnGhost}>
            <Upload size={14} />
            {restoreBusy ? 'جارٍ الاستعادة…' : 'استعادة نسخة احتياطية'}
          </button>
        </div>
        <p className="text-xs text-[var(--warning)]">
          ⚠ الاستعادة تستبدل قاعدة البيانات الحالية بالكامل — يُنصح بعمل نسخة احتياطية أولًا.
        </p>
      </div>

      {/* Scale / serial (future RS-232) */}
      <div className="rounded-2xl border border-[var(--surface-border)] bg-white p-4 space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[#0F4C6B]">
          <Cable size={16} />
          الميزان (RS-232 / COM)
        </h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className={labelCls}>وضع الميزان</label>
            <select value={scaleMode} onChange={(e) => setScaleMode(e.target.value as typeof scaleMode)} className={inputCls}>
              <option value="manual">إدخال يدوي</option>
              <option value="serial">اتصال تسلسلي (RS-232)</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>منفذ الاتصال (serial_port)</label>
            <input value={serialPort} onChange={(e) => setSerialPort(e.target.value)} placeholder="مثال: /dev/ttyUSB0 أو COM3" className={inputCls + ' num'} />
          </div>
          <div>
            <label className={labelCls}>سرعة الاتصال (baud_rate)</label>
            <input value={baudRate} onChange={(e) => setBaudRate(e.target.value)} className={inputCls + ' num'} />
          </div>
        </div>
        <button onClick={() => void saveScale()} disabled={scaleBusy} className={btnPrimary}>
          <Save size={16} />
          {scaleBusy ? 'جارٍ الحفظ…' : 'حفظ إعدادات الميزان'}
        </button>
        <p className="text-xs text-[#717784]">
          ملاحظة: يتم الآن حفظ إعدادات المنفذ فقط — سيقوم التعريف الحي لـ RS-232 لاحقًا بالربط بـ
          <span className="num font-semibold"> SerialScaleAdapter </span>
          لقراءة الوزن مباشرة من الميزان.
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Audit log                                                           */
/* ------------------------------------------------------------------ */

function AuditPanel() {
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        setEntries(await window.beskool.listAuditLog(100));
      } catch {
        setEntries([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="rounded-2xl border border-[var(--surface-border)] bg-white p-4">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0F4C6B]">
        <History size={16} />
        سجل التعديلات (آخر 100 حركة)
      </h3>
      {loading ? (
        <p className="py-6 text-center text-sm text-[#717784]">جارٍ التحميل…</p>
      ) : entries.length === 0 ? (
        <p className="py-6 text-center text-sm text-[#717784]">لا توجد سجلات بعد.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--surface-border)] text-right text-xs text-[#717784]">
                <th className="px-2 py-2">التاريخ</th>
                <th className="px-2 py-2">النوع</th>
                <th className="px-2 py-2">الإجراء</th>
                <th className="px-2 py-2">الوصف</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="border-b border-[var(--surface-border)]/50 text-right">
                  <td className="num whitespace-nowrap px-2 py-2 text-xs text-[#717784]">{formatDateTime(e.created_at)}</td>
                  <td className="px-2 py-2 text-xs">{e.entity_type}</td>
                  <td className="px-2 py-2 text-xs font-semibold">{e.action}</td>
                  <td className="px-2 py-2 text-xs text-[#41484D]">{e.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}