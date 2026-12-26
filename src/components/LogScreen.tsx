import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Download,
  Lock,
  Printer,
  Scale,
  Pencil,
  XCircle,
  FileText,
  Layers,
  Clock,
  Coins,
} from 'lucide-react';
import type {
  Category,
  PrintCopies,
  Supervisor,
  WeighStatus,
  WeighType,
  WeightFilters,
  WeightRecord,
  WeightSummaryStats,
} from '../shared/types';
import {
  formatDateTime,
  formatKg,
  formatTons,
  statusLabel,
  weighTypeLabel,
} from '../utils/format';

type Beskool = {
  listWeighings: (filters?: WeightFilters) => Promise<WeightRecord[]>;
  getWeighingSummary: (filters?: WeightFilters) => Promise<WeightSummaryStats>;
  cancelWeight: (id: number) => Promise<WeightRecord>;
  exportCsv: (filters?: WeightFilters) => Promise<{ ok: boolean; message?: string; path?: string }>;
};

const api = (): Beskool => (window as unknown as { beskool: Beskool }).beskool;

interface LogScreenProps {
  categories: Category[];
  supervisors: Supervisor[];
  adminUnlocked: boolean;
  defaultCopies: PrintCopies;
  onSettle: (record: WeightRecord) => void;
  onPrint: (record: WeightRecord, copies: PrintCopies) => void;
  onEdit: (record: WeightRecord) => void;
  onRequestAdminUnlock: () => void;
  onDataChanged: () => Promise<void>;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

const inputCls =
  'rounded-lg border border-[#C1C7CE] bg-white px-3 py-2 text-sm text-[#0F4C6B] ' +
  'placeholder:text-[#717784] focus:outline-none focus:ring-2 focus:ring-[#00354D]/30';

export default function LogScreen({
  categories,
  supervisors,
  adminUnlocked,
  defaultCopies,
  onSettle,
  onPrint,
  onEdit,
  onRequestAdminUnlock,
  onDataChanged,
  onNotify,
}: LogScreenProps) {
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [type, setType] = useState<WeighType | 'all'>('all');
  const [status, setStatus] = useState<WeighStatus | 'all'>('all');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [supervisorId, setSupervisorId] = useState<number | null>(null);
  const [records, setRecords] = useState<WeightRecord[]>([]);
  const [stats, setStats] = useState<WeightSummaryStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const filters: WeightFilters = useMemo(() => {
    const f: WeightFilters = {};
    if (search.trim()) f.search = search.trim();
    if (dateFrom) f.date_from = dateFrom;
    if (dateTo) f.date_to = dateTo;
    if (type !== 'all') f.weigh_type = type;
    if (status !== 'all') f.status = status;
    if (categoryId !== null) f.category_id = categoryId;
    if (supervisorId !== null) f.supervisor_id = supervisorId;
    return f;
  }, [search, dateFrom, dateTo, type, status, categoryId, supervisorId]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, summary] = await Promise.all([
        api().listWeighings(filters),
        api().getWeighingSummary(filters),
      ]);
      setRecords(list);
      setStats(summary);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [filters]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCancel(record: WeightRecord) {
    if (!window.confirm(`هل تريد فعلاً إلغاء وزنة ${record.ticket_no} (${record.plate_number})؟`)) {
      return;
    }
    try {
      await api().cancelWeight(record.id);
      onNotify('success', `تم إلغاء وزنة ${record.ticket_no}`);
      await onDataChanged();
      await load();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : String(err));
    }
  }

  async function handleExport() {
    setExporting(true);
    try {
      const res = await api().exportCsv(filters);
      if (res.ok) {
        onNotify('success', res.message || 'تم التصدير بنجاح');
      } else {
        onNotify('error', res.message || 'فشل التصدير');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : String(err));
    } finally {
      setExporting(false);
    }
  }

  const kpiCards = [
    {
      icon: <FileText className="h-5 w-5" />,
      label: 'إجمالي الوزنات',
      value: stats ? String(stats.total_records) : '—',
      color: '#00354D',
    },
    {
      icon: <Layers className="h-5 w-5" />,
      label: 'إجمالي الصافي المكتمل (طن)',
      value: stats ? formatTons(stats.total_net_weight) : '—',
      color: '#006C46',
    },
    {
      icon: <Clock className="h-5 w-5" />,
      label: 'وزنات معلّقة حالياً',
      value: stats ? String(stats.partial_count) : '—',
      color: '#B45309',
    },
    {
      icon: <Coins className="h-5 w-5" />,
      label: 'إجمالي أجرة الخارجي (ج.م)',
      value: stats ? formatKg(stats.total_fees) : '—',
      color: '#0F4C6B',
    },
  ];

