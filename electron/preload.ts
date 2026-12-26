// Preload: exposes the Beskool API to the renderer via contextBridge.
// Never exposes raw ipcRenderer or any Node primitives.
import { contextBridge, ipcRenderer } from 'electron';
import type {
  ActionResult,
  AppSettings,
  AuditLogEntry,
  BeskoolAPI,
  Category,
  CompleteWeightInput,
  CreateDirectCompletedWeightInput,
  CreatePartialWeightInput,
  PrintCopies,
  ScaleStatus,
  Supervisor,
  UpdateSettingsInput,
  UpdateWeightInput,
  WeightFilters,
  WeightRecord,
  WeightSummaryStats,
} from '../src/shared/types';

const api: BeskoolAPI = {
  // Scale
  getScaleStatus: () => ipcRenderer.invoke('scale:getStatus') as Promise<ScaleStatus>,

  // Admin auth
  isAdminUnlocked: () => ipcRenderer.invoke('admin:isUnlocked') as Promise<boolean>,
  unlockAdmin: (password: string) =>
    ipcRenderer.invoke('admin:unlock', password) as Promise<ActionResult>,
  lockAdmin: () => ipcRenderer.invoke('admin:lock') as Promise<void>,
  changeAdminPassword: (currentPassword: string, newPassword: string) =>
    ipcRenderer.invoke('admin:changePassword', currentPassword, newPassword) as Promise<ActionResult>,

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get') as Promise<AppSettings>,
  updateSettings: (input: UpdateSettingsInput) =>
    ipcRenderer.invoke('settings:update', input) as Promise<AppSettings>,

  // Weighing records
  createPartialWeight: (input: CreatePartialWeightInput) =>
    ipcRenderer.invoke('weights:createPartial', input) as Promise<WeightRecord>,
  completeWeight: (id: number, input: CompleteWeightInput) =>
    ipcRenderer.invoke('weights:complete', id, input) as Promise<WeightRecord>,
  createDirectCompletedWeight: (input: CreateDirectCompletedWeightInput) =>
    ipcRenderer.invoke('weights:createDirect', input) as Promise<WeightRecord>,
  updateWeight: (id: number, input: UpdateWeightInput) =>
    ipcRenderer.invoke('weights:update', id, input) as Promise<WeightRecord>,
  cancelWeight: (id: number) =>
    ipcRenderer.invoke('weights:cancel', id) as Promise<WeightRecord>,
  listWeighings: (filters?: WeightFilters) =>
    ipcRenderer.invoke('weights:list', filters) as Promise<WeightRecord[]>,
  getWeighing: (id: number) =>
    ipcRenderer.invoke('weights:get', id) as Promise<WeightRecord | null>,
  getWeighingSummary: (filters?: WeightFilters) =>
    ipcRenderer.invoke('weights:summary', filters) as Promise<WeightSummaryStats>,

  // Categories
  listCategories: (includeInactive?: boolean) =>
    ipcRenderer.invoke('categories:list', includeInactive) as Promise<Category[]>,
  createCategory: (name: string) =>
    ipcRenderer.invoke('categories:create', name) as Promise<Category>,
  updateCategory: (id: number, name: string, is_active: boolean) =>
    ipcRenderer.invoke('categories:update', id, name, is_active) as Promise<Category>,
  reorderCategory: (id: number, direction: 'up' | 'down') =>
    ipcRenderer.invoke('categories:reorder', id, direction) as Promise<Category[]>,

  // Supervisors
  listSupervisors: (includeInactive?: boolean) =>
    ipcRenderer.invoke('supervisors:list', includeInactive) as Promise<Supervisor[]>,
  createSupervisor: (name: string, phone?: string) =>
    ipcRenderer.invoke('supervisors:create', name, phone) as Promise<Supervisor>,
  updateSupervisor: (id: number, name: string, phone: string, is_active: boolean) =>
    ipcRenderer.invoke('supervisors:update', id, name, phone, is_active) as Promise<Supervisor>,

  // Print & Export & Backup
  printReceipt: (id: number, copies: PrintCopies, showCopyBadge: boolean) =>
    ipcRenderer.invoke('receipts:print', id, copies, showCopyBadge) as Promise<ActionResult>,
  saveReceiptPdf: (id: number, copies: PrintCopies, showCopyBadge: boolean) =>
    ipcRenderer.invoke('receipts:savePdf', id, copies, showCopyBadge) as Promise<ActionResult>,
  exportCsv: (filters?: WeightFilters) =>
    ipcRenderer.invoke('data:exportCsv', filters) as Promise<ActionResult>,
  createBackup: () => ipcRenderer.invoke('data:createBackup') as Promise<ActionResult>,
  restoreBackup: () => ipcRenderer.invoke('data:restoreBackup') as Promise<ActionResult>,

  // Audit log
  listAuditLog: (limit?: number) =>
    ipcRenderer.invoke('audit:list', limit) as Promise<AuditLogEntry[]>,
};

contextBridge.exposeInMainWorld('beskool', api);