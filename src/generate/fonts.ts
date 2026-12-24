import { FONTS } from './constants'

const loaded = new Set<string>()

function fontKey(font: FontName): string {
  return `${font.family}::${font.style}`
}

export async function loadFont(font: FontName): Promise<FontName> {
  const key = fontKey(font)
  if (loaded.has(key)) return font

  try {
    await figma.loadFontAsync(font)
    loaded.add(key)
    return font
  } catch {
    if (font.family !== FONTS.regular.family || font.style !== FONTS.regular.style) {
      return loadFont(FONTS.regular)
    }
    throw new Error(`Unable to load font ${font.family} ${font.style}`)
  }
}

export async function loadChromeFonts(): Promise<void> {
  await Promise.all([
    loadFont(FONTS.regular),
    loadFont(FONTS.medium),
    loadFont(FONTS.semibold),
    loadFont(FONTS.bold),
  ])
}
