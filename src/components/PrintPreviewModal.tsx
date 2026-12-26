import { useState } from 'react';
import { ScaleLogo } from './ScaleLogo';
import {
  copiesLabel,
  directionLabel,
  errorMessage,
  formatDateTime,
  formatKg,
  formatTons,
  statusLabel,
  weighTypeLabel,
} from '../utils/format';
import type { AppSettings, PrintCopies, WeightRecord } from '../shared/types';

interface PrintPreviewModalProps {
  record: WeightRecord;
  settings: AppSettings;
  initialCopies: PrintCopies;
  onClose: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

interface Density {
  copyClass: string;
  headerRow: string;
  titleSize: string;
  infoSize: string;
  cellSize: string;
  weightBoxClass: string;
  gapClass: string;
  noteClass: string;
  signClass: string;
  footerClass: string;
}

const DENSITY: Record<PrintCopies, Density> = {
  1: {
    copyClass: 'p-[10mm]',
    headerRow: 'gap-[4mm]',
    titleSize: 'text-[16pt]',
    infoSize: 'text-[8pt]',
    cellSize: 'text-[8pt]',
    weightBoxClass: 'p-[3mm]',
    gapClass: 'gap-[3mm]',
    noteClass: 'text-[8pt]',
    signClass: 'text-[7.5pt] mt-[8mm]',
    footerClass: 'text-[7pt] mt-[3mm]',
  },
  2: {
    copyClass: 'p-[5mm]',
    headerRow: 'gap-[2.5mm]',
    titleSize: 'text-[12pt]',
    infoSize: 'text-[7pt]',
    cellSize: 'text-[7pt]',
    weightBoxClass: 'p-[2mm]',
    gapClass: 'gap-[2mm]',
    noteClass: 'text-[7pt]',
    signClass: 'text-[6.5pt] mt-[3.5mm]',
    footerClass: 'text-[6pt] mt-[1.5mm]',
  },
  3: {
    copyClass: 'p-[3mm]',
    headerRow: 'gap-[2mm]',
    titleSize: 'text-[10pt]',
    infoSize: 'text-[6pt]',
    cellSize: 'text-[6pt]',
    weightBoxClass: 'p-[1.5mm]',
    gapClass: 'gap-[1.5mm]',
    noteClass: 'text-[6pt]',
    signClass: 'text-[5.5pt] mt-[2mm]',
    footerClass: 'text-[5pt] mt-[1mm]',
  },
};

export function PrintPreviewModal({
  record,
  settings,
  initialCopies,
  onClose,
  onNotify,
}: PrintPreviewModalProps) {
  const [copies, setCopies] = useState<PrintCopies>(initialCopies);
  const [showBadge, setShowBadge] = useState(false);
  const [busy, setBusy] = useState<'pdf' | 'print' | null>(null);

  const d = DENSITY[copies];

  async function run(action: 'pdf' | 'print') {
    setBusy(action);
    try {
      const result =
        action === 'pdf'
          ? await window.beskool.saveReceiptPdf(record.id, copies, showBadge)
          : await window.beskool.printReceipt(record.id, copies, showBadge);
      if (result.ok) {
        onNotify('success', result.message ?? 'تم التنفيذ بنجاح');
        if (action === 'pdf' && result.path) {
          onNotify('success', `تم حفظ الملف: ${result.path}`);
        }
      } else {
        onNotify('error', result.message ?? 'فشل التنفيذ');
      }
    } catch (err) {
      onNotify('error', errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  const isExternal = record.weigh_type === 'external';

  function renderReceiptCopy(index: number) {
    return (
      <div
        key={index}
        className={`print-copy bg-white text-[var(--ink)] flex flex-col ${d.copyClass} ${d.gapClass}`}
      >
        {/* Header: logo + factory info */}
        <div className={`flex items-center ${d.headerRow}`}>
          <ScaleLogo logoDataUrl={settings.logo_data_url} size={copies === 1 ? 'lg' : copies === 2 ? 'md' : 'sm'} />
          <div className="flex-1 min-w-0">
            <div className={`font-bold leading-tight ${d.titleSize}`}>{settings.factory_name}</div>
            {settings.factory_subtitle && (
              <div className={`text-[var(--ink-muted)] ${d.infoSize}`}>{settings.factory_subtitle}</div>
            )}
            <div className={`text-[var(--ink-muted)] ${d.infoSize}`}>
              {[settings.address, settings.phone].filter(Boolean).join(' • ')}
            </div>
            {settings.tax_or_reg_no && (
              <div className={`text-[var(--ink-muted)] ${d.infoSize}`}>
                ضريبي/سجل: <span className="num">{settings.tax_or_reg_no}</span>
              </div>
            )}
          </div>
          <div className="text-right shrink-0">
            <div className={`font-bold ${d.titleSize}`}>إيصال وزنة</div>
            <div className={`${d.infoSize} text-[var(--ink-muted)]`}>
              تذكرة رقم <span className="num font-bold">{record.ticket_no}</span>
            </div>
            <div className={`${d.infoSize} text-[var(--ink-muted)]`}>
              {formatDateTime(record.created_at)}
            </div>
          </div>
        </div>

        {/* Status + direction strip */}
        <div className={`flex items-center justify-between ${d.infoSize} border-y border-dashed border-[var(--surface-border)] py-[1mm]`}>
          <span>
            الحالة: <b>{statusLabel(record.status)}</b>
          </span>
          <span>
            النوع: <b>{weighTypeLabel(record.weigh_type)}</b>
          </span>
          <span>
            الاتجاه: <b>{directionLabel(record.direction)}</b>
          </span>
          <span>
            المشرف: <b>{record.supervisor_name || '—'}</b>
          </span>
        </div>

        {/* 4-col details grid */}
        <div className={`grid grid-cols-4 border border-[var(--surface-border)] ${d.cellSize}`}>
          <DetailCell label="رقم اللوحة" value={record.plate_number} cls={d.cellSize} />
          <DetailCell label="رقم المقطورة" value={record.trailer_number || '—'} cls={d.cellSize} />
          <DetailCell label="الصنف" value={record.category_name || '—'} cls={d.cellSize} />
          <DetailCell label="عدد الوحدات" value={record.units_count !== null ? String(record.units_count) : '—'} cls={d.cellSize} />
          <DetailCell label="السائق" value={record.driver_name || '—'} cls={d.cellSize} />
          <DetailCell label="هاتف السائق" value={record.driver_phone || '—'} cls={d.cellSize} num />
          <DetailCell label="السوبرفايزر" value={record.supervisor_name || '—'} cls={d.cellSize} />
          <DetailCell label="تاريخ الإنشاء" value={formatDateTime(record.created_at)} cls={d.cellSize} />
        </div>

        {/* External customer / fee strip */}
        {isExternal && (
          <div className={`flex items-center justify-between border border-[var(--surface-border)] bg-[var(--surface-low)] px-[2mm] py-[1.5mm] ${d.cellSize}`}>
            <span>
              العميل/المورّد: <b>{record.customer_supplier || '—'}</b>
            </span>
            <span>
              الأجرة: <b className="num">{formatKg(record.fee_amount)}</b>
            </span>
          </div>
        )}

        {/* Weight boxes */}
        <div className={`grid grid-cols-3 ${d.gapClass}`}>
          <WeightBox label="الوزن الأولى (كجم)" kg={formatKg(record.first_weight)} at={record.first_weight_at} cls={d.weightBoxClass} cellSize={d.cellSize} />
          <WeightBox label="الوزن الثانية (كجم)" kg={record.second_weight !== null ? formatKg(record.second_weight) : '—'} at={record.second_weight_at} cls={d.weightBoxClass} cellSize={d.cellSize} />
          <div className={`rounded-md border-2 border-[var(--primary)] bg-[var(--primary-soft)] text-center ${d.weightBoxClass}`}>
            <div className={`font-bold ${d.cellSize}`}>صافي الوزن</div>
            <div className="font-bold text-[var(--primary)] leading-tight">
              <span className="num">{record.net_weight !== null ? formatKg(record.net_weight) : '—'}</span>
              <span className="text-[0.8em]"> كجم</span>
            </div>
            <div className={`${d.cellSize} text-[var(--ink-muted)]`}>
              <span className="num">{record.net_weight !== null ? formatTons(record.net_weight) : '—'}</span> طن
            </div>
          </div>
        </div>

        {/* Notes */}
        {record.notes && (
          <div className={`${d.noteClass} text-[var(--ink-muted)]`}>
            ملاحظات: <span className="text-[var(--ink)]">{record.notes}</span>
          </div>
        )}

        {/* Signatures */}
        <div className={`grid grid-cols-3 ${d.gapClass} ${d.signClass} text-center text-[var(--ink-muted)]`}>
          <SignatureLine label="توقيع السائق" />
          <SignatureLine label="توقيع المشرف" />
          <SignatureLine label="توقيع المستلم" />
        </div>

        {/* Footer note + copy badge */}
        <div className={`${d.footerClass} text-center text-[var(--ink-muted)] mt-auto`}>
          {settings.receipt_footer_note}
          {showBadge && (
            <span className="ml-[2mm] inline-block border border-[var(--surface-border)] rounded px-[1.5mm] py-[0.3mm]">
              نسخة {index + 1} من {copies}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" dir="rtl">
      <div className="flex max-h-full w-full max-w-[820px] flex-col rounded-xl bg-[var(--bg)] shadow-2xl">
        {/* Toolbar */}
        <div className="no-print flex flex-wrap items-center gap-3 border-b border-[var(--surface-border)] bg-[var(--surface)] px-4 py-3 rounded-t-xl">
          <div className="flex items-center gap-1 rounded-lg border border-[var(--surface-border)] overflow-hidden">
            {([1, 2, 3] as PrintCopies[]).map((n) => (
              <button
                key={n}
                onClick={() => setCopies(n)}
                className={`px-3 py-1.5 text-sm font-medium transition-colors ${
                  copies === n
                    ? 'bg-[var(--primary)] text-white'
                    : 'bg-white text-[var(--ink)] hover:bg-[var(--primary-soft)]'
                }`}
              >
                {copiesLabel(n)}
              </button>
            ))}
          </div>

          <span className="rounded-full bg-[var(--primary-soft)] px-3 py-1 text-xs font-semibold text-[var(--primary)]">
            A4 • ورقة واحدة
          </span>

          <label className="flex items-center gap-2 text-sm text-[var(--ink-muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showBadge}
              onChange={(e) => setShowBadge(e.target.checked)}
              className="accent-[var(--primary)]"
            />
            إظهار «نسخة X من Y»
          </label>

          <span className="ms-auto text-sm font-bold">{record.ticket_no}</span>
        </div>

        {/* A4 sheet preview */}
        <div className="flex-1 overflow-y-auto p-5 bg-[var(--surface-low)]">
          <div
            className="print-sheet mx-auto w-full max-w-[210mm] bg-white shadow-lg border border-[var(--surface-border)] flex flex-col"
            style={{ aspectRatio: '210 / 297' }}
          >
            {Array.from({ length: copies }, (_, i) => (
              <div key={i} className="flex flex-col flex-1 min-h-0">
                {i > 0 && (
                  <div className="flex items-center gap-2 px-[5mm] text-[var(--ink-muted)]" style={{ fontSize: '6pt' }}>
                    <span className="flex-1 border-t border-dashed border-[var(--surface-border)]" />
                    <span>✂ قص هنا</span>
                    <span className="flex-1 border-t border-dashed border-[var(--surface-border)]" />
                  </div>
                )}
                {renderReceiptCopy(i)}
              </div>
            ))}
          </div>
        </div>

        {/* Footer actions */}
        <div className="no-print flex items-center gap-2 border-t border-[var(--surface-border)] bg-[var(--surface)] px-4 py-3 rounded-b-xl">
          <button
            onClick={onClose}
            className="rounded-lg border border-[var(--surface-border)] bg-white px-4 py-2 text-sm font-medium hover:bg-[var(--surface-low)]"
          >
            إغلاق
          </button>
          <button
            onClick={() => run('pdf')}
            disabled={busy !== null}
            className="rounded-lg border border-[var(--primary)] bg-white px-4 py-2 text-sm font-medium text-[var(--primary)] hover:bg-[var(--primary-soft)] disabled:opacity-50"
          >
            {busy === 'pdf' ? 'جارٍ الحفظ…' : 'حفظ PDF'}
          </button>
          <button
            onClick={() => run('print')}
            disabled={busy !== null}
            className="ms-auto rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--primary-container)] disabled:opacity-50"
          >
            {busy === 'print' ? 'جارٍ الطباعة…' : 'طباعة على ورقة A4 واحدة'}
          </button>
        </div>
      </div>
    </div>
  );
}

function DetailCell({ label, value, cls, num = false }: { label: string; value: string; cls: string; num?: boolean }) {
  return (
    <div className="border-b border-l border-[var(--surface-border)] px-[1.5mm] py-[1mm] last:border-l-0">
      <div className="text-[var(--ink-muted)]">{label}</div>
      <div className={`font-semibold truncate ${cls} ${num ? 'num' : ''}`}>{value}</div>
    </div>
  );
}

function WeightBox({ label, kg, at, cls, cellSize }: { label: string; kg: string; at: string | null; cls: string; cellSize: string }) {
  return (
    <div className={`rounded-md border border-[var(--surface-border)] bg-[var(--surface-low)] text-center ${cls}`}>
      <div className={`font-bold ${cellSize}`}>{label}</div>
      <div className="font-bold leading-tight">
        <span className="num">{kg}</span>
      </div>
      <div className={`${cellSize} text-[var(--ink-muted)]`}>{formatDateTime(at)}</div>
    </div>
  );
}

function SignatureLine({ label }: { label: string }) {
  return (
    <div>
      <div className="border-t border-[var(--ink-muted)] pt-[1mm]">{label}</div>
    </div>
  );
}