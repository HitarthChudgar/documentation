import { formatAlias, formatHex, isShadeLabel } from '../../data/format'
import { compareLabels, leafName, splitName } from '../../data/hierarchy'
import { COLORS, FONTS, INNER_WIDTH, ROW_GAP } from '../constants'
import { bindFill, setFill } from '../bind'
import { createRow, createStack } from '../chrome'
import { applyMode, createAutoFrame, createRect, createText, grow, lockWidthHugHeight, stretch } from '../primitives'
import type { GenerateContext } from '../context'
import { selectedModes } from '../context'
import type { CollectionInfo, VariableInfo } from '../../shared/types'

const SWATCH_WIDTH = 128
const SWATCH_HEIGHT = 40
const HEX_WIDTH = 108
const NAME_WIDTH = 260

function colorOf(info: VariableInfo, modeId: string) {
  return info.valuesByMode[modeId]?.color ?? { r: 0.85, g: 0.85, b: 0.85, a: 1 }
}

async function createBoundSwatch(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
  modeId: string,
  width: number,
  height: number,
  radius = 6,
): Promise<FrameNode> {
  const variable = context.variables.get(info.id)
  const collection = context.collections.get(info.collectionId)
  const color = colorOf(info, modeId)
  const frame = figma.createFrame()
  frame.name = 'Swatch'
  frame.resize(width, height)
  frame.cornerRadius = radius
  frame.clipsContent = true
  setFill(frame, COLORS.checker)
  frame.strokes = [{ type: 'SOLID', color: { r: COLORS.line.r, g: COLORS.line.g, b: COLORS.line.b } }]
  frame.strokeWeight = 1
  frame.strokeAlign = 'INSIDE'
  if (collection) applyMode(frame, collection, modeId)

  const fill = createRect('Fill', width, height, color)
  if (variable) bindFill(fill, variable, color)
  frame.appendChild(fill)
  return frame
}

function looksLikePalette(variables: VariableInfo[]): boolean {
  if (variables.length < 4) return false
  const shades = variables.filter((variable) => isShadeLabel(leafName(variable.name)))
  return shades.length >= Math.ceil(variables.length * 0.6)
}

function shadeSort(a: VariableInfo, b: VariableInfo): number {
  return compareLabels(leafName(a.name), leafName(b.name))
}

async function createPaletteCell(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
  width: number,
): Promise<FrameNode> {
  const modes = selectedModes(context, collectionInfo)
  const mode = modes[0]
  const cell = createStack(info.name, width, 6)

  const swatch = await createBoundSwatch(
    context,
    info,
    collectionInfo,
    mode?.id ?? collectionInfo.defaultModeId,
    width,
    56,
    4,
  )
  cell.appendChild(swatch)
  stretch(swatch)

  const value = mode ? info.valuesByMode[mode.id] : undefined
  const name = await createText({
    characters: leafName(info.name),
    font: FONTS.medium,
    size: 10,
    width,
  })
  cell.appendChild(name)
  stretch(name)

  const hex = await createText({
    characters: value?.color ? formatHex(value.color) : 'Unresolved',
    size: 10,
    color: COLORS.muted,
    width,
  })
  cell.appendChild(hex)
  stretch(hex)

  if (value?.aliasName) {
    const alias = await createText({
      characters: formatAlias(value.aliasName),
      size: 9,
      color: COLORS.faint,
      width,
    })
    cell.appendChild(alias)
    stretch(alias)
  }
  return cell
}

export async function createPaletteGroup(
  context: GenerateContext,
  variables: VariableInfo[],
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const sorted = [...variables].sort(shadeSort)
  const columns = Math.min(sorted.length, 10)
  const gap = 8
  const cellWidth = Math.floor((INNER_WIDTH - gap * (columns - 1)) / columns)
  const group = createAutoFrame('Palette', 'HORIZONTAL')
  group.itemSpacing = gap
  group.layoutWrap = 'WRAP'
  group.counterAxisSpacing = 16
  lockWidthHugHeight(group, INNER_WIDTH)

  for (const variable of sorted) {
    group.appendChild(await createPaletteCell(context, variable, collectionInfo, cellWidth))
  }
  return group
}

