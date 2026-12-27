import { contrastingInk } from '../../data/format'
import { leafName } from '../../data/hierarchy'
import { COLORS, FONTS } from '../constants'
import { bindFill, bindStroke, setFill } from '../bind'
import { applyMode, createAutoFrame, createText, stretch } from '../primitives'
import { createDroplet } from './color'
import type { GenerateContext } from '../context'
import { selectedModes } from '../context'
import type { BackgroundPresetItem } from '../presets'
import type { CollectionInfo, ColorValue, VariableInfo } from '../../shared/types'

const COLUMN_GAP = 16
const COLUMN_PAD = 24
const COLUMN_MIN = 280
const PREVIEW_MIN = 232
const CHIP_RADIUS = 12
const PREVIEW_RADIUS = 12
const SAMPLE_RADIUS = 8
const SWATCH_SIZE = 20
const TEXT_SPECIMEN = 'The quick brown fox'
const MODE_LIGHT = { r: 1, g: 1, b: 1, a: 1 }
const MODE_DARK = { r: 0.173, g: 0.173, b: 0.173, a: 1 }
const CHIP_LIGHT = { r: 1, g: 1, b: 1, a: 1 }
const CHIP_DARK = { r: 0.22, g: 0.22, b: 0.22, a: 1 }
const LINE_LIGHT = { r: 0.9, g: 0.9, b: 0.9, a: 1 }
const LINE_DARK = { r: 0.32, g: 0.32, b: 0.32, a: 1 }
const MUTED_LIGHT = { r: 0.55, g: 0.55, b: 0.55, a: 1 }
const MUTED_DARK = { r: 0.62, g: 0.62, b: 0.62, a: 1 }

interface ModeTheme {
  dark: boolean
  canvas: ColorValue
  chip: ColorValue
  line: ColorValue
  muted: ColorValue
  ink: ColorValue
}

function colorOf(info: VariableInfo, modeId: string): ColorValue {
  return info.valuesByMode[modeId]?.color ?? { r: 0.85, g: 0.85, b: 0.85, a: 1 }
}

function fillParent(node: FrameNode): void {
  node.layoutSizingHorizontal = 'FILL'
  node.layoutSizingVertical = 'FILL'
}

function isDarkMode(name: string, index: number, total: number): boolean {
  if (/dark|night/i.test(name)) return true
  if (/light|day/i.test(name)) return false
  return total > 1 && index === total - 1
}

function themeFor(name: string, index: number, total: number): ModeTheme {
  const dark = isDarkMode(name, index, total)
  return dark
    ? { dark, canvas: MODE_DARK, chip: CHIP_DARK, line: LINE_DARK, muted: MUTED_DARK, ink: { r: 1, g: 1, b: 1, a: 1 } }
    : { dark, canvas: MODE_LIGHT, chip: CHIP_LIGHT, line: LINE_LIGHT, muted: MUTED_LIGHT, ink: { r: 0.11, g: 0.11, b: 0.11, a: 1 } }
}

