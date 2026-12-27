import { compareLabels, leafName } from '../data/hierarchy'
import type { ColorPreset, VariableInfo } from '../shared/types'

const TEXT_NAME = /(^|[/.])(text|fg|foreground|icon)([/.]|$)|(^|[-_/])(text|fg|foreground)([-_/]|$)/i
const BACKGROUND_NAME = /(^|[/.])(bg|background|surface|fill)([/.]|$)|(^|[-_/])(bg|background|surface)([-_/]|$)/i
const BORDER_NAME = /(^|[/.])(border|stroke|outline|divider)([/.]|$)|(^|[-_/])(border|stroke|outline|divider)([-_/]|$)/i
const STATE_LEAF = /^(.*?)[-_/](hover|press|pressed|active|focus|selected|disabled|secondary|tertiary)$/i
const STATE_PATH = /^(hover|press|pressed|active|focus|selected|disabled|secondary|tertiary)$/i
const STATE_ORDER = ['hover', 'press', 'pressed', 'active', 'focus', 'selected', 'disabled', 'secondary', 'tertiary']

export interface BackgroundPresetItem {
  base: VariableInfo
  states: Array<{ label: string; variable: VariableInfo }>
  name?: string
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

function parentPath(name: string): string {
  return pathPrefix(name).replace(/[/.]$/, '')
}

function normalizeName(name: string): string {
  return name.replace(/^[/.]+/, '')
}

function namesMatch(left: string, right: string): boolean {
  return left === right || normalizeName(left) === normalizeName(right)
}

export function backgroundStateOf(name: string): { baseName: string; label: string } | null {
  const leaf = leafName(name)
  const parent = parentPath(name)
  if (parent && STATE_PATH.test(leaf)) {
    return {
      baseName: parent,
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

function defaultGroupOf(name: string): string | null {
  const leaf = leafName(name)
  const parent = parentPath(name)
  if (parent && /^default$/i.test(leaf)) return parent
  return null
}

function findBase(variables: VariableInfo[], group: string): VariableInfo | undefined {
  return (
    variables.find((variable) => namesMatch(variable.name, group)) ??
    variables.find((variable) => defaultGroupOf(variable.name) !== null && namesMatch(defaultGroupOf(variable.name) ?? '', group))
  )
}

export function groupBackgroundPresets(variables: VariableInfo[]): BackgroundPresetItem[] {
  const consumed = new Set<string>()
  const grouped: BackgroundPresetItem[] = []
  const sorted = [...variables].sort((left, right) => compareLabels(left.name, right.name))

  for (const variable of sorted) {
    if (consumed.has(variable.id)) continue

    const state = backgroundStateOf(variable.name)
    if (state && findBase(sorted, state.baseName)) continue

    const defaultGroup = defaultGroupOf(variable.name)
    const group = defaultGroup ?? variable.name
    const base = defaultGroup ? variable : (findBase(sorted, variable.name) ?? variable)
    if (consumed.has(base.id)) continue

    const states = sorted
      .map((candidate) => {
        const info = backgroundStateOf(candidate.name)
        if (!info) return null
        if (!namesMatch(info.baseName, group) && !namesMatch(info.baseName, base.name)) return null
        return { label: info.label, variable: candidate }
      })
      .filter((entry): entry is { label: string; variable: VariableInfo } => entry !== null)

    for (const stateItem of states) consumed.add(stateItem.variable.id)
    consumed.add(base.id)
    if (defaultGroup) consumed.add(variable.id)
    grouped.push({
      base,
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

function interactiveGroupKey(name: string): string {
  return parentPath(name) || name
}

function interactiveBase(items: VariableInfo[]): VariableInfo {
  const base = items.find((variable) => /^default$/i.test(leafName(variable.name))) ?? items[0]
  if (!base) throw new Error('Interactive group is empty')
  return base
}

export function groupInteractivePresets(variables: VariableInfo[]): BackgroundPresetItem[] {
  const groups = new Map<string, VariableInfo[]>()
  const colors = variables
    .filter((variable) => variable.resolvedType === 'COLOR')
    .sort((left, right) => compareLabels(left.name, right.name))

  for (const variable of colors) {
    const key = interactiveGroupKey(variable.name)
    const items = groups.get(key) ?? []
    items.push(variable)
    groups.set(key, items)
  }

  return [...groups.entries()]
    .sort((left, right) => compareLabels(left[0], right[0]))
    .map(([name, items]) => {
      const sorted = [...items].sort((left, right) => compareLabels(leafName(left.name), leafName(right.name)))
      return {
        base: interactiveBase(sorted),
        name,
        states: sorted.map((variable) => ({
          label: leafName(variable.name),
          variable,
        })),
      }
    })
}

export function enabledPresets(presets: ColorPreset[] | undefined): Set<ColorPreset> {
  return new Set(presets ?? [])
}
