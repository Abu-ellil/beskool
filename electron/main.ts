// Electron main process: window, DB lifecycle, scale adapter, IPC wiring.
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { BeskoolDB } from './db';
import { createScaleAdapter, type ScaleAdapter } from './scale/ScaleAdapter';
import { printReceiptViaElectron, saveReceiptPdfViaElectron } from './print';
import type {
  ActionResult,
  UpdateSettingsInput,
  UpdateWeightInput,
  WeightFilters,
  CompleteWeightInput,
  CreatePartialWeightInput,
  CreateDirectCompletedWeightInput,
  PrintCopies,
} from '../src/shared/types';

let db: BeskoolDB;
let dbPath: string;
let scaleAdapter: ScaleAdapter;
let mainWindow: BrowserWindow | null = null;
let adminUnlocked = false;

function requireAdmin(): void {
  if (!adminUnlocked) {
    throw new Error('يجب فتح قفل الإدارة أولاً بكلمة السر');
  }
}

function todayStamp(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function initDatabase(): void {
  dbPath = path.join(app.getPath('userData'), 'beskool.sqlite');
  db = new BeskoolDB(dbPath);
  const settings = db.getSettings();
  scaleAdapter = createScaleAdapter(settings.scale_mode, settings.serial_port, settings.baud_rate);
}

function registerIpcHandlers(): void {
  // ---- Scale ----
  ipcMain.handle('scale:getStatus', () => scaleAdapter.getStatus());

  // ---- Admin auth ----
  ipcMain.handle('admin:isUnlocked', () => adminUnlocked);
  ipcMain.handle('admin:unlock', (_e, password: string): ActionResult => {
    if (db.verifyAdminPassword(String(password ?? ''))) {
      adminUnlocked = true;
      return { ok: true, message: 'تم فتح قفل الإدارة' };
    }
    return { ok: false, message: 'كلمة المرور غير صحيحة' };
  });
  ipcMain.handle('admin:lock', (): void => {
    adminUnlocked = false;
  });
  ipcMain.handle('admin:changePassword', (_e, currentPassword: string, newPassword: string): ActionResult => {
    requireAdmin();
    return db.changeAdminPassword(String(currentPassword ?? ''), String(newPassword ?? ''));
  });

  // ---- Settings ----
  ipcMain.handle('settings:get', () => db.getSettings());
  ipcMain.handle('settings:update', (_e, input: UpdateSettingsInput) => {
    requireAdmin();
    const updated = db.updateSettings(input);
    // Re-create the scale adapter so port/mode changes take effect immediately.
    scaleAdapter = createScaleAdapter(updated.scale_mode, updated.serial_port, updated.baud_rate);
    return updated;
  });

  // ---- Weighings ----
  ipcMain.handle('weights:createPartial', (_e, input: CreatePartialWeightInput) =>
    db.createPartialWeight(input),
  );
  ipcMain.handle('weights:complete', (_e, id: number, input: CompleteWeightInput) =>
    db.completeWeight(id, input),
  );
  ipcMain.handle('weights:createDirect', (_e, input: CreateDirectCompletedWeightInput) =>
    db.createDirectCompletedWeight(input),
  );
  ipcMain.handle('weights:update', (_e, id: number, input: UpdateWeightInput) => {
    requireAdmin();
    return db.updateWeight(id, input);
  });
  ipcMain.handle('weights:cancel', (_e, id: number) => {
    requireAdmin();
    return db.cancelWeight(id);
  });
  ipcMain.handle('weights:list', (_e, filters?: WeightFilters) => db.listWeighings(filters));
  ipcMain.handle('weights:get', (_e, id: number) => db.getWeighing(id));
  ipcMain.handle('weights:summary', (_e, filters?: WeightFilters) => db.getWeighingSummary(filters));

  // ---- Categories ----
  ipcMain.handle('categories:list', (_e, includeInactive?: boolean) =>
    db.listCategories(Boolean(includeInactive)),
  );
  // Operator-accessible: quick category add while weighing.
  ipcMain.handle('categories:create', (_e, name: string) => db.createCategory(String(name ?? '')));
  ipcMain.handle('categories:update', (_e, id: number, name: string, is_active: boolean) => {
    requireAdmin();
    return db.updateCategory(id, name, is_active);
  });
  ipcMain.handle('categories:reorder', (_e, id: number, direction: 'up' | 'down') => {
    requireAdmin();
    return db.reorderCategory(id, direction);
  });

  // ---- Supervisors ----
  ipcMain.handle('supervisors:list', (_e, includeInactive?: boolean) =>
    db.listSupervisors(Boolean(includeInactive)),
  );
  ipcMain.handle('supervisors:create', (_e, name: string, phone?: string) => {
    requireAdmin();
    return db.createSupervisor(String(name ?? ''), phone ?? '');
  });
  ipcMain.handle('supervisors:update', (_e, id: number, name: string, phone: string, is_active: boolean) => {
    requireAdmin();
    return db.updateSupervisor(id, name, phone, is_active);
  });

  // ---- Receipts ----
  ipcMain.handle(
    'receipts:print',
    async (_e, id: number, copies: PrintCopies, showCopyBadge: boolean): Promise<ActionResult> => {
      const record = db.getWeighing(id);
      if (!record) return { ok: false, message: 'السجل غير موجود' };
      return printReceiptViaElectron(record, db.getSettings(), copies, Boolean(showCopyBadge));
    },
  );
  ipcMain.handle(
    'receipts:savePdf',
    async (_e, id: number, copies: PrintCopies, showCopyBadge: boolean): Promise<ActionResult> => {
      const record = db.getWeighing(id);
      if (!record) return { ok: false, message: 'السجل غير موجود' };
      return saveReceiptPdfViaElectron(record, db.getSettings(), copies, Boolean(showCopyBadge));
    },
  );

  // ---- Export / Backup ----
  ipcMain.handle('data:exportCsv', async (_e, filters?: WeightFilters): Promise<ActionResult> => {
    const opts = {
      title: 'تصدير CSV',
      defaultPath: `سجل-بيسكول-${todayStamp()}.csv`,
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    };
    const { canceled, filePath } = mainWindow
      ? await dialog.showSaveDialog(mainWindow, opts)
      : await dialog.showSaveDialog(opts);
    if (canceled || !filePath) return { ok: false, message: 'تم إلغاء التصدير' };
    try {
      fs.writeFileSync(filePath, db.exportCsvString(filters), 'utf8');
      return { ok: true, message: 'تم تصدير السجل بنجاح', path: filePath };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'فشل التصدير' };
    }
  });

  ipcMain.handle('data:createBackup', async (): Promise<ActionResult> => {
    const opts = {
      title: 'نسخة احتياطية',
      defaultPath: `نسخة-احتياطية-بيسكول-${todayStamp()}.sqlite`,
      filters: [{ name: 'SQLite', extensions: ['sqlite'] }],
    };
    const { canceled, filePath } = mainWindow
      ? await dialog.showSaveDialog(mainWindow, opts)
      : await dialog.showSaveDialog(opts);
    if (canceled || !filePath) return { ok: false, message: 'تم إلغاء النسخ الاحتياطي' };
    try {
      await db.backup(filePath);
      return { ok: true, message: 'تم إنشاء النسخة الاحتياطية بنجاح', path: filePath };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'فشل النسخ الاحتياطي' };
    }
  });

  ipcMain.handle('data:restoreBackup', async (): Promise<ActionResult> => {
    requireAdmin();
    const opts: Electron.OpenDialogOptions = {
      title: 'استعادة نسخة احتياطية',
      filters: [
        { name: 'SQLite', extensions: ['sqlite', 'db'] },
        { name: 'كل الملفات', extensions: ['*'] },
      ],
      properties: ['openFile'],
    };
    const { canceled, filePaths } = mainWindow
      ? await dialog.showOpenDialog(mainWindow, opts)
      : await dialog.showOpenDialog(opts);
    if (canceled || !filePaths || filePaths.length === 0) {
      return { ok: false, message: 'تم إلغاء الاستعادة' };
    }
    const source = filePaths[0];
    try {
      // Close the live DB (WAL checkpointed on close), keep a .bak of current data.
      db.close();
      fs.copyFileSync(dbPath, `${dbPath}.bak`);
      fs.copyFileSync(source, dbPath);
      initDatabase();
      adminUnlocked = false;
      return { ok: true, message: 'تمت الاستعادة بنجاح — تم قفل الإدارة مجدداً', path: source };
    } catch (err) {
      // Try to reopen whatever DB file is on disk so the app stays usable.
      try {
        if (!db || !(db as unknown as { db?: unknown }).db) initDatabase();
      } catch {
        // nothing more we can do
      }
      return { ok: false, message: err instanceof Error ? err.message : 'فشلت الاستعادة' };
    }
  });

  // ---- Audit ----
  ipcMain.handle('audit:list', (_e, limit?: number) => db.listAuditLog(limit ?? 100));
}

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 840,
    minWidth: 1024,
    minHeight: 680,
    title: 'ميزان بيسكول',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    // Compiled main sits at dist-electron/electron/main.js → ../../dist/index.html.
    void mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

void app.whenReady().then(() => {
  initDatabase();
  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => {
  try {
    db.close();
  } catch {
    // DB may already be closed after a restore attempt.
  }
});