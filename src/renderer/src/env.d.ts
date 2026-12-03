/// <reference types="vite/client" />

import type { PageCutApi } from '../../preload/api'

declare global {
  interface Window {
    pagecut: PageCutApi
  }
}

export {}