function borderBadgeLabel(name: string): string {
  const leaf = leafName(name).replace(/^color[-_]?/i, '')
  if (!leaf || /^border$/i.test(leaf)) return 'Default'
  return leaf
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function splitDisplayName(name: string): { prefix: string; accent: string } {
  const trimmed = name.replace(/[/.]$/, '')
  const slash = trimmed.lastIndexOf('/')
  if (slash >= 0) return { prefix: trimmed.slice(0, slash + 1), accent: trimmed.slice(slash + 1) }
  const hyphen = trimmed.indexOf('-')
  if (hyphen > 0) return { prefix: trimmed.slice(0, hyphen + 1), accent: trimmed.slice(hyphen + 1) }
  return { prefix: '', accent: trimmed }
}

function displayName(info: VariableInfo, modeId: string, name = info.name): string {
  if (name !== info.name) return name
  return info.valuesByMode[modeId]?.aliasName ?? info.name
}

function createDiamond(): VectorNode {
  const icon = figma.createVector()
  icon.name = 'Alias'
  icon.resize(10, 10)
  icon.vectorPaths = [
    {
      windingRule: 'NONZERO',
      data: 'M 5 0 L 10 5 L 5 10 L 0 5 Z',
    },
  ]
  icon.fills = [{ type: 'SOLID', color: { r: 0.72, g: 0.72, b: 0.72 } }]
  icon.strokes = []
  return icon
}

function applyBoundFill(
  context: GenerateContext,
  node: MinimalFillsMixin,
  info: VariableInfo,
  modeId: string,
): void {
  const color = colorOf(info, modeId)
  const variable = context.variables.get(info.id)
  setFill(node, color)
  if (variable) bindFill(node, variable, color)
}

async function createName(info: VariableInfo, modeId: string, theme: ModeTheme, label?: string): Promise<FrameNode> {
  const name = createAutoFrame('Name', 'HORIZONTAL')
  name.itemSpacing = 0
  name.counterAxisAlignItems = 'CENTER'
  const parts = splitDisplayName(displayName(info, modeId, label))
  if (parts.prefix) {
    name.appendChild(
      await createText({
        name: 'Prefix',
        characters: parts.prefix,
        size: 12,
        color: theme.muted,
      }),
    )
  }
  if (parts.accent) {
    name.appendChild(
      await createText({
        name: 'Leaf',
        characters: parts.accent,
        size: 12,
        color: COLORS.space,
      }),
    )
  }
  return name
}

async function createChip(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
  modeId: string,
  theme: ModeTheme,
  label?: string,
): Promise<FrameNode> {
  const collection = context.collections.get(info.collectionId)
  const chip = createAutoFrame('Chip', 'HORIZONTAL')
  chip.itemSpacing = 8
  chip.counterAxisAlignItems = 'CENTER'
  chip.paddingTop = 10
  chip.paddingBottom = 10
  chip.paddingLeft = 12
  chip.paddingRight = 10
  chip.cornerRadius = CHIP_RADIUS
  setFill(chip, theme.chip)
  chip.strokes = [{ type: 'SOLID', color: { r: theme.line.r, g: theme.line.g, b: theme.line.b } }]
  chip.strokeWeight = 1
  chip.strokeAlign = 'INSIDE'
  stretch(chip)

  chip.appendChild(createDroplet())
  if (!label && info.valuesByMode[modeId]?.aliasName) chip.appendChild(createDiamond())
  chip.appendChild(await createName(info, modeId, theme, label))

  const swatch = figma.createFrame()
  swatch.name = 'Swatch'
  swatch.resize(SWATCH_SIZE, SWATCH_SIZE)
  swatch.cornerRadius = 6
  swatch.clipsContent = true
  swatch.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: theme.dark ? 0.2 : 0.08 }]
  swatch.strokeWeight = 1
  swatch.strokeAlign = 'INSIDE'
  if (collection) applyMode(swatch, collection, modeId)
  applyBoundFill(context, swatch, info, modeId)
  chip.appendChild(swatch)
  return chip
}

async function createTextPreview(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
  modeId: string,
): Promise<TextNode> {
  const collection = context.collections.get(collectionInfo.id)
  const specimen = await createText({
    name: 'Specimen',
    characters: TEXT_SPECIMEN,
    font: FONTS.medium,
    size: 28,
    color: colorOf(info, modeId),
  })
  if (collection) applyMode(specimen, collection, modeId)
  applyBoundFill(context, specimen, info, modeId)
  return specimen
}

async function createSampleBox(
  context: GenerateContext,
  info: VariableInfo,
  collection: VariableCollection | undefined,
  modeId: string,
  fill: boolean,
): Promise<FrameNode> {
  const color = colorOf(info, modeId)
  const sample = createAutoFrame('Sample', 'HORIZONTAL')
  sample.primaryAxisAlignItems = 'CENTER'
  sample.counterAxisAlignItems = 'CENTER'
  sample.paddingTop = 20
  sample.paddingBottom = 20
  sample.paddingLeft = 20
  sample.paddingRight = 20
  sample.cornerRadius = SAMPLE_RADIUS
  sample.resize(72, 72)
  sample.primaryAxisSizingMode = 'FIXED'
  sample.counterAxisSizingMode = 'FIXED'
  if (collection) applyMode(sample, collection, modeId)
  if (fill) applyBoundFill(context, sample, info, modeId)
  else sample.fills = []
  const ink = contrastingInk(color)
  sample.strokes = [
    {
      type: 'SOLID',
      color: { r: ink.r, g: ink.g, b: ink.b },
      opacity: 0.16,
    },
  ]
  sample.strokeWeight = 1
  sample.strokeAlign = 'INSIDE'
  sample.appendChild(
    await createText({
      name: 'Label',
      characters: 'Aa',
      font: FONTS.medium,
      size: 22,
      color: contrastingInk(color),
    }),
  )
  return sample
}

