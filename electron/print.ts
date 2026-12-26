// Receipt rendering + printing/PDF-export via hidden Electron BrowserWindow.
import { BrowserWindow, app, dialog } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { escapeHtml } from './security';
import type {
  ActionResult,
  AppSettings,
  PrintCopies,
  WeightRecord,
} from '../src/shared/types';

const fmtKg = (n: number): string =>
  `${n.toLocaleString('en-US', { maximumFractionDigits: 3 })} كجم`;
const fmtTons = (n: number): string => `${(n / 1000).toFixed(3)} طن`;

function fmtDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = d.toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const time = d.toLocaleTimeString('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return `${date} — ${time}`;
}

const directionLabel = (record: WeightRecord): string =>
  record.direction === null ? '—' : record.direction === 'inbound' ? 'وارد' : 'صادر';

const weighTypeLabel = (record: WeightRecord): string =>
  record.weigh_type === 'internal' ? 'داخلي' : 'خارجي';

function logoMarkup(settings: AppSettings): string {
  const logo = settings.logo_data_url;
  if (logo && logo.startsWith('data:image/')) {
    return `<img class="logo" src="${escapeHtml(logo)}" alt="شعار المصنع" />`;
  }
  // Crisp inline SVG scale emblem fallback.
  return `<svg class="logo" viewBox="0 0 64 64" width="52" height="52" aria-hidden="true">
    <rect x="6" y="54" width="52" height="6" rx="2" fill="#0D1C2E"/>
    <rect x="29" y="10" width="6" height="44" rx="2" fill="#0D1C2E"/>
    <rect x="10" y="10" width="44" height="5" rx="2.5" fill="#0D1C2E"/>
    <path d="M14 16 L4 38 h20 Z" fill="none" stroke="#006C46" stroke-width="3" stroke-linejoin="round"/>
    <path d="M50 16 L40 38 h20 Z" fill="none" stroke="#D8FBE6" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="32" cy="8" r="4" fill="#006C46"/>
  </svg>`;
}

function detailRow(label: string, value: string): string {
  return `<div class="cell"><span class="lbl">${escapeHtml(label)}</span><span class="val">${escapeHtml(value)}</span></div>`;
}

function buildTicketCopyHtml(
  record: WeightRecord,
  settings: AppSettings,
  copies: PrintCopies,
  copyIndex: number,
  showCopyBadge: boolean,
): string {
  const modeClass =
    copies === 1 ? 'mode-1' : copies === 2 ? 'mode-2' : 'mode-3';

  const badge =
    showCopyBadge && copies > 1
      ? `<span class="copy-badge">نسخة ${copyIndex} من ${copies}</span>`
      : '';

  const externalStrip =
    record.weigh_type === 'external'
      ? `<div class="fee-strip">
           <span><b>العميل / المورد:</b> ${escapeHtml(record.customer_supplier || '—')}</span>
           <span><b>أجرة الميزان (ج.م):</b> ${escapeHtml(record.fee_amount.toFixed(2))}</span>
         </div>`
      : '';

  const trailer = record.trailer_number ? ` — مقطورة ${record.trailer_number}` : '';
  const driver = record.driver_phone
    ? `${record.driver_name || '—'} (${record.driver_phone})`
    : record.driver_name || '—';

  const netKg = record.net_weight;
  const netHtml =
    netKg === null
      ? '<div class="w-val">—</div><div class="w-unit">بانتظار الوزن الثاني</div>'
      : `<div class="w-val">${escapeHtml(fmtKg(netKg))}</div><div class="w-unit">${escapeHtml(fmtTons(netKg))}</div>`;

  return `<section class="ticket-copy ${modeClass}">
    <header class="head">
      ${logoMarkup(settings)}
      <div class="head-text">
        <h1>${escapeHtml(settings.factory_name)}</h1>
        ${settings.factory_subtitle ? `<div class="sub">${escapeHtml(settings.factory_subtitle)}</div>` : ''}
        <div class="meta">
          ${settings.address ? `<span>${escapeHtml(settings.address)}</span>` : ''}
          ${settings.phone ? `<span>هاتف: ${escapeHtml(settings.phone)}</span>` : ''}
          ${settings.tax_or_reg_no ? `<span>سجل ضريبي: ${escapeHtml(settings.tax_or_reg_no)}</span>` : ''}
        </div>
      </div>
      <div class="head-side">
        ${badge}
        <h2>وصل وزنة بيسكول (${weighTypeLabel(record)})</h2>
      </div>
    </header>

    <div class="grid">
      ${detailRow('رقم الوصل', record.ticket_no)}
      ${detailRow('التاريخ والوقت', fmtDateTime(record.created_at))}
      ${detailRow('الاتجاه', directionLabel(record))}
      ${detailRow('السيارة', `${record.plate_number}${trailer}`)}
      ${detailRow('السائق', driver)}
      ${detailRow('نوع الحمولة', record.category_name || '—')}
      ${detailRow('عدد الوحدات', record.units_count === null ? '—' : String(record.units_count))}
      ${detailRow('المشرف', record.supervisor_name || '—')}
    </div>

    ${externalStrip}

    <div class="weights">
      <div class="w-box">
        <div class="w-lbl">الوزن الأول</div>
        <div class="w-val">${escapeHtml(fmtKg(record.first_weight))}</div>
        <div class="w-unit">${escapeHtml(fmtDateTime(record.first_weight_at))}</div>
      </div>
      <div class="w-box">
        <div class="w-lbl">الوزن الثاني</div>
        <div class="w-val">${record.second_weight === null ? '—' : escapeHtml(fmtKg(record.second_weight))}</div>
        <div class="w-unit">${escapeHtml(fmtDateTime(record.second_weight_at))}</div>
      </div>
      <div class="w-box net">
        <div class="w-lbl">الوزن الصافي</div>
        ${netHtml}
      </div>
    </div>

    ${record.notes ? `<div class="notes"><b>ملاحظات:</b> ${escapeHtml(record.notes)}</div>` : ''}

    <div class="signs">
      <div class="sign"><span class="sign-line"></span>توقيع عامل الميزان</div>
      <div class="sign"><span class="sign-line"></span>توقيع المشرف</div>
      <div class="sign"><span class="sign-line"></span>توقيع السائق / المستلم</div>
    </div>

    ${settings.receipt_footer_note ? `<footer class="foot">${escapeHtml(settings.receipt_footer_note)}</footer>` : ''}
  </section>`;
}

