import { compareLabels, leafName } from '../data/hierarchy'
import type { ColorPreset, VariableInfo } from '../shared/types'

const TEXT_NAME = /(^|[/.])(text|fg|foreground|icon)([/.]|$)|(^|[-_/])(text|fg|foreground)([-_/]|$)/i
const BACKGROUND_NAME = /(^|[/.])(bg|background|surface|fill)([/.]|$)|(^|[-_/])(bg|background|surface)([-_/]|$)/i
const BORDER_NAME = /(^|[/.])(border|stroke|outline|divider)([/.]|$)|(^|[-_/])(border|stroke|outline|divider)([-_/]|$)/i
const STATE_LEAF = /^(.*?)[-_/](hover|press|pressed|active|focus|selected|disabled|secondary|tertiary)$/i
const STATE_PATH = /^(hover|press|pressed|active|focus|selected|disabled|secondary|tertiary)$/i
const INTERACTIVE_STATE = /^(hover|press|pressed|active|focus|selected|disabled)$/i
const STATE_ORDER = ['hover', 'press', 'pressed', 'active', 'focus', 'selected', 'disabled', 'secondary', 'tertiary']

export interface BackgroundPresetItem {
  base: VariableInfo
  states: Array<{ label: string; variable: VariableInfo }>
}

function hasScope(scopes: string[], scope: string): boolean {
  return scopes.includes(scope)
}

function scopedOnly(scopes: string[], allowed: string[]): boolean {
  if (scopes.length === 0 || scopes.includes('ALL_SCOPES')) return false
  return scopes.every((scope) => allowed.includes(scope))
}

export function classifyColorPreset(variable: VariableInfo): ColorPreset | null {
  if (variable.resolvedType !== 'COLOR') return null
  const name = variable.name
  const scopes = variable.scopes

  if (BORDER_NAME.test(name) || scopedOnly(scopes, ['STROKE_COLOR'])) return 'border'
  if (TEXT_NAME.test(name) || scopedOnly(scopes, ['TEXT_FILL'])) return 'text'
  if (
    BACKGROUND_NAME.test(name) ||
    scopedOnly(scopes, ['FRAME_FILL']) ||
    scopedOnly(scopes, ['SHAPE_FILL']) ||
    scopedOnly(scopes, ['FRAME_FILL', 'SHAPE_FILL'])
  ) {
    return 'background'
  }

  if (hasScope(scopes, 'STROKE_COLOR') && !hasScope(scopes, 'TEXT_FILL') && !hasScope(scopes, 'FRAME_FILL')) {
    return 'border'
  }
  if (hasScope(scopes, 'TEXT_FILL') && !hasScope(scopes, 'FRAME_FILL') && !hasScope(scopes, 'SHAPE_FILL')) {
    return 'text'
  }
  if ((hasScope(scopes, 'FRAME_FILL') || hasScope(scopes, 'SHAPE_FILL')) && !hasScope(scopes, 'TEXT_FILL')) {
    return 'background'
  }

  return null
}

function pathPrefix(name: string): string {
  const leaf = leafName(name)
  if (name.endsWith(leaf)) return name.slice(0, name.length - leaf.length)
  return ''
}

export function backgroundStateOf(name: string): { baseName: string; label: string } | null {
  const parts = name.split(/[/.]/).filter(Boolean)
  const leaf = parts[parts.length - 1] ?? name
  if (parts.length > 1 && STATE_PATH.test(leaf)) {
    const separator = name.includes('/') ? '/' : '.'
    return {
      baseName: parts.slice(0, -1).join(separator),
      label: `-${leaf.toLowerCase()}`,
    }
  }

  const match = leaf.match(STATE_LEAF)
  if (!match?.[1] || !match[2]) return null
  return {
    baseName: `${pathPrefix(name)}${match[1]}`,
    label: `-${match[2].toLowerCase()}`,
  }
}

export function groupBackgroundPresets(variables: VariableInfo[]): BackgroundPresetItem[] {
  const byName = new Map(variables.map((variable) => [variable.name, variable]))
  const consumed = new Set<string>()
  const grouped: BackgroundPresetItem[] = []

  const sorted = [...variables].sort((left, right) => compareLabels(left.name, right.name))
  for (const variable of sorted) {
    if (consumed.has(variable.id)) continue
    const state = backgroundStateOf(variable.name)
    if (state && byName.has(state.baseName)) continue

    const states = sorted
      .map((candidate) => {
        const info = backgroundStateOf(candidate.name)
        if (!info || info.baseName !== variable.name) return null
        return { label: info.label, variable: candidate }
      })
      .filter((entry): entry is { label: string; variable: VariableInfo } => entry !== null)

    for (const stateItem of states) consumed.add(stateItem.variable.id)
    consumed.add(variable.id)
    grouped.push({
      base: variable,
      states: states.sort((left, right) => stateRank(left.label) - stateRank(right.label)),
    })
  }

  return grouped
}

function stateRank(label: string): number {
  const name = label.replace(/^-/, '').toLowerCase()
  const index = STATE_ORDER.indexOf(name)
  return index === -1 ? STATE_ORDER.length : index
}

function isInteractiveState(label: string): boolean {
  return INTERACTIVE_STATE.test(label.replace(/^-/, ''))
}

export function groupInteractivePresets(variables: VariableInfo[]): BackgroundPresetItem[] {
  return groupBackgroundPresets(variables).filter((item) => item.states.some((state) => isInteractiveState(state.label)))
}

export function enabledPresets(presets: ColorPreset[] | undefined): Set<ColorPreset> {
  return new Set(presets ?? [])
}