async function createBackgroundPreview(
  context: GenerateContext,
  item: BackgroundPresetItem,
  collectionInfo: CollectionInfo,
  modeId: string,
): Promise<FrameNode> {
  const collection = context.collections.get(collectionInfo.id)
  const preview = createAutoFrame('Preview', item.states.length > 0 ? 'HORIZONTAL' : 'VERTICAL')
  preview.cornerRadius = PREVIEW_RADIUS
  preview.clipsContent = true
  preview.counterAxisAlignItems = item.states.length > 0 ? 'CENTER' : 'MIN'
  preview.minWidth = PREVIEW_MIN
  stretch(preview)
  if (collection) applyMode(preview, collection, modeId)
  applyBoundFill(context, preview, item.base, modeId)

  if (item.states.length === 0) {
    preview.paddingTop = 24
    preview.paddingBottom = 24
    preview.paddingLeft = 24
    preview.paddingRight = 24
    preview.appendChild(await createSampleBox(context, item.base, collection, modeId, false))
    return preview
  }

  const previewHeight = Math.max(120, item.states.length * 40)
  preview.itemSpacing = 0
  preview.counterAxisAlignItems = 'MIN'
  preview.resize(PREVIEW_MIN, previewHeight)
  preview.primaryAxisSizingMode = 'FIXED'
  preview.counterAxisSizingMode = 'FIXED'

  const sampleColor = colorOf(item.base, modeId)
  const sample = createAutoFrame('Sample', 'HORIZONTAL')
  sample.primaryAxisAlignItems = 'CENTER'
  sample.counterAxisAlignItems = 'CENTER'
  if (collection) applyMode(sample, collection, modeId)
  applyBoundFill(context, sample, item.base, modeId)
  sample.appendChild(
    await createText({
      name: 'Label',
      characters: 'Aa',
      font: FONTS.medium,
      size: 22,
      color: contrastingInk(sampleColor),
    }),
  )
  preview.appendChild(sample)
  fillParent(sample)

  const states = createAutoFrame('States', 'VERTICAL')
  states.itemSpacing = 0
  preview.appendChild(states)
  fillParent(states)
  for (const state of item.states) {
    const row = createAutoFrame('State', 'HORIZONTAL')
    row.primaryAxisAlignItems = 'CENTER'
    row.counterAxisAlignItems = 'CENTER'
    if (collection) applyMode(row, collection, modeId)
    applyBoundFill(context, row, state.variable, modeId)
    row.appendChild(
      await createText({
        name: 'Label',
        characters: state.label,
        size: 12,
        color: contrastingInk(colorOf(state.variable, modeId)),
      }),
    )
    states.appendChild(row)
    fillParent(row)
  }
  return preview
}

async function createBorderPreview(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
  modeId: string,
  theme: ModeTheme,
): Promise<FrameNode> {
  const collection = context.collections.get(collectionInfo.id)
  const preview = createAutoFrame('Preview', 'VERTICAL')
  preview.primaryAxisAlignItems = 'CENTER'
  preview.counterAxisAlignItems = 'CENTER'
  preview.paddingTop = 28
  preview.paddingBottom = 28
  preview.paddingLeft = 24
  preview.paddingRight = 24
  preview.cornerRadius = PREVIEW_RADIUS
  preview.minWidth = PREVIEW_MIN
  preview.fills = []
  preview.strokes = [{ type: 'SOLID', color: { r: theme.line.r, g: theme.line.g, b: theme.line.b } }]
  preview.strokeWeight = 1
  preview.strokeAlign = 'INSIDE'
  preview.dashPattern = [6, 4]
  stretch(preview)

  const innerWidth = PREVIEW_MIN - 48
  const stage = figma.createFrame()
  stage.name = 'Stage'
  stage.layoutMode = 'NONE'
  stage.fills = []
  stage.clipsContent = false
  stage.resize(innerWidth, 28)
  stretch(stage)

  const line = figma.createRectangle()
  line.name = 'Line'
  line.resize(innerWidth, 1)
  line.x = 0
  line.y = 14
  line.fills = []
  line.strokeWeight = 1
  line.strokeAlign = 'CENTER'
  if (collection) applyMode(line, collection, modeId)
  const borderColor = colorOf(info, modeId)
  const borderVariable = context.variables.get(info.id)
  line.strokes = [{ type: 'SOLID', color: { r: borderColor.r, g: borderColor.g, b: borderColor.b }, opacity: borderColor.a ?? 1 }]
  if (borderVariable) bindStroke(line, borderVariable, borderColor)
  stage.appendChild(line)

  const badge = createAutoFrame('Badge', 'HORIZONTAL')
  badge.paddingTop = 4
  badge.paddingBottom = 4
  badge.paddingLeft = 10
  badge.paddingRight = 10
  badge.cornerRadius = 999
  setFill(badge, COLORS.space)
  badge.appendChild(
    await createText({
      name: 'Label',
      characters: borderBadgeLabel(info.name),
      font: FONTS.medium,
      size: 11,
      color: { r: 1, g: 1, b: 1, a: 1 },
    }),
  )
  stage.appendChild(badge)
  badge.x = Math.max(0, (stage.width - badge.width) / 2)
  badge.y = Math.max(0, (stage.height - badge.height) / 2)

  preview.appendChild(stage)
  const lineWidth = Math.max(preview.width - preview.paddingLeft - preview.paddingRight, badge.width)
  stage.resize(lineWidth, 28)
  line.resize(lineWidth, 1)
  badge.x = Math.max(0, (lineWidth - badge.width) / 2)
  return preview
}

