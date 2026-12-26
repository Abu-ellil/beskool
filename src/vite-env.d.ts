/// <reference types="vite/client" />

import type { BeskoolAPI } from './shared/types';

declare global {
  interface Window {
    beskool: BeskoolAPI;
  }
}

export {};