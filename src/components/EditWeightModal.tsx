import { useMemo, useState } from 'react';
import { Pencil, X } from 'lucide-react';
import type {
  Category,
  Supervisor,
  UpdateWeightInput,
  WeighType,
  WeightRecord,
} from '../shared/types';
import { formatKg, formatTons } from '../utils/format';

type Beskool = {
  updateWeight: (id: number, input: UpdateWeightInput) => Promise<WeightRecord>;
};

const api = (): Beskool => (window as unknown as { beskool: Beskool }).beskool;

interface EditWeightModalProps {
  record: WeightRecord;
  categories: Category[];
  supervisors: Supervisor[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

const inputCls =
  'w-full rounded-lg border border-[#C1C7CE] bg-white px-3 py-2 text-sm text-[#0F4C6B] ' +
  'placeholder:text-[#717784] focus:outline-none focus:ring-2 focus:ring-[#00354D]/30';

const labelCls = 'mb-1 block text-xs font-semibold text-[#0F4C6B]';

export default function EditWeightModal({
  record,
  categories,
  supervisors,
  onClose,
  onSaved,
  onNotify,
}: EditWeightModalProps) {
  const [weighType, setWeighType] = useState<WeighType>(record.weigh_type);
  const [plate, setPlate] = useState(record.plate_number);
  const [trailer, setTrailer] = useState(record.trailer_number || '');
  const [driverName, setDriverName] = useState(record.driver_name || '');
  const [driverPhone, setDriverPhone] = useState(record.driver_phone || '');
  const [categoryId, setCategoryId] = useState<number | null>(record.category_id);
  const [units, setUnits] = useState(record.units_count ? String(record.units_count) : '');
  const [customer, setCustomer] = useState(record.customer_supplier || '');
  const [fee, setFee] = useState(record.fee_amount ? String(record.fee_amount) : '');
  const [supervisorId, setSupervisorId] = useState<number | null>(record.supervisor_id);
  const [firstWeight, setFirstWeight] = useState(
    record.first_weight ? String(record.first_weight) : '',
  );
  const [secondWeight, setSecondWeight] = useState(
    record.second_weight !== null && record.second_weight !== undefined
      ? String(record.second_weight)
      : '',
  );
  const [notes, setNotes] = useState(record.notes || '');
  const [saving, setSaving] = useState(false);

  const netPreview = useMemo(() => {
    const a = parseFloat(firstWeight);
    const b = parseFloat(secondWeight);
    if (Number.isNaN(a) || Number.isNaN(b)) return null;
    return a - b;
  }, [firstWeight, secondWeight]);

  async function handleSave() {
    const firstNum = parseFloat(firstWeight);
    const secondNum = parseFloat(secondWeight);
    if (!plate.trim()) {
      onNotify('error', 'رقم السيارة مطلوب');
      return;
    }
    if (Number.isNaN(firstNum)) {
      onNotify('error', 'الوزنة الأولى غير صالحة');
      return;
    }
    setSaving(true);
    try {
      await api().updateWeight(record.id, {
        weigh_type: weighType,
        plate_number: plate.trim(),
        trailer_number: trailer.trim(),
        driver_name: driverName.trim(),
        driver_phone: driverPhone.trim(),
        category_id: categoryId,
        units_count: units.trim() ? Number(units) : null,
        customer_supplier: customer.trim(),
        fee_amount: fee.trim() ? Number(fee) : 0,
        supervisor_id: supervisorId,
        first_weight: firstNum,
        second_weight: Number.isNaN(secondNum) ? null : secondNum,
        notes: notes.trim(),
      });
      onNotify('success', `تم حفظ التعديلات على وزنة ${record.ticket_no}`);
      await onSaved();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#00354D]/50 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-[#00354D]">
            <Pencil className="h-5 w-5" />
            تعديل وزنة {record.ticket_no}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-[#C1C7CE] p-2 text-[#0F4C6B] hover:bg-[#F8F9FF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>نوع الزنة</label>
            <select
              className={inputCls}
              value={weighType}
              onChange={(e) => setWeighType(e.target.value as WeighType)}
            >
              <option value="internal">داخلية</option>
              <option value="external">خارجية (بأجرة)</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>رقم السيارة *</label>
            <input className={inputCls} value={plate} onChange={(e) => setPlate(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>رقم المقطورة</label>
            <input className={inputCls} value={trailer} onChange={(e) => setTrailer(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>اسم السائق</label>
            <input className={inputCls} value={driverName} onChange={(e) => setDriverName(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>رقم تليفون السائق</label>
            <input
              className={inputCls}
              value={driverPhone}
              onChange={(e) => setDriverPhone(e.target.value)}
              dir="ltr"
            />
          </div>
          <div>
            <label className={labelCls}>نوع الحمولة (التصنيف)</label>
            <select
              className={inputCls}
              value={categoryId ?? ''}
              onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">— بدون تصنيف —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>عدد الوحدات</label>
            <input
              className={inputCls}
              value={units}
              onChange={(e) => setUnits(e.target.value)}
              inputMode="numeric"
            />
          </div>
          <div>
            <label className={labelCls}>المشرف المسؤول</label>
            <select
              className={inputCls}
              value={supervisorId ?? ''}
              onChange={(e) => setSupervisorId(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">— بدون مشرف —</option>
              {supervisors.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          {weighType === 'external' && (
            <>
              <div>
                <label className={labelCls}>العميل / المورد</label>
                <input className={inputCls} value={customer} onChange={(e) => setCustomer(e.target.value)} />
              </div>
              <div>
                <label className={labelCls}>أجرة الميزان (ج.م)</label>
                <input
                  className={inputCls}
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  inputMode="decimal"
                />
              </div>
            </>
          )}

          <div>
            <label className={labelCls}>الوزنة الأولى (كجم)</label>
            <input
              className={inputCls}
              value={firstWeight}
              onChange={(e) => setFirstWeight(e.target.value)}
              inputMode="decimal"
              dir="ltr"
            />
          </div>
          <div>
            <label className={labelCls}>الوزنة الثانية (كجم)</label>
            <input
              className={inputCls}
              value={secondWeight}
              onChange={(e) => setSecondWeight(e.target.value)}
              inputMode="decimal"
              dir="ltr"
            />
          </div>

          <div className="sm:col-span-2">
            <label className={labelCls}>ملاحظات</label>
            <textarea
              className={inputCls}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        {/* Live net weight preview */}
        <div className="mt-4 rounded-xl bg-[#D8FBE6] px-4 py-3 text-center">
          <span className="text-xs font-semibold text-[#006C46]">الوزن الصافي بعد التعديل:</span>
          <span className="mr-2 text-lg font-black text-[#006C46]">
            {netPreview === null ? '—' : `${formatKg(netPreview)} كجم (${formatTons(netPreview)} طن)`}
          </span>
        </div>

        <div className="mt-5 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="rounded-xl border border-[#C1C7CE] px-4 py-2.5 text-sm font-semibold text-[#0F4C6B] hover:bg-[#F8F9FF]"
          >
            إلغاء
          </button>
          <button
            onClick={() => void handleSave()}
            disabled={saving}
            className="rounded-xl bg-[#00354D] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#00354D]/90 disabled:opacity-60"
          >
            {saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}
          </button>
        </div>
      </div>
    </div>
  );
}