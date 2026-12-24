import type { ColorValue } from '../shared/types'

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function toRgb255(value: number): number {
  return Math.round(clamp01(value) * 255)
}

export function toHexChannel(value: number): string {
  return toRgb255(value).toString(16).padStart(2, '0').toUpperCase()
}

export function formatHex(color: ColorValue): string {
  if (color.a <= 0) return 'transparent'
  const hex = `#${toHexChannel(color.r)}${toHexChannel(color.g)}${toHexChannel(color.b)}`
  if (color.a < 1) {
    return `${hex}${toHexChannel(color.a)}`
  }
  return hex
}

export function formatAlias(name: string): string {
  return `{${name.replace(/\//g, '.')}}`
}

export function formatPx(value: number): string {
  return `${formatNumber(value)}px`
}

export function formatRem(value: number): string {
  return `${formatNumber(value / 16)}rem`
}

export function isShadeLabel(name: string): boolean {
  return /^\d+$/.test(name) || /^(xs|sm|md|lg|xl|2xl|3xl)$/i.test(name)
}

export function formatRgb(color: ColorValue): string {
  const rgb = `${toRgb255(color.r)}, ${toRgb255(color.g)}, ${toRgb255(color.b)}`
  if (color.a < 1) {
    return `rgba(${rgb}, ${formatOpacity(color.a)})`
  }
  return `rgb(${rgb})`
}

export function formatOpacity(alpha: number): string {
  const percent = Math.round(clamp01(alpha) * 1000) / 10
  return `${percent}%`
}

export function formatNumber(value: number): string {
  if (Number.isInteger(value)) return String(value)
  const rounded = Math.round(value * 10000) / 10000
  return String(rounded)
}

export function formatLineHeight(lineHeight: LineHeight): string {
  if (lineHeight.unit === 'AUTO') return 'Auto'
  if (lineHeight.unit === 'PERCENT') return `${formatNumber(lineHeight.value)}%`
  return `${formatNumber(lineHeight.value)}px`
}

export function formatLetterSpacing(letterSpacing: LetterSpacing): string {
  if (letterSpacing.unit === 'PERCENT') return `${formatNumber(letterSpacing.value)}%`
  return `${formatNumber(letterSpacing.value)}px`
}

export function formatTextCase(textCase: TextCase): string | null {
  switch (textCase) {
    case 'UPPER':
      return 'Uppercase'
    case 'LOWER':
      return 'Lowercase'
    case 'TITLE':
      return 'Title case'
    case 'SMALL_CAPS':
      return 'Small caps'
    case 'SMALL_CAPS_FORCED':
      return 'Small caps forced'
    default:
      return null
  }
}

export function formatTextDecoration(decoration: TextDecoration): string | null {
  switch (decoration) {
    case 'UNDERLINE':
      return 'Underline'
    case 'STRIKETHROUGH':
      return 'Strikethrough'
    default:
      return null
  }
}

function linearize(channel: number): number {
  const value = clamp01(channel)
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

export function relativeLuminance(color: ColorValue): number {
  const alpha = clamp01(color.a)
  const r = color.r * alpha + (1 - alpha)
  const g = color.g * alpha + (1 - alpha)
  const b = color.b * alpha + (1 - alpha)
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b)
}

export function contrastingInk(color: ColorValue): ColorValue {
  return relativeLuminance(color) > 0.45
    ? { r: 0.09, g: 0.09, b: 0.09, a: 1 }
    : { r: 1, g: 1, b: 1, a: 1 }
}
