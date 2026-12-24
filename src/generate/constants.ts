export const PLUGIN_DATA_KEY = 'ds-docs'
export const ROOT_MARKER = 'root'
export const CONTENT_WIDTH = 1200
export const PAGE_PADDING = 56
export const INNER_WIDTH = CONTENT_WIDTH - PAGE_PADDING * 2
export const SECTION_GAP = 48
export const GROUP_GAP = 24
export const ITEM_GAP = 12
export const ROW_GAP = 12
export const CARD_GAP = 16

export const COLORS = {
  canvas: { r: 0.973, g: 0.976, b: 0.976, a: 1 },
  surface: { r: 1, g: 1, b: 1, a: 1 },
  row: { r: 0.965, g: 0.969, b: 0.969, a: 1 },
  ink: { r: 0.11, g: 0.125, b: 0.129, a: 1 },
  muted: { r: 0.42, g: 0.455, b: 0.463, a: 1 },
  faint: { r: 0.58, g: 0.608, b: 0.612, a: 1 },
  line: { r: 0.886, g: 0.898, b: 0.898, a: 1 },
  track: { r: 0.925, g: 0.933, b: 0.933, a: 1 },
  accent: { r: 0.184, g: 0.435, b: 0.451, a: 1 },
  checker: { r: 0.91, g: 0.918, b: 0.918, a: 1 },
  space: { r: 0.925, g: 0.176, b: 0.659, a: 1 },
  radius: { r: 0.976, g: 0.620, b: 0.216, a: 1 },
  grid: { r: 0.965, g: 0.910, b: 0.925, a: 1 },
} as const

export const FONTS = {
  regular: { family: 'Inter', style: 'Regular' } satisfies FontName,
  medium: { family: 'Inter', style: 'Medium' } satisfies FontName,
  semibold: { family: 'Inter', style: 'Semi Bold' } satisfies FontName,
  bold: { family: 'Inter', style: 'Bold' } satisfies FontName,
}
