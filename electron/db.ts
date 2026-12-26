// SQLite persistence layer for Beskool weighing system (better-sqlite3).
import Database from 'better-sqlite3';
import {
  hashPassword,
  verifyPassword,
  sanitizeCsvCell,
} from './security';
import type {
  ActionResult,
  AppSettings,
  AuditLogEntry,
  Category,
  CompleteWeightInput,
  CreateDirectCompletedWeightInput,
  CreatePartialWeightInput,
  PrintCopies,
  ScaleMode,
  Supervisor,
  UpdateSettingsInput,
  UpdateWeightInput,
  WeightFilters,
  WeightRecord,
  WeightSummaryStats,
  WeighDirection,
  WeighStatus,
  WeighType,
} from '../src/shared/types';

const nowIso = (): string => new Date().toISOString();

interface SettingsRow {
  id: number;
  factory_name: string;
  factory_subtitle: string;
  logo_data_url: string | null;
  address: string;
  phone: string;
  tax_or_reg_no: string;
  receipt_prefix: string;
  next_ticket_seq: number;
  default_copies: number;
  receipt_footer_note: string;
  scale_mode: string;
  serial_port: string;
  baud_rate: number;
  password_hash: string;
  password_salt: string;
  has_default_password: number;
}

const DEFAULT_SETTINGS: Omit<SettingsRow, 'password_hash' | 'password_salt'> & {
  password: string;
  has_default_password: number;
} = {
  id: 1,
  factory_name: 'مصنع النيل لمواد البناء',
  factory_subtitle: 'ميزان بيسكول — نظام الوزن الرسمي',
  logo_data_url: null,
  address: '',
  phone: '',
  tax_or_reg_no: '',
  receipt_prefix: 'BK',
  next_ticket_seq: 1,
  default_copies: 3,
  receipt_footer_note: 'يُعتمد هذا الوصل بعد التوقيع والختم الرسمي',
  scale_mode: 'manual',
  serial_port: '',
  baud_rate: 9600,
  password: '1234',
  has_default_password: 1,
};

