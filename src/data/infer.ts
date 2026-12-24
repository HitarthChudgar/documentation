import type { InferredKind, VariableResolvedType } from '../shared/types'

const RADIUS_NAME = /(^|[/.])(radius|radii|corner|rounded)([/.]|$)/i
const FONT_SIZE_NAME = /(^|[/.])(font-size|fontsize|type-size)([/.]|$)/i
const SPACING_NAME =
  /(^|[/.])(space|spacing|gap|padding|margin|inset|size|sizing|width|height|dimension|dimensions)([/.]|$)/i
const OPACITY_NAME = /(^|[/.])(opacity|alpha)([/.]|$)/i

const TYPOGRAPHY_SCOPES = new Set([
  'FONT_SIZE',
  'LINE_HEIGHT',
  'LETTER_SPACING',
  'PARAGRAPH_SPACING',
  'PARAGRAPH_INDENT',
  'FONT_WEIGHT',
])

function hasScope(scopes: string[], scope: string): boolean {
  return scopes.includes(scope)
}

function onlyScopes(scopes: string[], allowed: string[]): boolean {
  if (scopes.length === 0 || scopes.includes('ALL_SCOPES')) return false
  return scopes.every((scope) => allowed.includes(scope))
}

export function inferVariableKind(
  resolvedType: VariableResolvedType,
  name: string,
  scopes: string[],
): InferredKind {
  if (resolvedType === 'COLOR') return 'color'
  if (resolvedType === 'BOOLEAN') return 'boolean'
  if (resolvedType === 'STRING') return 'string'
  if (resolvedType === 'EASING' || resolvedType === 'TIMING') return 'text'

  if (resolvedType !== 'FLOAT') return 'text'

  if (hasScope(scopes, 'CORNER_RADIUS') || RADIUS_NAME.test(name)) return 'radius'
  if (hasScope(scopes, 'FONT_SIZE') || FONT_SIZE_NAME.test(name)) return 'font-size'
  if (
    hasScope(scopes, 'GAP') ||
    hasScope(scopes, 'WIDTH_HEIGHT') ||
    SPACING_NAME.test(name)
  ) {
    return 'spacing'
  }
  if (
    hasScope(scopes, 'OPACITY') ||
    hasScope(scopes, 'COLOR_OPACITY') ||
    OPACITY_NAME.test(name)
  ) {
    return 'opacity'
  }
  if (scopes.some((scope) => TYPOGRAPHY_SCOPES.has(scope))) return 'typography-number'
  if (onlyScopes(scopes, ['STROKE_FLOAT', 'EFFECT_FLOAT'])) return 'number'

  if (scopes.includes('ALL_SCOPES') || scopes.length === 0) return 'ambiguous'
  return 'ambiguous'
}

export function defaultVisualization(kind: InferredKind): Exclude<InferredKind, 'ambiguous'> {
  if (kind === 'ambiguous') return 'number'
  return kind
}