export async function createSemanticColorRow(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const modes = selectedModes(context, collectionInfo)
  const row = createRow(info.name, INNER_WIDTH)
  const primary = modes[0]
  const value = primary ? info.valuesByMode[primary.id] : undefined

  if (modes.length <= 1) {
    row.appendChild(
      await createBoundSwatch(
        context,
        info,
        collectionInfo,
        primary?.id ?? collectionInfo.defaultModeId,
        SWATCH_WIDTH,
        SWATCH_HEIGHT,
        6,
      ),
    )
  } else {
    const swatches = createAutoFrame('Modes', 'HORIZONTAL')
    swatches.itemSpacing = 8
    swatches.counterAxisAlignItems = 'CENTER'
    for (const mode of modes) {
      const column = createAutoFrame(mode.name, 'VERTICAL')
      column.itemSpacing = 4
      column.counterAxisAlignItems = 'CENTER'
      column.appendChild(await createBoundSwatch(context, info, collectionInfo, mode.id, 72, 36, 6))
      column.appendChild(
        await createText({
          characters: mode.name,
          size: 10,
          color: COLORS.faint,
        }),
      )
      swatches.appendChild(column)
    }
    row.appendChild(swatches)
  }

  row.appendChild(
    await createText({
      characters: value?.color ? formatHex(value.color) : 'Unresolved',
      font: FONTS.medium,
      size: 12,
      color: COLORS.accent,
      width: HEX_WIDTH,
    }),
  )

  const name = await createText({
    characters: info.name,
    font: FONTS.medium,
    size: 12,
    width: NAME_WIDTH,
  })
  row.appendChild(name)

  const alias = await createText({
    characters: value?.aliasName ? formatAlias(value.aliasName) : '',
    size: 12,
    color: COLORS.muted,
    width: 280,
  })
  row.appendChild(alias)
  grow(alias)

  return row
}

export async function createColorGroup(
  context: GenerateContext,
  variables: VariableInfo[],
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  if (looksLikePalette(variables) && selectedModes(context, collectionInfo).length <= 1) {
    return createPaletteGroup(context, variables, collectionInfo)
  }

  const group = createStack('Color tokens', INNER_WIDTH, ROW_GAP)
  for (const variable of variables) {
    const row = await createSemanticColorRow(context, variable, collectionInfo)
    group.appendChild(row)
    stretch(row)
  }
  return group
}

export async function createPaletteColumns(
  context: GenerateContext,
  columns: Array<{ title: string; variables: VariableInfo[] }>,
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const wrap = createAutoFrame('Palettes', 'HORIZONTAL')
  wrap.itemSpacing = 16
  wrap.layoutWrap = 'WRAP'
  wrap.counterAxisSpacing = 24
  lockWidthHugHeight(wrap, INNER_WIDTH)

  const columnWidth = 80
  for (const column of columns) {
    const frame = createStack(column.title, columnWidth, 8)
    const title = await createText({
      characters: column.title,
      font: FONTS.medium,
      size: 12,
      color: COLORS.muted,
      width: columnWidth,
    })
    frame.appendChild(title)
    stretch(title)
    const sorted = [...column.variables].sort(shadeSort)
    for (const variable of sorted) {
      const cell = await createPaletteCell(context, variable, collectionInfo, columnWidth)
      frame.appendChild(cell)
      stretch(cell)
    }
    wrap.appendChild(frame)
  }

  return wrap
}

export function paletteTitle(name: string): string {
  const parts = splitName(name)
  return parts[parts.length - 1] ?? name
}

export function isPaletteFamily(variables: VariableInfo[]): boolean {
  return looksLikePalette(variables)
}
