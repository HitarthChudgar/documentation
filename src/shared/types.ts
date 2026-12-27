export type VariableResolvedType =
  | 'BOOLEAN'
  | 'COLOR'
  | 'EASING'
  | 'FLOAT'
  | 'STRING'
  | 'TIMING'

export type Visualization =
  | 'color'
  | 'spacing'
  | 'radius'
  | 'opacity'
  | 'font-size'
  | 'typography-number'
  | 'number'
  | 'string'
  | 'boolean'
  | 'text'

export type InferredKind = Visualization | 'ambiguous'

export interface ModeInfo {
  id: string
  name: string
}

export interface CollectionInfo {
  id: string
  name: string
  modes: ModeInfo[]
  defaultModeId: string
  hiddenFromPublishing: boolean
  isExtension: boolean
}

export interface ColorValue {
  r: number
  g: number
  b: number
  a: number
}

export interface ResolvedModeValue {
  modeId: string
  modeName: string
  aliasId?: string
  aliasName?: string
  display: string
  color?: ColorValue
  number?: number
  string?: string
  boolean?: boolean
}

export interface VariableInfo {
  id: string
  name: string
  collectionId: string
  collectionName: string
  resolvedType: VariableResolvedType
  description: string
  scopes: string[]
  hiddenFromPublishing: boolean
  inferredKind: InferredKind
  valuesByMode: Record<string, ResolvedModeValue>
}

export interface TextStyleInfo {
  id: string
  name: string
  description: string
  fontFamily: string
  fontStyle: string
  fontSize: number
  lineHeight: string
  letterSpacing: string
  textCase: string
  textDecoration: string
}

export interface Catalog {
  fileName: string
  collections: CollectionInfo[]
  variables: VariableInfo[]
  textStyles: TextStyleInfo[]
}

export type OutputMode = 'documentation' | 'swatches' | 'props'

export interface ComponentPropInfo {
  name: string
  kind: string
  type: string
  defaultValue: string
}

export interface ComponentPropsInfo {
  id: string
  name: string
  props: ComponentPropInfo[]
}

export type ColorPreset = 'text' | 'background' | 'border' | 'interactive'

export interface GenerateRequest {
  variableIds: string[]
  textStyleIds: string[]
  modeIdsByCollection: Record<string, string[]>
  visualizations: Record<string, Visualization>
  outputMode: OutputMode
  presets: ColorPreset[]
}

export type PluginMessage =
  | { type: 'catalog'; catalog: Catalog }
  | { type: 'component-selection'; components: ComponentPropsInfo[] }
  | { type: 'progress'; message: string }
  | { type: 'error'; message: string }
  | { type: 'done'; refreshed: boolean }

export type UiMessage =
  | { type: 'ui-ready' }
  | { type: 'generate'; payload: GenerateRequest }
  | { type: 'cancel' }