async function createModeColumn(
  context: GenerateContext,
  collectionInfo: CollectionInfo,
  mode: { id: string; name: string },
  index: number,
  total: number,
  buildPreview: (theme: ModeTheme) => Promise<SceneNode>,
  chipInfo: VariableInfo,
  chipLabel?: string,
): Promise<FrameNode> {
  const collection = context.collections.get(collectionInfo.id)
  const theme = themeFor(mode.name, index, total)
  const column = createAutoFrame('Mode', 'VERTICAL')
  column.itemSpacing = 16
  column.paddingTop = COLUMN_PAD
  column.paddingBottom = COLUMN_PAD
  column.paddingLeft = COLUMN_PAD
  column.paddingRight = COLUMN_PAD
  column.cornerRadius = 16
  column.minWidth = COLUMN_MIN
  setFill(column, theme.canvas)
  if (collection) applyMode(column, collection, mode.id)

  column.appendChild(
    await createText({
      name: 'Label',
      characters: /mode$/i.test(mode.name) ? mode.name.toUpperCase() : `${mode.name} mode`.toUpperCase(),
      font: FONTS.medium,
      size: 11,
      color: theme.muted,
    }),
  )
  column.appendChild(await createChip(context, chipInfo, collectionInfo, mode.id, theme, chipLabel))
  const preview = await buildPreview(theme)
  column.appendChild(preview)
  if ('layoutSizingHorizontal' in preview) preview.layoutSizingHorizontal = 'FILL'
  return column
}

async function createPresetCard(
  context: GenerateContext,
  collectionInfo: CollectionInfo,
  chipInfo: VariableInfo,
  buildPreview: (modeId: string, theme: ModeTheme) => Promise<SceneNode>,
  chipLabel?: string,
): Promise<FrameNode> {
  const modes = selectedModes(context, collectionInfo)
  const card = createAutoFrame('Card', 'HORIZONTAL')
  card.itemSpacing = COLUMN_GAP
  card.counterAxisAlignItems = 'MIN'

  for (const [index, mode] of modes.entries()) {
    card.appendChild(
      await createModeColumn(
        context,
        collectionInfo,
        mode,
        index,
        modes.length,
        (theme) => buildPreview(mode.id, theme),
        chipInfo,
        chipLabel,
      ),
    )
  }
  return card
}

export async function createTextPresetCard(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  return createPresetCard(context, collectionInfo, info, (modeId) =>
    createTextPreview(context, info, collectionInfo, modeId),
  )
}

export async function createBackgroundPresetCard(
  context: GenerateContext,
  item: BackgroundPresetItem,
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  return createPresetCard(
    context,
    collectionInfo,
    item.base,
    (modeId) => createBackgroundPreview(context, item, collectionInfo, modeId),
    item.name,
  )
}

export async function createBorderPresetCard(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  return createPresetCard(context, collectionInfo, info, (modeId, theme) =>
    createBorderPreview(context, info, collectionInfo, modeId, theme),
  )
}
