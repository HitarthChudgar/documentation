import {
  formatHex,
  formatNumber,
  formatOpacity,
  formatRgb,
} from './format'
import type { ColorValue, ResolvedModeValue } from '../shared/types'

function isAlias(value: VariableValue): value is VariableAlias {
  return typeof value === 'object' && value !== null && 'type' in value && value.type === 'VARIABLE_ALIAS'
}

function isComposedColor(value: VariableValue): value is VariableComposedColor {
  return typeof value === 'object' && value !== null && 'color' in value && 'opacity' in value
}

function isRgb(value: VariableValue): value is RGB | RGBA {
  return typeof value === 'object' && value !== null && 'r' in value && 'g' in value && 'b' in value
}

function toColorValue(value: RGB | RGBA): ColorValue {
  return {
    r: value.r,
    g: value.g,
    b: value.b,
    a: 'a' in value && typeof value.a === 'number' ? value.a : 1,
  }
}

function matchingModeId(collection: VariableCollection, preferredName?: string): string {
  if (preferredName) {
    const match = collection.modes.find((mode) => mode.name === preferredName)
    if (match) return match.modeId
  }
  return collection.defaultModeId
}

async function valuesForCollection(
  variable: Variable,
  collection: VariableCollection,
): Promise<{ [modeId: string]: VariableValue }> {
  if (collection.isExtension) {
    return variable.valuesByModeForCollectionAsync(collection)
  }
  return variable.valuesByMode
}

export async function resolveVariableValue(
  variable: Variable,
  collection: VariableCollection,
  modeId: string,
  visited: Set<string> = new Set(),
): Promise<{
  value: VariableValue | null
  aliasId?: string
  aliasName?: string
}> {
  const visitKey = `${variable.id}:${collection.id}:${modeId}`
  if (visited.has(visitKey)) {
    return { value: null }
  }
  visited.add(visitKey)

  const values = await valuesForCollection(variable, collection)
  const raw = values[modeId] ?? values[collection.defaultModeId]
  if (raw === undefined) return { value: null }

  if (isAlias(raw)) {
    const aliased = await figma.variables.getVariableByIdAsync(raw.id)
    if (!aliased) {
      return { value: null, aliasId: raw.id, aliasName: 'Missing alias' }
    }
    const aliasedCollection = await figma.variables.getVariableCollectionByIdAsync(
      aliased.variableCollectionId,
    )
    if (!aliasedCollection) {
      return { value: null, aliasId: aliased.id, aliasName: aliased.name }
    }
    const modeName = collection.modes.find((mode) => mode.modeId === modeId)?.name
    const nextModeId = matchingModeId(aliasedCollection, modeName)
    const resolved = await resolveVariableValue(aliased, aliasedCollection, nextModeId, visited)
    return {
      value: resolved.value,
      aliasId: aliased.id,
      aliasName: aliased.name,
    }
  }

  if (isComposedColor(raw)) {
    let color: ColorValue | null = null
    let aliasId: string | undefined
    let aliasName: string | undefined

    if (isAlias(raw.color)) {
      const aliased = await figma.variables.getVariableByIdAsync(raw.color.id)
      if (aliased) {
        aliasId = aliased.id
        aliasName = aliased.name
        const aliasedCollection = await figma.variables.getVariableCollectionByIdAsync(
          aliased.variableCollectionId,
        )
        if (aliasedCollection) {
          const modeName = collection.modes.find((mode) => mode.modeId === modeId)?.name
          const nextModeId = matchingModeId(aliasedCollection, modeName)
          const resolved = await resolveVariableValue(
            aliased,
            aliasedCollection,
            nextModeId,
            visited,
          )
          if (resolved.value && isRgb(resolved.value)) {
            color = toColorValue(resolved.value)
          }
        }
      }
    } else if (isRgb(raw.color)) {
      color = toColorValue(raw.color)
    }

    let opacity = 1
    if (typeof raw.opacity === 'number') {
      opacity = raw.opacity > 1 ? raw.opacity / 100 : raw.opacity
    } else if (isAlias(raw.opacity)) {
      const aliased = await figma.variables.getVariableByIdAsync(raw.opacity.id)
      if (aliased) {
        const aliasedCollection = await figma.variables.getVariableCollectionByIdAsync(
          aliased.variableCollectionId,
        )
        if (aliasedCollection) {
          const modeName = collection.modes.find((mode) => mode.modeId === modeId)?.name
          const nextModeId = matchingModeId(aliasedCollection, modeName)
          const resolved = await resolveVariableValue(
            aliased,
            aliasedCollection,
            nextModeId,
            visited,
          )
          if (typeof resolved.value === 'number') {
            opacity = resolved.value > 1 ? resolved.value / 100 : resolved.value
          }
        }
      }
    }

    if (!color) return { value: null, aliasId, aliasName }
    return {
      value: { ...color, a: color.a * opacity },
      aliasId,
      aliasName,
    }
  }

  return { value: raw }
}

export function describeResolvedValue(
  resolvedType: VariableResolvedDataType,
  value: VariableValue | null,
): Pick<ResolvedModeValue, 'display' | 'color' | 'number' | 'string' | 'boolean'> {
  if (value === null) {
    return { display: 'Unresolved' }
  }

  if (resolvedType === 'COLOR' && isRgb(value)) {
    const color = toColorValue(value)
    return {
      display: `${formatHex(color)} · ${formatRgb(color)} · ${formatOpacity(color.a)}`,
      color,
    }
  }

  if (typeof value === 'number') {
    return { display: formatNumber(value), number: value }
  }

  if (typeof value === 'string') {
    return { display: value.length > 0 ? value : 'Empty string', string: value }
  }

  if (typeof value === 'boolean') {
    return { display: value ? 'True' : 'False', boolean: value }
  }

  if (typeof value === 'object' && value !== null && 'type' in value) {
    return { display: String(value.type) }
  }

  return { display: 'Unsupported value' }
}
