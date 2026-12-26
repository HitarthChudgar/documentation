import { compareLabels } from '../../data/hierarchy'
import { COLORS, INNER_WIDTH } from '../constants'
import { bindFill, setFill } from '../bind'
import { applyMode, createAutoFrame, createText, lockWidthHugHeight } from '../primitives'
import type { GenerateContext } from '../context'
import { selectedModes } from '../context'
import type { CollectionInfo, VariableInfo } from '../../shared/types'

const CHIP_SWATCH = 20

function colorOf(info: VariableInfo, modeId: string) {
  return info.valuesByMode[modeId]?.color ?? { r: 0.85, g: 0.85, b: 0.85, a: 1 }
}

export function createDroplet(): VectorNode {
  const icon = figma.createVector()
  icon.name = 'Icon'
  icon.resize(12, 14)
  icon.vectorPaths = [
    {
      windingRule: 'NONZERO',
      data: 'M 6 0 C 6 0 0 7.1 0 9.3 C 0 12.5 2.7 14 6 14 C 9.3 14 12 12.5 12 9.3 C 12 7.1 6 0 6 0 Z',
    },
  ]
  icon.fills = [{ type: 'SOLID', color: { r: 0.72, g: 0.72, b: 0.72 } }]
  icon.strokes = []
  return icon
}

async function createModeSwatch(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
  modeId: string,
): Promise<FrameNode> {
  const variable = context.variables.get(info.id)
  const collection = context.collections.get(info.collectionId)
  const color = colorOf(info, modeId)
  const swatch = figma.createFrame()
  swatch.name = 'Swatch'
  swatch.resize(CHIP_SWATCH, CHIP_SWATCH)
  swatch.cornerRadius = 4
  swatch.clipsContent = true
  swatch.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: 0.08 }]
  swatch.strokeWeight = 1
  swatch.strokeAlign = 'INSIDE'
  setFill(swatch, color)
  if (collection) applyMode(swatch, collection, modeId)
  if (variable) bindFill(swatch, variable, color)
  return swatch
}

export async function createColorChip(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const modes = selectedModes(context, collectionInfo)
  const chip = createAutoFrame('Chip', 'HORIZONTAL')
  chip.itemSpacing = 8
  chip.counterAxisAlignItems = 'CENTER'
  chip.paddingTop = 8
  chip.paddingBottom = 8
  chip.paddingLeft = 10
  chip.paddingRight = 10
  chip.cornerRadius = 8
  chip.fills = [{ type: 'SOLID', color: { r: COLORS.surface.r, g: COLORS.surface.g, b: COLORS.surface.b } }]
  chip.strokes = [{ type: 'SOLID', color: { r: COLORS.line.r, g: COLORS.line.g, b: COLORS.line.b } }]
  chip.strokeWeight = 1
  chip.strokeAlign = 'INSIDE'

  chip.appendChild(createDroplet())
  chip.appendChild(
    await createText({
      name: 'Name',
      characters: info.name,
      size: 12,
      color: COLORS.muted,
    }),
  )

  const swatches = createAutoFrame('Swatches', 'HORIZONTAL')
  swatches.itemSpacing = 4
  swatches.counterAxisAlignItems = 'CENTER'
  for (const mode of modes) {
    swatches.appendChild(await createModeSwatch(context, info, collectionInfo, mode.id))
  }
  chip.appendChild(swatches)
  return chip
}

export async function createColorGroup(
  context: GenerateContext,
  variables: VariableInfo[],
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const group = createAutoFrame('Colors', 'HORIZONTAL')
  group.itemSpacing = 8
  group.layoutWrap = 'WRAP'
  group.counterAxisSpacing = 8
  lockWidthHugHeight(group, INNER_WIDTH)

  const sorted = [...variables].sort((left, right) => compareLabels(left.name, right.name))
  for (const variable of sorted) {
    group.appendChild(await createColorChip(context, variable, collectionInfo))
  }
  return group
}
