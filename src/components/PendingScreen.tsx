import { useEffect, useMemo, useState } from 'react';
import { Search, Scale, Truck } from 'lucide-react';
import type { WeightRecord } from '../shared/types';
import { formatElapsed, formatKg, weighTypeLabel } from '../utils/format';

interface PendingScreenProps {
  records: WeightRecord[];
  onSettle: (record: WeightRecord) => void;
}

export default function PendingScreen({ records, onSettle }: PendingScreenProps) {
  const [search, setSearch] = useState('');
  const [tick, setTick] = useState(0);

  // Re-render periodically so elapsed durations stay live.
  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.plate_number.toLowerCase().includes(q) ||
        r.driver_name.toLowerCase().includes(q) ||
        r.ticket_no.toLowerCase().includes(q),
    );
  }, [records, search]);

  void tick;

  return (
    <div dir="rtl" className="space-y-4">
      <div className="relative">
        <Search className="absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[#717784]" />
        <input
          className="w-full rounded-xl border border-[#C1C7CE] bg-white py-3 pr-11 pl-4 text-sm text-[#0F4C6B] placeholder:text-[#717784] focus:outline-none focus:ring-2 focus:ring-[#00354D]/30"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ابحث برقم السيارة أو السائق أو رقم التذكرة..."
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#C1C7CE] bg-white py-12 text-center text-sm text-[#717784]">
          {records.length === 0
            ? 'لا توجد وزنيات معلّقة حالياً'
            : 'لا توجد نتائج مطابقة للبحث'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="flex flex-col rounded-2xl border border-[#C1C7CE] bg-white p-4"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-sm font-bold text-[#00354D]">
                    {r.ticket_no}
                  </div>
                  <div className="mt-1 flex items-center gap-1 text-sm font-semibold text-[#0F4C6B]">
                    <Truck className="h-4 w-4" />
                    {r.plate_number}
                    {r.trailer_number && (
                      <span className="text-xs text-[#717784]">
                        / مقطورة {r.trailer_number}
                      </span>
                    )}
                  </div>
                </div>
                <span
                  className={
                    'rounded-full px-2.5 py-1 text-xs font-bold ' +
                    (r.weigh_type === 'internal'
                      ? 'bg-[#00354D]/10 text-[#00354D]'
                      : 'bg-[#006C46]/10 text-[#006C46]')
                  }
                >
                  {weighTypeLabel(r.weigh_type)}
                </span>
              </div>

              <div className="mt-3 space-y-1 text-xs text-[#0F4C6B]">
                {r.driver_name && <div>السائق: {r.driver_name}</div>}
                {r.category_name && <div>التصنيف: {r.category_name}</div>}
                {r.supervisor_name && <div>المشرف: {r.supervisor_name}</div>}
                <div className="text-[#717784]">
                  {formatElapsed(r.first_weight_at)}
                </div>
              </div>

              <div className="mt-3 rounded-xl bg-[#FEF3C7] px-3 py-2">
                <div className="text-xs font-semibold text-[#B45309]">
                  الوزنة الأولى
                </div>
                <div className="mt-0.5 text-lg font-black text-[#B45309]">
                  {formatKg(r.first_weight)}
                  <span className="mr-1 text-xs font-bold">كجم</span>
                </div>
              </div>

              <button
                onClick={() => onSettle(r)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#B45309] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#B45309]/90"
              >
                <Scale className="h-4 w-4" />
                تصفية وإدخال الوزنة الثانية
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}