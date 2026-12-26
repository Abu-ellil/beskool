// Shared types used by both the React renderer (src/) and the Electron
// main/preload processes (electron/). Must stay dependency-free.

export type WeighType = 'internal' | 'external';
export type WeighStatus = 'partial' | 'completed' | 'cancelled';
export type WeighDirection = 'inbound' | 'outbound';
export type ScaleMode = 'manual' | 'serial';
export type PrintCopies = 1 | 2 | 3;

export interface WeightRecord {
  id: number;
  ticket_no: string;
  status: WeighStatus;
  weigh_type: WeighType;
  direction: WeighDirection | null;
  plate_number: string;
  trailer_number: string;
  driver_name: string;
  driver_phone: string;
  category_id: number | null;
  category_name: string;
  units_count: number | null;
  customer_supplier: string;
  fee_amount: number;
  supervisor_id: number | null;
  supervisor_name: string;
  first_weight: number;
  first_weight_at: string;
  second_weight: number | null;
  second_weight_at: string | null;
  net_weight: number | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CreatePartialWeightInput {
  weigh_type: WeighType;
  plate_number: string;
  trailer_number?: string;
  driver_name?: string;
  driver_phone?: string;
  category_id?: number | null;
  units_count?: number | null;
  customer_supplier?: string;
  fee_amount?: number;
  supervisor_id?: number | null;
  first_weight: number;
  notes?: string;
}

export interface CompleteWeightInput {
  second_weight: number;
  units_count?: number | null;
  customer_supplier?: string;
  fee_amount?: number;
  notes?: string;
}

export interface CreateDirectCompletedWeightInput {
  weigh_type: WeighType;
  plate_number: string;
  trailer_number?: string;
  driver_name?: string;
  driver_phone?: string;
  category_id?: number | null;
  units_count?: number | null;
  customer_supplier?: string;
  fee_amount?: number;
  supervisor_id?: number | null;
  first_weight: number;
  second_weight: number;
  notes?: string;
}

export interface UpdateWeightInput {
  weigh_type?: WeighType;
  plate_number?: string;
  trailer_number?: string;
  driver_name?: string;
  driver_phone?: string;
  category_id?: number | null;
  units_count?: number | null;
  customer_supplier?: string;
  fee_amount?: number;
  supervisor_id?: number | null;
  first_weight?: number;
  second_weight?: number | null;
  notes?: string;
}

export interface WeightFilters {
  search?: string;
  status?: WeighStatus | 'all';
  weigh_type?: WeighType | 'all';
  category_id?: number | null;
  supervisor_id?: number | null;
  date_from?: string;
  date_to?: string;
  limit?: number;
}

export interface WeightSummaryStats {
  total_records: number;
  completed_count: number;
  partial_count: number;
  cancelled_count: number;
  today_count: number;
  total_net_weight: number;
  total_fees: number;
}

export interface Category {
  id: number;
  name: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export interface Supervisor {
  id: number;
  name: string;
  phone: string;
  is_active: boolean;
  created_at: string;
}

export interface AppSettings {
  factory_name: string;
  factory_subtitle: string;
  logo_data_url: string | null;
  address: string;
  phone: string;
  tax_or_reg_no: string;
  receipt_prefix: string;
  next_ticket_seq: number;
  default_copies: PrintCopies;
  receipt_footer_note: string;
  scale_mode: ScaleMode;
  serial_port: string;
  baud_rate: number;
  has_default_password: boolean;
}

export interface UpdateSettingsInput {
  factory_name?: string;
  factory_subtitle?: string;
  logo_data_url?: string | null;
  address?: string;
  phone?: string;
  tax_or_reg_no?: string;
  receipt_prefix?: string;
  default_copies?: PrintCopies;
  receipt_footer_note?: string;
  scale_mode?: ScaleMode;
  serial_port?: string;
  baud_rate?: number;
}

export interface AuditLogEntry {
  id: number;
  entity_type: string;
  entity_id: number | null;
  action: string;
  summary: string;
  old_value_json: string | null;
  new_value_json: string | null;
  created_at: string;
}

export interface ScaleStatus {
  connected: boolean;
  mode: ScaleMode;
  message: string;
}

export interface ActionResult {
  ok: boolean;
  message?: string;
  path?: string;
}

export interface BeskoolAPI {
  // Scale
  getScaleStatus(): Promise<ScaleStatus>;

  // Admin auth
  isAdminUnlocked(): Promise<boolean>;
  unlockAdmin(password: string): Promise<ActionResult>;
  lockAdmin(): Promise<void>;
  changeAdminPassword(currentPassword: string, newPassword: string): Promise<ActionResult>;

  // Settings
  getSettings(): Promise<AppSettings>;
  updateSettings(input: UpdateSettingsInput): Promise<AppSettings>;

  // Weighing records
  createPartialWeight(input: CreatePartialWeightInput): Promise<WeightRecord>;
  completeWeight(id: number, input: CompleteWeightInput): Promise<WeightRecord>;
  createDirectCompletedWeight(input: CreateDirectCompletedWeightInput): Promise<WeightRecord>;
  updateWeight(id: number, input: UpdateWeightInput): Promise<WeightRecord>;
  cancelWeight(id: number): Promise<WeightRecord>;
  listWeighings(filters?: WeightFilters): Promise<WeightRecord[]>;
  getWeighing(id: number): Promise<WeightRecord | null>;
  getWeighingSummary(filters?: WeightFilters): Promise<WeightSummaryStats>;

  // Categories
  listCategories(includeInactive?: boolean): Promise<Category[]>;
  createCategory(name: string): Promise<Category>;
  updateCategory(id: number, name: string, is_active: boolean): Promise<Category>;
  reorderCategory(id: number, direction: 'up' | 'down'): Promise<Category[]>;

  // Supervisors
  listSupervisors(includeInactive?: boolean): Promise<Supervisor[]>;
  createSupervisor(name: string, phone?: string): Promise<Supervisor>;
  updateSupervisor(id: number, name: string, phone: string, is_active: boolean): Promise<Supervisor>;

  // Print & Export & Backup
  printReceipt(id: number, copies: PrintCopies, showCopyBadge: boolean): Promise<ActionResult>;
  saveReceiptPdf(id: number, copies: PrintCopies, showCopyBadge: boolean): Promise<ActionResult>;
  exportCsv(filters?: WeightFilters): Promise<ActionResult>;
  createBackup(): Promise<ActionResult>;
  restoreBackup(): Promise<ActionResult>;

  // Audit log
  listAuditLog(limit?: number): Promise<AuditLogEntry[]>;
}
