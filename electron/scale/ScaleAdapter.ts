// Scale adapter layer: manual entry today, serial RS-232/COM stub for later.
import type { ScaleMode, ScaleStatus } from '../../src/shared/types';

export interface ScaleReading {
  weight: number;
  stable: boolean;
  unit: string;
  at: string;
}

export interface ScaleAdapter {
  getStatus(): Promise<ScaleStatus>;
  read(): Promise<ScaleReading | null>;
}

export class ManualScaleAdapter implements ScaleAdapter {
  async getStatus(): Promise<ScaleStatus> {
    return { connected: true, mode: 'manual', message: 'إدخال يدوي' };
  }

  async read(): Promise<ScaleReading | null> {
    return null;
  }
}

export class SerialScaleAdapter implements ScaleAdapter {
  constructor(
    public readonly portPath: string,
    public readonly baudRate: number,
  ) {}

  async getStatus(): Promise<ScaleStatus> {
    // Future RS-232/COM driver: open portPath at baudRate and poll weight.
    return {
      connected: false,
      mode: 'serial',
      message: `لم يتم توصيل الميزان على ${this.portPath || 'منفذ غير محدد'} (${this.baudRate} baud)`,
    };
  }

  async read(): Promise<ScaleReading | null> {
    return null;
  }
}

export function createScaleAdapter(
  mode: ScaleMode,
  portPath?: string,
  baudRate?: number,
): ScaleAdapter {
  if (mode === 'serial') {
    return new SerialScaleAdapter(portPath ?? '', baudRate ?? 9600);
  }
  return new ManualScaleAdapter();
}