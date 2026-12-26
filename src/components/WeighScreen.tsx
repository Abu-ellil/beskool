import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Printer,
  Save,
  X,
  Truck,
  Tag,
  Plus,
  ClipboardList,
  Scale,
} from 'lucide-react';
import type {
  AppSettings,
  Category,
  PrintCopies,
  Supervisor,
  WeighType,
  WeightRecord,
} from '../shared/types';
import { directionLabel, formatKg, formatTons } from '../utils/format';

type Beskool = {
  createPartialWeight: (input: unknown) => Promise<WeightRecord>;
  completeWeight: (id: number, input: unknown) => Promise<WeightRecord>;
  createDirectCompletedWeight: (input: unknown) => Promise<WeightRecord>;
  createCategory: (name: string) => Promise<Category>;
};

const api = (): Beskool => (window as unknown as { beskool: Beskool }).beskool;

interface WeighScreenProps {
  settings: AppSettings;
  categories: Category[];
  supervisors: Supervisor[];
  pendingRecords: WeightRecord[];
  settlingRecord: WeightRecord | null;
  onCancelSettling: () => void;
  onStartSettle: (record: WeightRecord) => void;
  onGoPending: () => void;
  onDataChanged: () => Promise<void>;
  onCategoryAdded: (cat: Category) => void;
  onPrintRecord: (record: WeightRecord, copies: PrintCopies) => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

const inputCls =
  'w-full rounded-lg border border-[#C1C7CE] bg-white px-3 py-2 text-sm text-[#0F4C6B] ' +
  'placeholder:text-[#717784] focus:outline-none focus:ring-2 focus:ring-[#00354D]/30';

const labelCls = 'mb-1 block text-xs font-semibold text-[#0F4C6B]';

function ticketPreview(settings: AppSettings): string {
  const year = new Date().getFullYear();
  return `${settings.receipt_prefix}-${year}-${String(settings.next_ticket_seq).padStart(4, '0')}`;
}

export default function WeighScreen({
  settings,
  categories,
  supervisors,
  pendingRecords,
  settlingRecord,
  onCancelSettling,
  onStartSettle,
  onGoPending,
  onDataChanged,
  onCategoryAdded,
  onPrintRecord,
  onNotify,
}: WeighScreenProps) {
  const [weighType, setWeighType] = useState<WeighType>('internal');
  const [plate, setPlate] = useState('');
  const [trailer, setTrailer] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [units, setUnits] = useState('');
  const [supervisorId, setSupervisorId] = useState<number | null>(null);
  const [customer, setCustomer] = useState('');
  const [fee, setFee] = useState('');
  const [notes, setNotes] = useState('');
  const [firstWeight, setFirstWeight] = useState('');
  const [secondWeight, setSecondWeight] = useState('');
  const [copies, setCopies] = useState<PrintCopies>(settings.default_copies);
  const [saving, setSaving] = useState(false);
  const [showQuickCat, setShowQuickCat] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');
  const [tick, setTick] = useState(0);

  const secondWeightRef = useRef<HTMLInputElement>(null);
  const plateRef = useRef<HTMLInputElement>(null);

  const settling = settlingRecord !== null;

  // Live elapsed ticker for the settling banner strip.
  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (settling) secondWeightRef.current?.focus();
  }, [settling]);

  // Reset the new-weighing form when the settling record changes.
  useEffect(() => {
    if (settling && settlingRecord) {
      setPlate(settlingRecord.plate_number);
      setTrailer(settlingRecord.trailer_number || '');
      setDriverName(settlingRecord.driver_name || '');
      setDriverPhone(settlingRecord.driver_phone || '');
      setCategoryId(settlingRecord.category_id);
      setUnits(settlingRecord.units_count ? String(settlingRecord.units_count) : '');
      setSupervisorId(settlingRecord.supervisor_id);
      setCustomer(settlingRecord.customer_supplier || '');
      setFee(settlingRecord.fee_amount ? String(settlingRecord.fee_amount) : '');
      setNotes(settlingRecord.notes || '');
      setFirstWeight(settlingRecord.first_weight ? String(settlingRecord.first_weight) : '');
      setSecondWeight('');
      setWeighType(settlingRecord.weigh_type);
    }
  }, [settlingRecord]); // eslint-disable-line react-hooks/exhaustive-deps

  const firstNum = parseFloat(firstWeight);
  const secondNum = parseFloat(secondWeight);
  const netKg =
    !Number.isNaN(firstNum) && !Number.isNaN(secondNum) ? firstNum - secondNum : null;

  const netIsNegative = netKg !== null && netKg < 0;
  const absNetKg = netKg === null ? 0 : Math.abs(netKg);

  const canSavePartial =
    plate.trim().length > 0 && !Number.isNaN(firstNum) && firstNum > 0 && !saving;
  const canSaveCompleted =
    plate.trim().length > 0 &&
    !Number.isNaN(firstNum) &&
    !Number.isNaN(secondNum) &&
    !saving;

  const commonFields = {
    plate_number: plate.trim(),
    trailer_number: trailer.trim() || undefined,
    driver_name: driverName.trim() || undefined,
    driver_phone: driverPhone.trim() || undefined,
    category_id: categoryId,
    units_count: units.trim() ? Number(units) : null,
    customer_supplier: customer.trim() || undefined,
    fee_amount: fee.trim() ? Number(fee) : undefined,
    supervisor_id: supervisorId,
    notes: notes.trim() || undefined,
  };

  async function handleSavePartial() {
    if (!canSavePartial) {
      onNotify('error', 'رقم السيارة والوزنة الأولى مطلوبان');
      return;
    }
    setSaving(true);
    try {
      await api().createPartialWeight({
        weigh_type: weighType,
        first_weight: firstNum,
        ...commonFields,
      });
      onNotify('success', 'تم حفظ الوزنة الأولى — الوزنة معلّقة');
      resetForm();
      await onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveCompleted() {
    if (!settling) {
      if (!canSaveCompleted) {
        onNotify('error', 'رقم السيارة والوزنتان مطلوبان');
        return;
      }
      setSaving(true);
      try {
        const rec = await api().createDirectCompletedWeight({
          weigh_type: weighType,
          first_weight: firstNum,
          second_weight: secondNum,
          ...commonFields,
        });
        onNotify('success', `تم حفظ وزنة ${rec.ticket_no}`);
        onPrintRecord(rec, copies);
        resetForm();
        await onDataChanged();
      } catch (err) {
        onNotify('error', err instanceof Error ? err.message : String(err));
      } finally {
        setSaving(false);
      }
      return;
    }

    // Settling flow: complete the pending record.
    if (Number.isNaN(secondNum)) {
      onNotify('error', 'أدخل الوزنة الثانية');
      return;
    }
    setSaving(true);
    try {
      const rec = await api().completeWeight(settlingRecord!.id, {
        second_weight: secondNum,
        units_count: units.trim() ? Number(units) : null,
        customer_supplier: customer.trim() || undefined,
        fee_amount: fee.trim() ? Number(fee) : undefined,
        notes: notes.trim() || undefined,
      });
      onNotify('success', `تم تصفية وزنة ${rec.ticket_no}`);
      onPrintRecord(rec, copies);
      resetForm();
      await onDataChanged();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  function resetForm() {
    setPlate('');
    setTrailer('');
    setDriverName('');
    setDriverPhone('');
    setCategoryId(null);
    setUnits('');
    setSupervisorId(null);
    setCustomer('');
    setFee('');
    setNotes('');
    setFirstWeight('');
    setSecondWeight('');
    setShowQuickCat(false);
    setQuickCatName('');
    plateRef.current?.focus();
  }

  // Keyboard shortcuts: F2 partial, F4 / Ctrl+P completed.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'F2' && !settling) {
        e.preventDefault();
        void handleSavePartial();
      } else if (e.key === 'F4' || (e.ctrlKey && e.key.toLowerCase() === 'p')) {
        e.preventDefault();
        void handleSaveCompleted();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // re-bind each render so closures stay fresh

  async function handleQuickCategory() {
    const name = quickCatName.trim();
    if (!name) return;
    try {
      const cat = await api().createCategory(name);
      onCategoryAdded(cat);
      setCategoryId(cat.id);
      setQuickCatName('');
      setShowQuickCat(false);
      onNotify('success', `تم إضافة التصنيف: ${cat.name}`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : String(err));
    }
  }

  const quickPending = useMemo(
    () => pendingRecords.slice(0, 3),
    [pendingRecords],
  );

  void tick; // elapsed strings re-render via pendingRecords updates

  return (
    <div dir="rtl" className="space-y-4">
      {/* Settling banner */}
      {settling && settlingRecord && (
        <div className="flex items-center justify-between rounded-xl border border-[#B45309]/40 bg-[#FEF3C7] px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#B45309]">
            <Scale className="h-5 w-5" />
            <span>
              جاري تصفية وزنة معلّقة: #{settlingRecord.ticket_no} —{' '}
              {settlingRecord.plate_number}
            </span>
          </div>
          <button
            onClick={onCancelSettling}
            className="flex items-center gap-1 rounded-lg border border-[#B45309]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#B45309] hover:bg-[#B45309]/10"
          >
            <X className="h-4 w-4" />
            إلغاء التصفية
          </button>
        </div>
      )}

      {/* Top controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#C1C7CE] bg-white p-1">
          {(['internal', 'external'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setWeighType(t)}
              className={
                'rounded-lg px-4 py-2 text-sm font-semibold transition ' +
                (weighType === t
                  ? 'bg-[#00354D] text-white'
                  : 'text-[#0F4C6B] hover:bg-[#F8F9FF]')
              }
            >
              {t === 'internal' ? 'وزنة داخلية' : 'وزنة خارجية (بأجرة)'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="rounded-full border border-[#C1C7CE] bg-[#0F4C6B]/5 px-3 py-1 text-xs font-semibold text-[#0F4C6B]">
            {directionLabel(settlingRecord?.direction ?? null)}
          </span>
          <span className="rounded-full bg-[#00354D] px-3 py-1 text-xs font-bold text-white">
            التذكرة القادمة: {ticketPreview(settings)}
          </span>
        </div>
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Right: form */}
        <div className="rounded-2xl border border-[#C1C7CE] bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2 text-sm font-bold text-[#00354D]">
            <Truck className="h-5 w-5" />
            بيانات السيارة والسائق
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>رقم السيارة *</label>
              <input
                ref={plateRef}
                className={inputCls}
                value={plate}
                onChange={(e) => setPlate(e.target.value)}
                placeholder="مثال: 12345 أ"
                disabled={settling}
              />
            </div>
            <div>
              <label className={labelCls}>رقم المقطورة (اختياري)</label>
              <input
                className={inputCls}
                value={trailer}
                onChange={(e) => setTrailer(e.target.value)}
                disabled={settling}
              />
            </div>
            <div>
              <label className={labelCls}>اسم السائق</label>
              <input
                className={inputCls}
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                disabled={settling}
              />
            </div>
            <div>
              <label className={labelCls}>رقم تليفون السائق</label>
              <input
                className={inputCls}
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                dir="ltr"
                disabled={settling}
              />
            </div>

            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <label className={labelCls}>نوع الحمولة (التصنيف)</label>
                <button
                  onClick={() => setShowQuickCat((v) => !v)}
                  className="flex items-center gap-1 text-xs font-semibold text-[#006C46] hover:underline"
                  type="button"
                >
                  <Plus className="h-3.5 w-3.5" />
                  تصنيف سريع
                </button>
              </div>
              <select
                className={inputCls}
                value={categoryId ?? ''}
                onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : null)}
                disabled={settling}
              >
                <option value="">— بدون تصنيف —</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {showQuickCat && (
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-[#C1C7CE] bg-[#F8F9FF] p-2">
                  <input
                    className={inputCls}
                    value={quickCatName}
                    onChange={(e) => setQuickCatName(e.target.value)}
                    placeholder="اسم التصنيف الجديد"
                    onKeyDown={(e) => e.key === 'Enter' && void handleQuickCategory()}
                  />
                  <button
                    onClick={() => void handleQuickCategory()}
                    className="rounded-lg bg-[#006C46] px-3 py-2 text-xs font-semibold text-white hover:bg-[#006C46]/90"
                  >
                    إضافة
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className={labelCls}>عدد الوحدات (إن وجد)</label>
              <input
                className={inputCls}
                value={units}
                onChange={(e) => setUnits(e.target.value)}
                inputMode="numeric"
                disabled={settling}
              />
            </div>
            <div>
              <label className={labelCls}>المشرف المسؤول</label>
              <select
                className={inputCls}
                value={supervisorId ?? ''}
                onChange={(e) =>
                  setSupervisorId(e.target.value ? Number(e.target.value) : null)
                }
                disabled={settling}
              >
                <option value="">— بدون مشرف —</option>
                {supervisors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {weighType === 'external' && (
              <>
                <div>
                  <label className={labelCls}>العميل / المورد</label>
                  <input
                    className={inputCls}
                    value={customer}
                    onChange={(e) => setCustomer(e.target.value)}
                    disabled={settling}
                  />
                </div>
                <div>
                  <label className={labelCls}>أجرة الميزان (ج.م)</label>
                  <input
                    className={inputCls}
                    value={fee}
                    onChange={(e) => setFee(e.target.value)}
                    inputMode="decimal"
                    disabled={settling}
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label className={labelCls}>ملاحظات</label>
              <textarea
                className={inputCls}
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={settling}
              />
            </div>
          </div>
        </div>

        {/* Left: digital weight console */}
        <div className="rounded-2xl border border-[#C1C7CE] bg-[#0F4C6B] p-5 text-white lg:col-span-5">
          <div className="mb-4 flex items-center gap-2 text-sm font-bold">
            <Scale className="h-5 w-5" />
            كونسولة الوزن
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#D8FBE6]">
                الوزنة الأولى (كجم) *
              </label>
              <input
                className="w-full rounded-lg border border-white/20 bg-[#00354D] px-3 py-3 text-left text-lg font-bold text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#D8FBE6]/40 disabled:opacity-50"
                value={firstWeight}
                onChange={(e) => setFirstWeight(e.target.value)}
                inputMode="decimal"
                dir="ltr"
                placeholder="0"
                disabled={settling}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#D8FBE6]">
                الوزنة الثانية (كجم)
              </label>
              <input
                ref={secondWeightRef}
                className="w-full rounded-lg border border-white/20 bg-[#00354D] px-3 py-3 text-left text-lg font-bold text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#D8FBE6]/40"
                value={secondWeight}
                onChange={(e) => setSecondWeight(e.target.value)}
                inputMode="decimal"
                dir="ltr"
                placeholder="0"
              />
            </div>
          </div>

          {/* Net weight readout */}
          <div className="mt-5 rounded-xl bg-[#006C46] px-4 py-5 text-center">
            <div className="text-xs font-semibold text-[#D8FBE6]">
              {netIsNegative ? 'الفرق (خارج عن المنطقي)' : 'الوزن الصافي'}
            </div>
            <div className="mt-1 text-4xl font-black tracking-wide text-white">
              {netKg === null ? '—' : formatKg(absNetKg)}
              <span className="mr-2 text-lg font-bold text-[#D8FBE6]">كجم</span>
            </div>
            <div className="mt-1 text-sm font-semibold text-[#D8FBE6]">
              {netKg === null ? '—' : formatTons(absNetKg)} طن
            </div>
          </div>

          {/* Quick copies selector */}
          <div className="mt-5">
            <div className="mb-1 text-xs font-semibold text-[#D8FBE6]">نسخ الطباعة</div>
            <div className="inline-flex rounded-lg border border-white/20 bg-[#00354D] p-1">
              {([1, 2, 3] as const).map((n) => (
                <button
                  key={n}
                  onClick={() => setCopies(n)}
                  className={
                    'rounded-md px-3 py-1.5 text-xs font-semibold transition ' +
                    (copies === n ? 'bg-[#D8FBE6] text-[#00354D]' : 'text-white hover:bg-white/10')
                  }
                >
                  {n === 1 ? '1' : n === 2 ? '2' : '3'}
                </button>
              ))}
            </div>
            <span className="mr-3 text-xs text-[#D8FBE6]">
              {copies === 1 ? 'ورقة A4 واحدة' : `${copies} أوراق A4`}
            </span>
          </div>

          {/* Primary actions */}
          <div className="mt-5 space-y-3">
            <button
              onClick={() => void handleSaveCompleted()}
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#006C46] px-4 py-3 text-sm font-bold text-white hover:bg-[#006C46]/90 disabled:opacity-60"
            >
              <Printer className="h-5 w-5" />
              {settling ? 'اعتماد التصفية وحفظ وطباعة (F4)' : 'اعتماد التصفية وحفظ وطباعة (F4)'}
            </button>
            {!settling && (
              <button
                onClick={() => void handleSavePartial()}
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#B45309] px-4 py-3 text-sm font-bold text-white hover:bg-[#B45309]/90 disabled:opacity-60"
              >
                <Save className="h-5 w-5" />
                حفظ كوزنة أولى فقط (F2)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Quick pending strip */}
      <div className="rounded-2xl border border-[#C1C7CE] bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-[#00354D]">
            <ClipboardList className="h-5 w-5" />
            وزنيات معلّقة
          </div>
          <button
            onClick={onGoPending}
            className="text-xs font-semibold text-[#006C46] hover:underline"
          >
            عرض كل المعلّقة ←
          </button>
        </div>

        {quickPending.length === 0 ? (
          <div className="py-3 text-center text-sm text-[#717784]">
            لا توجد وزنيات معلّقة حالياً
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {quickPending.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-xl border border-[#B45309]/30 bg-[#FEF3C7] px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-xs font-bold text-[#B45309]">
                    <Tag className="h-3.5 w-3.5" />
                    {r.ticket_no} — {r.plate_number}
                  </div>
                  <div className="mt-0.5 text-xs text-[#7A4A0B]">
                    أولى: {formatKg(r.first_weight)} كجم
                  </div>
                </div>
                <button
                  onClick={() => onStartSettle(r)}
                  className="shrink-0 rounded-lg bg-[#B45309] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#B45309]/90"
                >
                  تصفية
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}