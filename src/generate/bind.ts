import type { ColorValue } from '../shared/types'

export function solidPaint(color: ColorValue): SolidPaint {
  return {
    type: 'SOLID',
    color: { r: color.r, g: color.g, b: color.b },
    opacity: color.a ?? 1,
  }
}

export function bindFill(node: MinimalFillsMixin, variable: Variable, fallback: ColorValue): void {
  const paint = figma.variables.setBoundVariableForPaint(solidPaint(fallback), 'color', variable)
  node.fills = [paint]
}

export function bindStroke(node: MinimalStrokesMixin, variable: Variable, fallback: ColorValue): void {
  const paint = figma.variables.setBoundVariableForPaint(solidPaint(fallback), 'color', variable)
  node.strokes = [paint]
}

export function setFill(node: MinimalFillsMixin, color: ColorValue): void {
  node.fills = [solidPaint(color)]
}

export function tryBind(
  node: SceneNode & { setBoundVariable?: (field: VariableBindableNodeField, variable: Variable | null) => void },
  field: VariableBindableNodeField,
  variable: Variable,
): boolean {
  if (!('setBoundVariable' in node) || typeof node.setBoundVariable !== 'function') {
    return false
  }
  try {
    node.setBoundVariable(field, variable)
    return true
  } catch {
    return false
  }
}
