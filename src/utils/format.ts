// Pure formatting helpers shared across the renderer. No side effects, no imports
// beyond shared types.

import type { PrintCopies, WeighDirection, WeighStatus, WeighType } from '../shared/types';

const DASH = '—';

export function formatKg(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return DASH;
  return value.toLocaleString('en-US');
}

export function formatTons(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return DASH;
  return (value / 1000).toFixed(3);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return DASH;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return DASH;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatElapsed(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return DASH;
  const diffMs = Date.now() - d.getTime();
  if (diffMs < 60_000) return 'الآن';
  const totalMinutes = Math.floor(diffMs / 60_000);
  const minutes = totalMinutes % 60;
  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 1) return `منذ ${totalMinutes} دقيقة`;
  const hours = totalHours % 24;
  if (totalHours < 24) return `منذ ${totalHours} ساعة و ${minutes} دقيقة`;
  const days = Math.floor(totalHours / 24);
  return `منذ ${days} يوم و ${hours} ساعة`;
}

export function directionLabel(dir: WeighDirection | null): string {
  if (dir === 'inbound') return 'وارد (محمّل ← فارغ)';
  if (dir === 'outbound') return 'صادر (فارغ ← محمّل)';
  return 'سيُحدد بعد الوزنة الثانية';
}

export function statusLabel(status: WeighStatus): string {
  if (status === 'partial') return 'معلّقة';
  if (status === 'completed') return 'مكتملة';
  return 'ملغاة';
}

export function weighTypeLabel(type: WeighType): string {
  return type === 'internal' ? 'داخلية' : 'خارجية';
}

export function copiesLabel(n: PrintCopies): string {
  if (n === 1) return 'نسخة واحدة';
  if (n === 2) return 'نسختان';
  return '3 نسخ';
}

// Extract a clean human message from whatever Electron/IPC threw.
// Strips the `Error invoking remote method '<x>': Error: ` wrapper Electron adds.
export function errorMessage(err: unknown): string {
  let msg: string;
  if (err instanceof Error) msg = err.message;
  else if (typeof err === 'string') msg = err;
  else msg = String(err);

  msg = msg.replace(/^Error invoking remote method '[^']*':\s*(Error:\s*)?/, '');
  msg = msg.replace(/^Error:\s*/, '');
  msg = msg.trim();
  return msg || 'خطأ غير معروف';
}