function mapWeightRow(row: Record<string, unknown>): WeightRecord {
  return {
    id: Number(row.id),
    ticket_no: String(row.ticket_no),
    status: row.status as WeighStatus,
    weigh_type: row.weigh_type as WeighType,
    direction: (row.direction as WeighDirection | null) ?? null,
    plate_number: String(row.plate_number),
    trailer_number: String(row.trailer_number ?? ''),
    driver_name: String(row.driver_name ?? ''),
    driver_phone: String(row.driver_phone ?? ''),
    category_id: row.category_id === null ? null : Number(row.category_id),
    category_name: String(row.category_name ?? ''),
    units_count: row.units_count === null ? null : Number(row.units_count),
    customer_supplier: String(row.customer_supplier ?? ''),
    fee_amount: Number(row.fee_amount ?? 0),
    supervisor_id: row.supervisor_id === null ? null : Number(row.supervisor_id),
    supervisor_name: String(row.supervisor_name ?? ''),
    first_weight: Number(row.first_weight),
    first_weight_at: String(row.first_weight_at),
    second_weight: row.second_weight === null ? null : Number(row.second_weight),
    second_weight_at: (row.second_weight_at as string | null) ?? null,
    net_weight: row.net_weight === null ? null : Number(row.net_weight),
    notes: String(row.notes ?? ''),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function mapCategoryRow(row: Record<string, unknown>): Category {
  return {
    id: Number(row.id),
    name: String(row.name),
    is_active: Boolean(row.is_active),
    sort_order: Number(row.sort_order),
    created_at: String(row.created_at),
  };
}

function mapSupervisorRow(row: Record<string, unknown>): Supervisor {
  return {
    id: Number(row.id),
    name: String(row.name),
    phone: String(row.phone ?? ''),
    is_active: Boolean(row.is_active),
    created_at: String(row.created_at),
  };
}

function mapSettingsRow(row: SettingsRow): AppSettings {
  return {
    factory_name: row.factory_name,
    factory_subtitle: row.factory_subtitle,
    logo_data_url: row.logo_data_url,
    address: row.address,
    phone: row.phone,
    tax_or_reg_no: row.tax_or_reg_no,
    receipt_prefix: row.receipt_prefix,
    next_ticket_seq: Number(row.next_ticket_seq),
    default_copies: Number(row.default_copies) as PrintCopies,
    receipt_footer_note: row.receipt_footer_note,
    scale_mode: row.scale_mode as ScaleMode,
    serial_port: row.serial_port,
    baud_rate: Number(row.baud_rate),
    has_default_password: Boolean(row.has_default_password),
  };
}

function mapAuditRow(row: Record<string, unknown>): AuditLogEntry {
  return {
    id: Number(row.id),
    entity_type: String(row.entity_type),
    entity_id: row.entity_id === null ? null : Number(row.entity_id),
    action: String(row.action),
    summary: String(row.summary),
    old_value_json: (row.old_value_json as string | null) ?? null,
    new_value_json: (row.new_value_json as string | null) ?? null,
    created_at: String(row.created_at),
  };
}

export class BeskoolDB {
  private db: Database.Database;

  constructor(dbPath: string) {
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.migrate();
    this.seed();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        is_active INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS supervisors (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS weights (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ticket_no TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL,
        weigh_type TEXT NOT NULL,
        direction TEXT,
        plate_number TEXT NOT NULL,
        trailer_number TEXT NOT NULL DEFAULT '',
        driver_name TEXT NOT NULL DEFAULT '',
        driver_phone TEXT NOT NULL DEFAULT '',
        category_id INTEGER REFERENCES categories(id),
        category_name TEXT NOT NULL DEFAULT '',
        units_count INTEGER,
        customer_supplier TEXT NOT NULL DEFAULT '',
        fee_amount REAL NOT NULL DEFAULT 0,
        supervisor_id INTEGER REFERENCES supervisors(id),
        supervisor_name TEXT NOT NULL DEFAULT '',
        first_weight REAL NOT NULL,
        first_weight_at TEXT NOT NULL,
        second_weight REAL,
        second_weight_at TEXT,
        net_weight REAL,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK(id = 1),
        factory_name TEXT NOT NULL,
        factory_subtitle TEXT NOT NULL,
        logo_data_url TEXT,
        address TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        tax_or_reg_no TEXT NOT NULL DEFAULT '',
        receipt_prefix TEXT NOT NULL DEFAULT 'BK',
        next_ticket_seq INTEGER NOT NULL DEFAULT 1,
        default_copies INTEGER NOT NULL DEFAULT 3,
        receipt_footer_note TEXT NOT NULL DEFAULT '',
        scale_mode TEXT NOT NULL DEFAULT 'manual',
        serial_port TEXT NOT NULL DEFAULT '',
        baud_rate INTEGER NOT NULL DEFAULT 9600,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        has_default_password INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entity_type TEXT NOT NULL,
        entity_id INTEGER,
        action TEXT NOT NULL,
        summary TEXT NOT NULL DEFAULT '',
        old_value_json TEXT,
        new_value_json TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_weights_status ON weights(status);
      CREATE INDEX IF NOT EXISTS idx_weights_weigh_type ON weights(weigh_type);
      CREATE INDEX IF NOT EXISTS idx_weights_plate_number ON weights(plate_number);
      CREATE INDEX IF NOT EXISTS idx_weights_first_weight_at ON weights(first_weight_at);
    `);
  }

  private seed(): void {
    const settingsCount = this.db
      .prepare('SELECT COUNT(*) AS c FROM settings')
      .get() as { c: number };
    if (settingsCount.c === 0) {
      const { hash, salt } = hashPassword(DEFAULT_SETTINGS.password);
      this.db
        .prepare(
          `INSERT INTO settings (
             id, factory_name, factory_subtitle, logo_data_url, address, phone,
             tax_or_reg_no, receipt_prefix, next_ticket_seq, default_copies,
             receipt_footer_note, scale_mode, serial_port, baud_rate,
             password_hash, password_salt, has_default_password
           ) VALUES (1, @factory_name, @factory_subtitle, @logo_data_url, @address, @phone,
             @tax_or_reg_no, @receipt_prefix, @next_ticket_seq, @default_copies,
             @receipt_footer_note, @scale_mode, @serial_port, @baud_rate,
             @hash, @salt, @has_default_password)`,
        )
        .run({
          factory_name: DEFAULT_SETTINGS.factory_name,
          factory_subtitle: DEFAULT_SETTINGS.factory_subtitle,
          logo_data_url: DEFAULT_SETTINGS.logo_data_url,
          address: DEFAULT_SETTINGS.address,
          phone: DEFAULT_SETTINGS.phone,
          tax_or_reg_no: DEFAULT_SETTINGS.tax_or_reg_no,
          receipt_prefix: DEFAULT_SETTINGS.receipt_prefix,
          next_ticket_seq: DEFAULT_SETTINGS.next_ticket_seq,
          default_copies: DEFAULT_SETTINGS.default_copies,
          receipt_footer_note: DEFAULT_SETTINGS.receipt_footer_note,
          scale_mode: DEFAULT_SETTINGS.scale_mode,
          serial_port: DEFAULT_SETTINGS.serial_port,
          baud_rate: DEFAULT_SETTINGS.baud_rate,
          hash,
          salt,
          has_default_password: DEFAULT_SETTINGS.has_default_password,
        });
    }

    const catCount = this.db
      .prepare('SELECT COUNT(*) AS c FROM categories')
      .get() as { c: number };
    if (catCount.c === 0) {
      const insert = this.db.prepare(
        'INSERT INTO categories (name, is_active, sort_order, created_at) VALUES (?, 1, ?, ?)',
      );
      const seed = this.db.transaction((names: string[]) => {
        names.forEach((name, i) => insert.run(name, i, nowIso()));
      });
      seed(['سن كسر حجر جيري', 'رمل مغسول', 'أسمنت', 'خردة / مخلفات']);
    }

    const supCount = this.db
      .prepare('SELECT COUNT(*) AS c FROM supervisors')
      .get() as { c: number };
    if (supCount.c === 0) {
      const insert = this.db.prepare(
        "INSERT INTO supervisors (name, phone, is_active, created_at) VALUES (?, '', 1, ?)",
      );
      const seed = this.db.transaction((names: string[]) => {
        names.forEach((name) => insert.run(name, nowIso()));
      });
      seed(['مشرف الوردية الصباحية', 'مشرف الوردية المسائية']);
    }
  }

  close(): void {
    this.db.close();
  }

  async backup(destPath: string): Promise<void> {
    await this.db.backup(destPath);
  }

  // ---- Audit ----

  private audit(
    entityType: string,
    entityId: number | null,
    action: string,
    summary: string,
    oldValue: unknown = null,
    newValue: unknown = null,
  ): void {
    this.db
      .prepare(
        `INSERT INTO audit_log (entity_type, entity_id, action, summary, old_value_json, new_value_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        entityType,
        entityId,
        action,
        summary,
        oldValue === null ? null : JSON.stringify(oldValue),
        newValue === null ? null : JSON.stringify(newValue),
        nowIso(),
      );
  }

  // ---- Admin auth ----

  private getSettingsRow(): SettingsRow {
    return this.db.prepare('SELECT * FROM settings WHERE id = 1').get() as SettingsRow;
  }

  verifyAdminPassword(password: string): boolean {
    const row = this.getSettingsRow();
    return verifyPassword(password, row.password_hash, row.password_salt);
  }

  changeAdminPassword(currentPassword: string, newPassword: string): ActionResult {
    if (newPassword.length < 4) {
      return { ok: false, message: 'كلمة المرور الجديدة يجب ألا تقل عن 4 أحرف' };
    }
    if (!this.verifyAdminPassword(currentPassword)) {
      return { ok: false, message: 'كلمة المرور الحالية غير صحيحة' };
    }
    const { hash, salt } = hashPassword(newPassword);
    this.db
      .prepare(
        'UPDATE settings SET password_hash = ?, password_salt = ?, has_default_password = 0 WHERE id = 1',
      )
      .run(hash, salt);
    this.audit('settings', 1, 'change_password', 'تم تغيير كلمة مرور المسؤول');
    return { ok: true, message: 'تم تغيير كلمة المرور بنجاح' };
  }

  // ---- Settings ----

  getSettings(): AppSettings {
    return mapSettingsRow(this.getSettingsRow());
  }

  updateSettings(input: UpdateSettingsInput): AppSettings {
    const old = this.getSettings();
    if (input.default_copies !== undefined && ![1, 2, 3].includes(input.default_copies)) {
      throw new Error('عدد النسخ يجب أن يكون 1 أو 2 أو 3');
    }
    if (
      input.logo_data_url !== undefined &&
      input.logo_data_url !== null &&
      (!input.logo_data_url.startsWith('data:image/') || input.logo_data_url.length > 3_000_000)
    ) {
      throw new Error('صيغة أو حجم شعار المصنع غير صالح (الحد الأقصى 2MB)');
    }
    const ALLOWED_KEYS = new Set<keyof UpdateSettingsInput>([
      'factory_name',
      'factory_subtitle',
      'logo_data_url',
      'address',
      'phone',
      'tax_or_reg_no',
      'receipt_prefix',
      'default_copies',
      'receipt_footer_note',
      'scale_mode',
      'serial_port',
      'baud_rate',
    ]);
    const fields: string[] = [];
    const params: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined || !ALLOWED_KEYS.has(key as keyof UpdateSettingsInput)) continue;
      fields.push(`${key} = @${key}`);
      params[key] = value;
    }
    if (fields.length > 0) {
      params.id = 1;
      this.db.prepare(`UPDATE settings SET ${fields.join(', ')} WHERE id = @id`).run(params);
    }
    const updated = this.getSettings();
    this.audit('settings', 1, 'update', 'تحديث الإعدادات', old, updated);
    return updated;
  }

  // ---- Weighings ----

  private snapshotNames(
    categoryId: number | null | undefined,
    supervisorId: number | null | undefined,
  ): { category_name: string; supervisor_name: string } {
    const cat =
      categoryId == null
        ? null
        : (this.db
            .prepare('SELECT name FROM categories WHERE id = ?')
            .get(categoryId) as { name: string } | undefined);
    const sup =
      supervisorId == null
        ? null
        : (this.db
            .prepare('SELECT name FROM supervisors WHERE id = ?')
            .get(supervisorId) as { name: string } | undefined);
    return {
      category_name: cat?.name ?? '',
      supervisor_name: sup?.name ?? '',
    };
  }

  private allocateTicketNo(atIso: string): string {
    const row = this.getSettingsRow();
    const year = new Date(atIso).getFullYear();
    const seq = Number(row.next_ticket_seq);
    const ticket = `${row.receipt_prefix}-${year}-${String(seq).padStart(5, '0')}`;
    this.db
      .prepare('UPDATE settings SET next_ticket_seq = ? WHERE id = 1')
      .run(seq + 1);
    return ticket;
  }

  private computeDirectionAndNet(
    first: number,
    second: number | null,
  ): { direction: WeighDirection | null; net_weight: number | null } {
    if (second === null) return { direction: null, net_weight: null };
    const net = Math.abs(Number((first - second).toFixed(3)));
    const direction: WeighDirection = first >= second ? 'inbound' : 'outbound';
    return { direction, net_weight: net };
  }

  createPartialWeight(input: CreatePartialWeightInput): WeightRecord {
    const plate = String(input.plate_number ?? '').trim();
    if (!plate) throw new Error('رقم اللوحة مطلوب');
    if (!(input.first_weight > 0)) throw new Error('الوزن الأول يجب أن يكون أكبر من صفر');

    const at = nowIso();
    const names = this.snapshotNames(input.category_id, input.supervisor_id);

    const create = this.db.transaction((): WeightRecord => {
      const ticketNo = this.allocateTicketNo(at);
      const info = this.db
        .prepare(
          `INSERT INTO weights (
             ticket_no, status, weigh_type, direction, plate_number, trailer_number,
             driver_name, driver_phone, category_id, category_name, units_count,
             customer_supplier, fee_amount, supervisor_id, supervisor_name,
             first_weight, first_weight_at, second_weight, second_weight_at,
             net_weight, notes, created_at, updated_at
           ) VALUES (?, 'partial', ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?)`,
        )
        .run(
          ticketNo,
          input.weigh_type,
          plate,
          input.trailer_number ?? '',
          input.driver_name ?? '',
          input.driver_phone ?? '',
          input.category_id ?? null,
          names.category_name,
          input.units_count ?? null,
          input.customer_supplier ?? '',
          input.fee_amount ?? 0,
          input.supervisor_id ?? null,
          names.supervisor_name,
          input.first_weight,
          at,
          input.notes ?? '',
          at,
          at,
        );
      const id = Number(info.lastInsertRowid);
      this.audit('weight', id, 'create_partial', `وزن جزئي ${ticketNo}`, null, { plate });
      return this.getWeighing(id) as WeightRecord;
    });
    return create();
  }

  completeWeight(id: number, input: CompleteWeightInput): WeightRecord {
    const existing = this.db
      .prepare('SELECT * FROM weights WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!existing) throw new Error('السجل غير موجود');
    if (existing.status !== 'partial') throw new Error('لا يمكن إكمال سجل غير جزئي');
    if (!(input.second_weight > 0)) throw new Error('الوزن الثاني يجب أن يكون أكبر من صفر');

    const first = Number(existing.first_weight);
    const at = nowIso();
    const { direction, net_weight } = this.computeDirectionAndNet(first, input.second_weight);

    const complete = this.db.transaction((): WeightRecord => {
      this.db
        .prepare(
          `UPDATE weights SET
             second_weight = ?, second_weight_at = ?, net_weight = ?, direction = ?,
             status = 'completed', units_count = ?, customer_supplier = ?, fee_amount = ?,
             notes = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(
          input.second_weight,
          at,
          net_weight,
          direction,
          input.units_count !== undefined ? input.units_count : existing.units_count,
          input.customer_supplier ?? existing.customer_supplier,
          input.fee_amount ?? existing.fee_amount,
          input.notes ?? existing.notes,
          at,
          id,
        );
      this.audit('weight', id, 'complete', `إكمال وزن ${String(existing.ticket_no)}`, existing, {
        second_weight: input.second_weight,
        net_weight,
        direction,
      });
      return this.getWeighing(id) as WeightRecord;
    });
    return complete();
  }

  createDirectCompletedWeight(input: CreateDirectCompletedWeightInput): WeightRecord {
    const plate = String(input.plate_number ?? '').trim();
    if (!plate) throw new Error('رقم اللوحة مطلوب');
    if (!(input.first_weight > 0)) throw new Error('الوزن الأول يجب أن يكون أكبر من صفر');
    if (!(input.second_weight > 0)) throw new Error('الوزن الثاني يجب أن يكون أكبر من صفر');

    const at = nowIso();
    const names = this.snapshotNames(input.category_id, input.supervisor_id);
    const { direction, net_weight } = this.computeDirectionAndNet(
      input.first_weight,
      input.second_weight,
    );

    const create = this.db.transaction((): WeightRecord => {
      const ticketNo = this.allocateTicketNo(at);
      const info = this.db
        .prepare(
          `INSERT INTO weights (
             ticket_no, status, weigh_type, direction, plate_number, trailer_number,
             driver_name, driver_phone, category_id, category_name, units_count,
             customer_supplier, fee_amount, supervisor_id, supervisor_name,
             first_weight, first_weight_at, second_weight, second_weight_at,
             net_weight, notes, created_at, updated_at
           ) VALUES (?, 'completed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          ticketNo,
          input.weigh_type,
          direction,
          plate,
          input.trailer_number ?? '',
          input.driver_name ?? '',
          input.driver_phone ?? '',
          input.category_id ?? null,
          names.category_name,
          input.units_count ?? null,
          input.customer_supplier ?? '',
          input.fee_amount ?? 0,
          input.supervisor_id ?? null,
          names.supervisor_name,
          input.first_weight,
          at,
          input.second_weight,
          at,
          net_weight,
          input.notes ?? '',
          at,
          at,
        );
      const id = Number(info.lastInsertRowid);
      this.audit('weight', id, 'create_completed', `وزن مباشر ${ticketNo}`, null, { plate });
      return this.getWeighing(id) as WeightRecord;
    });
    return create();
  }

  updateWeight(id: number, input: UpdateWeightInput): WeightRecord {
    const existing = this.db
      .prepare('SELECT * FROM weights WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!existing) throw new Error('السجل غير موجود');

    const nextFirst = input.first_weight ?? Number(existing.first_weight);
    const nextSecond =
      input.second_weight === undefined
        ? (existing.second_weight as number | null)
        : input.second_weight;
    if (!(nextFirst > 0)) throw new Error('الوزن الأول يجب أن يكون أكبر من صفر');
    if (nextSecond !== null && !(nextSecond > 0)) {
      throw new Error('الوزن الثاني يجب أن يكون أكبر من صفر');
    }
    const nextFee = input.fee_amount ?? Number(existing.fee_amount ?? 0);
    if (nextFee < 0) throw new Error('قيمة الأجرة لا يمكن أن تكون سالبة');
    const nextStatus: WeighStatus =
      existing.status === 'cancelled'
        ? 'cancelled'
        : nextSecond !== null
          ? 'completed'
          : 'partial';
    const { direction, net_weight } = this.computeDirectionAndNet(nextFirst, nextSecond);
    const names = this.snapshotNames(
      input.category_id === undefined ? (existing.category_id as number | null) : input.category_id,
      input.supervisor_id === undefined ? (existing.supervisor_id as number | null) : input.supervisor_id,
    );
    const at = nowIso();

    const update = this.db.transaction((): WeightRecord => {
      this.db
        .prepare(
          `UPDATE weights SET
             status = ?, weigh_type = ?, plate_number = ?, trailer_number = ?, driver_name = ?,
             driver_phone = ?, category_id = ?, category_name = ?, units_count = ?,
             customer_supplier = ?, fee_amount = ?, supervisor_id = ?, supervisor_name = ?,
             first_weight = ?, second_weight = ?, second_weight_at = ?, net_weight = ?,
             direction = ?, notes = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(
          nextStatus,
          input.weigh_type ?? existing.weigh_type,
          input.plate_number ?? existing.plate_number,
          input.trailer_number ?? existing.trailer_number,
          input.driver_name ?? existing.driver_name,
          input.driver_phone ?? existing.driver_phone,
          input.category_id === undefined ? existing.category_id : input.category_id,
          names.category_name,
          input.units_count === undefined ? existing.units_count : input.units_count,
          input.customer_supplier ?? existing.customer_supplier,
          nextFee,
          input.supervisor_id === undefined ? existing.supervisor_id : input.supervisor_id,
          names.supervisor_name,
          nextFirst,
          nextSecond,
          nextSecond === null ? null : String(existing.second_weight_at ?? at),
          net_weight,
          direction,
          input.notes ?? existing.notes,
          at,
          id,
        );
      this.audit('weight', id, 'update', `تعديل وزن ${String(existing.ticket_no)}`, existing, {
        ...input,
        net_weight,
        direction,
      });
      return this.getWeighing(id) as WeightRecord;
    });
    return update();
  }

  cancelWeight(id: number): WeightRecord {
    const existing = this.db
      .prepare('SELECT * FROM weights WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!existing) throw new Error('السجل غير موجود');
    if (existing.status === 'cancelled') throw new Error('السجل ملغي بالفعل');

    this.db
      .prepare("UPDATE weights SET status = 'cancelled', updated_at = ? WHERE id = ?")
      .run(nowIso(), id);
    this.audit('weight', id, 'cancel', `إلغاء وزن ${String(existing.ticket_no)}`, existing, null);
    return this.getWeighing(id) as WeightRecord;
  }

  private buildFilterClauses(filters?: WeightFilters): {
    where: string;
    params: Record<string, unknown>;
  } {
    const clauses: string[] = [];
    const params: Record<string, unknown> = {};
    if (!filters) return { where: '', params };

    if (filters.search) {
      clauses.push(
        '(plate_number LIKE @search OR trailer_number LIKE @search OR driver_name LIKE @search OR ticket_no LIKE @search)',
      );
      params.search = `%${filters.search}%`;
    }
    if (filters.status && filters.status !== 'all') {
      clauses.push('status = @status');
      params.status = filters.status;
    }
    if (filters.weigh_type && filters.weigh_type !== 'all') {
      clauses.push('weigh_type = @weigh_type');
      params.weigh_type = filters.weigh_type;
    }
    if (filters.category_id != null) {
      clauses.push('category_id = @category_id');
      params.category_id = filters.category_id;
    }
    if (filters.supervisor_id != null) {
      clauses.push('supervisor_id = @supervisor_id');
      params.supervisor_id = filters.supervisor_id;
    }
    if (filters.date_from) {
      clauses.push('first_weight_at >= @date_from');
      params.date_from =
        filters.date_from.length === 10 ? `${filters.date_from}T00:00:00Z` : filters.date_from;
    }
    if (filters.date_to) {
      clauses.push('first_weight_at <= @date_to');
      params.date_to =
        filters.date_to.length === 10 ? `${filters.date_to}T23:59:59Z` : filters.date_to;
    }
    return { where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
  }

  listWeighings(filters?: WeightFilters): WeightRecord[] {
    const { where, params } = this.buildFilterClauses(filters);
    const limit = filters?.limit && filters.limit > 0 ? Number(filters.limit) : 500;
    params.limit = limit;
    const rows = this.db
      .prepare(`SELECT * FROM weights ${where} ORDER BY created_at DESC LIMIT @limit`)
      .all(params) as Record<string, unknown>[];
    return rows.map(mapWeightRow);
  }

  getWeighing(id: number): WeightRecord | null {
    const row = this.db
      .prepare('SELECT * FROM weights WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? mapWeightRow(row) : null;
  }

  getWeighingSummary(filters?: WeightFilters): WeightSummaryStats {
    const { where, params } = this.buildFilterClauses(filters);
    const row = this.db
      .prepare(
        `SELECT
           COUNT(*) AS total_records,
           SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_count,
           SUM(CASE WHEN status = 'partial' THEN 1 ELSE 0 END) AS partial_count,
           SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count,
           SUM(CASE WHEN date(first_weight_at) = date('now') THEN 1 ELSE 0 END) AS today_count,
           COALESCE(SUM(CASE WHEN status = 'completed' THEN net_weight ELSE 0 END), 0) AS total_net_weight,
           COALESCE(SUM(CASE WHEN status = 'completed' AND weigh_type = 'external' THEN fee_amount ELSE 0 END), 0) AS total_fees
         FROM weights ${where}`,
      )
      .get(params) as Record<string, unknown>;
    return {
      total_records: Number(row.total_records ?? 0),
      completed_count: Number(row.completed_count ?? 0),
      partial_count: Number(row.partial_count ?? 0),
      cancelled_count: Number(row.cancelled_count ?? 0),
      today_count: Number(row.today_count ?? 0),
      total_net_weight: Number(row.total_net_weight ?? 0),
      total_fees: Number(row.total_fees ?? 0),
    };
  }

  // ---- Categories ----

  listCategories(includeInactive = false): Category[] {
    const where = includeInactive ? '' : 'WHERE is_active = 1';
    const rows = this.db
      .prepare(`SELECT * FROM categories ${where} ORDER BY sort_order ASC, id ASC`)
      .all() as Record<string, unknown>[];
    return rows.map(mapCategoryRow);
  }

  createCategory(name: string): Category {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('اسم الصنف مطلوب');
    const info = this.db
      .prepare('INSERT INTO categories (name, is_active, sort_order, created_at) VALUES (?, 1, ?, ?)')
      .run(trimmed, this.nextSortOrder(), nowIso());
    this.audit('category', Number(info.lastInsertRowid), 'create', `إضافة صنف ${trimmed}`);
    return this.getCategory(Number(info.lastInsertRowid)) as Category;
  }

  private nextSortOrder(): number {
    const row = this.db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM categories')
      .get() as { next: number };
    return Number(row.next);
  }

  private getCategory(id: number): Category | null {
    const row = this.db
      .prepare('SELECT * FROM categories WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? mapCategoryRow(row) : null;
  }

  updateCategory(id: number, name: string, is_active: boolean): Category {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('اسم الصنف مطلوب');
    const old = this.getCategory(id);
    if (!old) throw new Error('الصنف غير موجود');
    this.db
      .prepare('UPDATE categories SET name = ?, is_active = ? WHERE id = ?')
      .run(trimmed, is_active ? 1 : 0, id);
    this.audit('category', id, 'update', `تعديل صنف ${trimmed}`, old, { name: trimmed, is_active });
    return this.getCategory(id) as Category;
  }

  reorderCategory(id: number, direction: 'up' | 'down'): Category[] {
    const swap = this.db.transaction((): void => {
      const current = this.getCategory(id);
      if (!current) throw new Error('الصنف غير موجود');
      const neighbor = this.db
        .prepare(
          direction === 'up'
            ? `SELECT * FROM categories
               WHERE sort_order < ? ORDER BY sort_order DESC, id DESC LIMIT 1`
            : `SELECT * FROM categories
               WHERE sort_order > ? ORDER BY sort_order ASC, id ASC LIMIT 1`,
        )
        .get(current.sort_order) as Record<string, unknown> | undefined;
      if (!neighbor) return;
      this.db
        .prepare('UPDATE categories SET sort_order = ? WHERE id = ?')
        .run(Number(neighbor.sort_order), id);
      this.db
        .prepare('UPDATE categories SET sort_order = ? WHERE id = ?')
        .run(current.sort_order, Number(neighbor.id));
      this.audit('category', id, 'reorder', `إعادة ترتيب صنف ${current.name}`);
    });
    swap();
    return this.listCategories(true);
  }

  // ---- Supervisors ----

  listSupervisors(includeInactive = false): Supervisor[] {
    const where = includeInactive ? '' : 'WHERE is_active = 1';
    const rows = this.db
      .prepare(`SELECT * FROM supervisors ${where} ORDER BY id ASC`)
      .all() as Record<string, unknown>[];
    return rows.map(mapSupervisorRow);
  }

  createSupervisor(name: string, phone = ''): Supervisor {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('اسم المشرف مطلوب');
    const info = this.db
      .prepare('INSERT INTO supervisors (name, phone, is_active, created_at) VALUES (?, ?, 1, ?)')
      .run(trimmed, phone.trim(), nowIso());
    const id = Number(info.lastInsertRowid);
    this.audit('supervisor', id, 'create', `إضافة مشرف ${trimmed}`);
    return this.getSupervisor(id) as Supervisor;
  }

  private getSupervisor(id: number): Supervisor | null {
    const row = this.db
      .prepare('SELECT * FROM supervisors WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? mapSupervisorRow(row) : null;
  }

  updateSupervisor(id: number, name: string, phone: string, is_active: boolean): Supervisor {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('اسم المشرف مطلوب');
    const old = this.getSupervisor(id);
    if (!old) throw new Error('المشرف غير موجود');
    this.db
      .prepare('UPDATE supervisors SET name = ?, phone = ?, is_active = ? WHERE id = ?')
      .run(trimmed, phone.trim(), is_active ? 1 : 0, id);
    this.audit('supervisor', id, 'update', `تعديل مشرف ${trimmed}`, old, {
      name: trimmed,
      phone: phone.trim(),
      is_active,
    });
    return this.getSupervisor(id) as Supervisor;
  }

  // ---- Audit log ----

  listAuditLog(limit = 100): AuditLogEntry[] {
    const rows = this.db
      .prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?')
      .all(Math.max(1, Number(limit))) as Record<string, unknown>[];
    return rows.map(mapAuditRow);
  }

  // ---- CSV export ----

  exportCsvString(filters?: WeightFilters): string {
    const rows = this.listWeighings({ ...filters, limit: 100000 });
    const headers = [
      'رقم التذكرة',
      'النوع',
      'الحالة',
      'الاتجاه',
      'رقم اللوحة',
      'رقم المقطورة',
      'اسم السائق',
      'هاتف السائق',
      'الصنف',
      'عدد الوحدات',
      'العميل / المورد',
      'قيمة الأجرة',
      'المشرف',
      'الوزن الأول',
      'وقت الوزن الأول',
      'الوزن الثاني',
      'وقت الوزن الثاني',
      'الوزن الصافي',
      'ملاحظات',
      'تاريخ الإنشاء',
    ];
    const lines: string[] = [headers.map((h) => sanitizeCsvCell(h)).join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.ticket_no,
          r.weigh_type === 'internal' ? 'داخلية' : 'خارجية',
          r.status === 'completed' ? 'مكتملة' : r.status === 'partial' ? 'معلّقة' : 'ملغاة',
          r.direction === null ? '' : r.direction === 'inbound' ? 'وارد' : 'صادر',
          r.plate_number,
          r.trailer_number,
          r.driver_name,
          r.driver_phone,
          r.category_name,
          r.units_count === null ? '' : r.units_count,
          r.customer_supplier,
          r.fee_amount,
          r.supervisor_name,
          r.first_weight,
          r.first_weight_at,
          r.second_weight === null ? '' : r.second_weight,
          r.second_weight_at ?? '',
          r.net_weight === null ? '' : r.net_weight,
          r.notes,
          r.created_at,
        ]
          .map((cell) => sanitizeCsvCell(cell))
          .join(','),
      );
    }
    return `\uFEFF${lines.join('\r\n')}`;
  }
}