export function buildReceiptPrintHtml(
  record: WeightRecord,
  settings: AppSettings,
  copies: PrintCopies,
  showCopyBadge: boolean,
): string {
  const cutLine = '<div class="cut-line"><span>✂ قص هنا</span></div>';
  const sections: string[] = [];
  for (let i = 0; i < copies; i++) {
    if (i > 0) sections.push(cutLine);
    sections.push(buildTicketCopyHtml(record, settings, copies, i + 1, showCopyBadge));
  }

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(record.ticket_no)} — وصل وزنة</title>
<style>
  @page { size: A4 portrait; margin: 6mm; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; background: #fff; color: #0D1C2E;
    font-family: "IBM Plex Sans Arabic", "Cairo", "Noto Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif;
  }
  .a4-sheet {
    width: 198mm; height: 285mm;
    display: flex; flex-direction: column; overflow: hidden;
    box-sizing: border-box;
  }
  .cut-line {
    display: flex; align-items: center; gap: 6px;
    margin: 2.5mm 0; color: #64748B; font-size: 9px; flex: 0 0 auto;
  }
  .cut-line::before, .cut-line::after {
    content: ''; flex: 1 1 0; border-top: 1px dashed #94A3B8;
  }
  .ticket-copy {
    display: flex; flex-direction: column;
    border: 1px solid #CBD5E1; border-radius: 3mm;
  }
  .ticket-copy.mode-1 { flex: 0 0 auto; padding: 8mm; gap: 5mm; }
  .ticket-copy.mode-2 { flex: 1 1 0; padding: 5mm 6mm; gap: 2.5mm; overflow: hidden; }
  .ticket-copy.mode-3 { flex: 1 1 0; padding: 3mm 4.5mm; gap: 1.5mm; overflow: hidden; }

  .head { display: flex; align-items: center; gap: 4mm; }
  .logo { width: 14mm; height: 14mm; flex: 0 0 auto; object-fit: contain; }
  .head-text { flex: 1 1 0; min-width: 0; }
  .head-text h1 { font-size: 14px; margin: 0; line-height: 1.3; }
  .head-text .sub { font-size: 10px; color: #334155; }
  .head-text .meta { font-size: 9px; color: #64748B; display: flex; flex-wrap: wrap; gap: 3mm; margin-top: 1mm; }
  .head-side { flex: 0 0 auto; text-align: left; display: flex; flex-direction: column; align-items: flex-end; gap: 1.5mm; }
  .head-side h2 { font-size: 12px; margin: 0; border: 1.5px solid #0D1C2E; border-radius: 2mm; padding: 1.5mm 3mm; }
  .copy-badge {
    font-size: 9px; font-weight: 700; color: #006C46;
    background: #D8FBE6; border: 1px solid #006C46; border-radius: 999px; padding: 0.5mm 2.5mm;
  }

  .grid {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.5mm 3mm;
    border-top: 1px solid #E2E8F0; border-bottom: 1px solid #E2E8F0; padding: 2mm 0;
  }
  .cell { display: flex; flex-direction: column; min-width: 0; }
  .cell .lbl { font-size: 8px; color: #64748B; }
  .cell .val { font-size: 10.5px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .fee-strip {
    display: flex; justify-content: space-between; gap: 3mm;
    background: #F1F5F9; border: 1px solid #CBD5E1; border-radius: 2mm;
    padding: 1.5mm 3mm; font-size: 10px;
  }

  .weights { display: flex; gap: 3mm; }
  .w-box {
    flex: 1 1 0; border: 1px solid #CBD5E1; border-radius: 2mm;
    padding: 2mm 3mm; text-align: center; min-width: 0;
  }
  .w-box .w-lbl { font-size: 9px; color: #334155; font-weight: 700; }
  .w-box .w-val { font-size: 15px; font-weight: 800; margin-top: 0.5mm; }
  .w-box .w-unit { font-size: 8.5px; color: #64748B; }
  .w-box.net { background: #D8FBE6; border-color: #006C46; }
  .w-box.net .w-lbl { color: #006C46; }
  .w-box.net .w-val { color: #006C46; }
  .w-box.net .w-unit { color: #006C46; }

  .notes {
    font-size: 9.5px; color: #334155;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .ticket-copy.mode-3 .notes { font-size: 8px; }

  .signs { display: flex; gap: 4mm; margin-top: auto; }
  .sign { flex: 1 1 0; text-align: center; font-size: 9px; color: #334155; }
  .sign-line {
    display: block; border-bottom: 1px solid #0D1C2E;
    margin-bottom: 1.5mm; height: 7mm;
  }

  .foot { text-align: center; font-size: 8.5px; color: #64748B; border-top: 1px dashed #94A3B8; padding-top: 1.5mm; }
</style>
</head>
<body>
  <main class="a4-sheet">
    ${sections.join('\n')}
  </main>
</body>
</html>`;
}

// ---- Hidden window helpers ----

async function loadHiddenWindow(html: string): Promise<{ win: BrowserWindow; tempPath: string }> {
  const tempPath = path.join(
    app.getPath('temp'),
    `beskool-receipt-${Date.now()}-${Math.random().toString(36).slice(2)}.html`,
  );
  fs.writeFileSync(tempPath, html, 'utf-8');
  const win = new BrowserWindow({
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  try {
    await new Promise<void>((resolve, reject) => {
      win.webContents.once('did-finish-load', () => resolve());
      win.webContents.once('did-fail-load', (_e, _code, description) =>
        reject(new Error(`فشل تحميل صفحة الوصل: ${description}`)),
      );
      win.loadFile(tempPath);
    });
    return { win, tempPath };
  } catch (err) {
    if (!win.isDestroyed()) win.destroy();
    try {
      fs.unlinkSync(tempPath);
    } catch {
      // best-effort cleanup
    }
    throw err;
  }
}

function cleanup(win: BrowserWindow | null, tempPath: string | null): void {
  if (win && !win.isDestroyed()) win.destroy();
  if (tempPath) {
    try {
      fs.unlinkSync(tempPath);
    } catch {
      // best-effort cleanup
    }
  }
}

export async function printReceiptViaElectron(
  record: WeightRecord,
  settings: AppSettings,
  copies: PrintCopies,
  showCopyBadge: boolean,
): Promise<ActionResult> {
  const html = buildReceiptPrintHtml(record, settings, copies, showCopyBadge);
  let win: BrowserWindow | null = null;
  let tempPath: string | null = null;
  try {
    const loaded = await loadHiddenWindow(html);
    win = loaded.win;
    tempPath = loaded.tempPath;
    return await new Promise<ActionResult>((resolve) => {
      win!.webContents.print(
        { silent: false, printBackground: true, pageSize: 'A4', copies: 1 },
        (success, reason) => {
          if (success) {
            resolve({ ok: true, message: 'تم إرسال الوصل إلى الطابعة' });
          } else {
            resolve({ ok: false, message: `فشل الطباعة: ${reason || 'غير معروف'}` });
          }
        },
      );
    });
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'خطأ غير متوقع أثناء الطباعة',
    };
  } finally {
    cleanup(win, tempPath);
  }
}

export async function saveReceiptPdfViaElectron(
  record: WeightRecord,
  settings: AppSettings,
  copies: PrintCopies,
  showCopyBadge: boolean,
): Promise<ActionResult> {
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'حفظ وصل PDF',
    defaultPath: `وصل-${record.ticket_no}.pdf`,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (canceled || !filePath) {
    return { ok: false, message: 'تم إلغاء حفظ الملف' };
  }

  const html = buildReceiptPrintHtml(record, settings, copies, showCopyBadge);
  let win: BrowserWindow | null = null;
  let tempPath: string | null = null;
  try {
    const loaded = await loadHiddenWindow(html);
    win = loaded.win;
    tempPath = loaded.tempPath;
    const data = await win.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
    });
    fs.writeFileSync(filePath, data);
    return { ok: true, message: 'تم حفظ ملف PDF بنجاح', path: filePath };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'خطأ غير متوقع أثناء حفظ PDF',
    };
  } finally {
    cleanup(win, tempPath);
  }
}