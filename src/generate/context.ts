import type { Catalog, GenerateRequest, Visualization } from '../shared/types'
import { defaultVisualization } from '../data/infer'

export interface GenerateContext {
  request: GenerateRequest
  catalog: Catalog
  collections: Map<string, VariableCollection>
  variables: Map<string, Variable>
  styles: Map<string, TextStyle>
}

export function visualizationFor(
  context: GenerateContext,
  variableId: string,
  inferredKind: Catalog['variables'][number]['inferredKind'],
): Visualization {
  return context.request.visualizations[variableId] ?? defaultVisualization(inferredKind)
}

export function selectedModes(
  context: GenerateContext,
  collection: CollectionInfoLike,
): Array<{ id: string; name: string }> {
  const selected = context.request.modeIdsByCollection[collection.id]
  if (selected && selected.length > 0) {
    return collection.modes.filter((mode) => selected.includes(mode.id))
  }
  const fallback = collection.modes.find((mode) => mode.id === collection.defaultModeId)
  return fallback ? [fallback] : collection.modes.slice(0, 1)
}

interface CollectionInfoLike {
  id: string
  defaultModeId: string
  modes: Array<{ id: string; name: string }>
}
