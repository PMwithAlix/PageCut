export const LIMITS = {
  maxFileBytes: 1024 * 1024 * 1024,
  warnFileBytes: 200 * 1024 * 1024,
  maxViewPages: 20_000,
  maxExportPages: 5_000,
  maxOutlineNodes: 2_000,
  maxSearchHits: 100,
  maxSearchPages: 5_000,
  maxHistory: 200,
  maxRecents: 12,
  maxNameLength: 80,
  maxLabelLength: 70,
  maxOffset: 100_000,
  maxPageToken: 1_000_000,
  thumbnailCache: 36,
  maxIpcString: 4_096,
  maxRangeText: 20_000,
  maxLogLength: 1_500
} as const

export const EXTERNAL_SITES = {
  chatgpt: 'https://chatgpt.com/',
  gemini: 'https://gemini.google.com/',
  notebooklm: 'https://notebooklm.google.com/'
} as const

export type ExternalSite = keyof typeof EXTERNAL_SITES