  return (
    <div dir="rtl" className="space-y-4">
      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpiCards.map((k) => (
          <div key={k.label} className="rounded-2xl border border-[#C1C7CE] bg-white p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#717784]">
              <span style={{ color: k.color }}>{k.icon}</span>
              {k.label}
            </div>
            <div className="mt-2 text-2xl font-black" style={{ color: k.color }}>
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filters bar */}
      <div className="rounded-2xl border border-[#C1C7CE] bg-white p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#717784]" />
            <input
              className={inputCls + ' w-full pr-9'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث: سيارة / سائق / تذكرة..."
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F4C6B]">من تاريخ</label>
            <input type="date" className={inputCls} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F4C6B]">إلى تاريخ</label>
            <input type="date" className={inputCls} value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F4C6B]">النوع</label>
            <select className={inputCls} value={type} onChange={(e) => setType(e.target.value as WeighType | 'all')}>
              <option value="all">الكل</option>
              <option value="internal">داخلية</option>
              <option value="external">خارجية</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F4C6B]">الحالة</label>
            <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as WeighStatus | 'all')}>
              <option value="all">الكل</option>
              <option value="partial">معلّقة</option>
              <option value="completed">مكتملة</option>
              <option value="cancelled">ملغاة</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F4C6B]">التصنيف</label>
            <select
              className={inputCls}
              value={categoryId ?? ''}
              onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">الكل</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#0F4C6B]">المشرف</label>
            <select
              className={inputCls}
              value={supervisorId ?? ''}
              onChange={(e) => setSupervisorId(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">الكل</option>
              {supervisors.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <button
            onClick={() => void handleExport()}
            disabled={exporting}
            className="flex items-center gap-2 rounded-lg bg-[#00354D] px-4 py-2 text-sm font-bold text-white hover:bg-[#00354D]/90 disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            {exporting ? 'جاري التصدير...' : 'تصدير CSV / Excel'}
          </button>
        </div>
      </div>

      {/* Records table */}
      <div className="overflow-x-auto rounded-2xl border border-[#C1C7CE] bg-white">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="border-b border-[#C1C7CE] bg-[#F8F9FF] text-right text-xs font-bold text-[#0F4C6B]">
              <th className="px-4 py-3">التذكرة</th>
              <th className="px-4 py-3">السيارة</th>
              <th className="px-4 py-3">النوع</th>
              <th className="px-4 py-3">التصنيف</th>
              <th className="px-4 py-3">الوزن الأول</th>
              <th className="px-4 py-3">الوزن الثاني</th>
              <th className="px-4 py-3">الصافي (كجم)</th>
              <th className="px-4 py-3">الحالة</th>
              <th className="px-4 py-3">التاريخ</th>
              <th className="px-4 py-3">إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-[#717784]">
                  جاري التحميل...
                </td>
              </tr>
            ) : records.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-[#717784]">
                  لا توجد سجلات مطابقة
                </td>
              </tr>
            ) : (
              records.map((r) => (
                <tr key={r.id} className="border-b border-[#C1C7CE]/60 text-right hover:bg-[#F8F9FF]">
                  <td className="px-4 py-3 font-bold text-[#00354D]">{r.ticket_no}</td>
                  <td className="px-4 py-3 font-semibold text-[#0F4C6B]">
                    {r.plate_number}
                    {r.trailer_number && (
                      <span className="mr-1 text-xs text-[#717784]">/{r.trailer_number}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">{weighTypeLabel(r.weigh_type)}</td>
                  <td className="px-4 py-3">{r.category_name || '—'}</td>
                  <td className="px-4 py-3">{formatKg(r.first_weight)}</td>
                  <td className="px-4 py-3">{formatKg(r.second_weight)}</td>
                  <td className="px-4 py-3 font-bold text-[#006C46]">
                    {r.net_weight === null ? '—' : formatKg(r.net_weight)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        'rounded-full px-2.5 py-1 text-xs font-bold ' +
                        (r.status === 'completed'
                          ? 'bg-[#D8FBE6] text-[#006C46]'
                          : r.status === 'partial'
                            ? 'bg-[#FEF3C7] text-[#B45309]'
                            : 'bg-[#BA1A1A]/10 text-[#BA1A1A]')
                      }
                    >
                      {statusLabel(r.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#717784]">
                    {formatDateTime(r.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {r.status === 'completed' && (
                        <button
                          onClick={() => onPrint(r, defaultCopies)}
                          className="flex items-center gap-1 rounded-lg border border-[#C1C7CE] px-2.5 py-1.5 text-xs font-semibold text-[#00354D] hover:bg-[#00354D]/5"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          طباعة
                        </button>
                      )}
                      {r.status === 'partial' && (
                        <button
                          onClick={() => onSettle(r)}
                          className="flex items-center gap-1 rounded-lg bg-[#B45309] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#B45309]/90"
                        >
                          <Scale className="h-3.5 w-3.5" />
                          تصفية
                        </button>
                      )}
                      {r.status !== 'cancelled' && (
                        <>
                          <button
                            onClick={() => (adminUnlocked ? onEdit(r) : onRequestAdminUnlock())}
                            className="flex items-center gap-1 rounded-lg border border-[#C1C7CE] px-2.5 py-1.5 text-xs font-semibold text-[#0F4C6B] hover:bg-[#0F4C6B]/5"
                          >
                            {adminUnlocked ? <Pencil className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                            تعديل
                          </button>
                          <button
                            onClick={() => (adminUnlocked ? void handleCancel(r) : onRequestAdminUnlock())}
                            className="flex items-center gap-1 rounded-lg border border-[#BA1A1A]/30 px-2.5 py-1.5 text-xs font-semibold text-[#BA1A1A] hover:bg-[#BA1A1A]/5"
                          >
                            {adminUnlocked ? <XCircle className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                            إلغاء
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}