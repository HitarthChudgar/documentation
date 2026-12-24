import { COLORS, FONTS } from '../constants'
import { createAutoFrame, createText, lockWidthHugHeight } from '../primitives'
import { loadFont } from '../fonts'
import { leafName } from '../../data/hierarchy'
import type { GenerateContext } from '../context'
import type { TextStyleInfo } from '../../shared/types'

const COPY_WIDTH = 280
const CARD_PADDING_X = 24
const CARD_PADDING_Y = 20
const GRID_STEP = 8

function lineHeightLabel(info: TextStyleInfo): string {
  const match = info.lineHeight.match(/[\d.]+/)
  return match ? match[0] : info.lineHeight
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function specimenTitle(name: string): string {
  const parts = leafName(name)
    .split(/[._-]+/)
    .filter(Boolean)
  if (parts.length === 0) return name
  if (parts[0].toLowerCase() === 'heading' && parts.length > 1) {
    return `${parts.slice(1).map(titleCase).join(' ')} heading`
  }
  return parts.map(titleCase).join(' ')
}

function specimenCopy(info: TextStyleInfo): string {
  return `${specimenTitle(info.name)} (${info.fontSize}/${lineHeightLabel(info)})`
}

function snapToGrid(value: number): number {
  return Math.ceil(value / GRID_STEP) * GRID_STEP
}

function createGrid(width: number, height: number): FrameNode {
  const grid = figma.createFrame()
  grid.name = 'Grid'
  grid.resize(width, height)
  grid.fills = []
  grid.clipsContent = false
  grid.x = 0
  grid.y = 0

  const lineColor = { r: COLORS.grid.r, g: COLORS.grid.g, b: COLORS.grid.b }
  for (let x = 0; x < width; x += GRID_STEP) {
    const line = figma.createRectangle()
    line.name = 'Grid line'
    line.resize(1, height)
    line.x = x
    line.y = 0
    line.strokes = []
    line.fills = [{ type: 'SOLID', color: lineColor }]
    grid.appendChild(line)
  }
  for (let y = 0; y < height; y += GRID_STEP) {
    const line = figma.createRectangle()
    line.name = 'Grid line'
    line.resize(width, 1)
    line.x = 0
    line.y = y
    line.strokes = []
    line.fills = [{ type: 'SOLID', color: lineColor }]
    grid.appendChild(line)
  }
  return grid
}

function placeGrid(card: FrameNode): void {
  const width = snapToGrid(card.width)
  const height = snapToGrid(card.height)
  card.paddingRight += width - card.width
  card.paddingBottom += height - card.height

  const grid = createGrid(card.width, card.height)
  card.insertChild(0, grid)
  grid.layoutPositioning = 'ABSOLUTE'
  grid.x = 0
  grid.y = 0
  grid.locked = true
}

async function createSpecimenCard(context: GenerateContext, info: TextStyleInfo): Promise<FrameNode> {
  const style = context.styles.get(info.id)
  const card = createAutoFrame('Card', 'VERTICAL')
  card.paddingTop = CARD_PADDING_Y
  card.paddingBottom = CARD_PADDING_Y
  card.paddingLeft = CARD_PADDING_X
  card.paddingRight = CARD_PADDING_X
  card.cornerRadius = 12
  card.clipsContent = true
  card.fills = [{ type: 'SOLID', color: { r: COLORS.surface.r, g: COLORS.surface.g, b: COLORS.surface.b } }]
  card.strokes = [{ type: 'SOLID', color: { r: COLORS.line.r, g: COLORS.line.g, b: COLORS.line.b } }]
  card.strokeWeight = 1
  card.strokeAlign = 'INSIDE'
  card.primaryAxisAlignItems = 'CENTER'
  card.counterAxisAlignItems = 'CENTER'

  const specimen = figma.createText()
  const font = await loadFont({ family: info.fontFamily, style: info.fontStyle })
  specimen.fontName = font
  specimen.characters = specimenCopy(info)
  specimen.textAutoResize = 'WIDTH_AND_HEIGHT'
  specimen.textAlignHorizontal = 'CENTER'
  specimen.textAlignVertical = 'CENTER'
  specimen.fills = [{ type: 'SOLID', color: { r: COLORS.ink.r, g: COLORS.ink.g, b: COLORS.ink.b } }]

  if (style && font.family === info.fontFamily) {
    await specimen.setTextStyleIdAsync(style.id)
    specimen.characters = specimenCopy(info)
    specimen.textAutoResize = 'WIDTH_AND_HEIGHT'
  }
  specimen.name = 'Specimen'
  specimen.autoRename = false

  card.appendChild(specimen)
  placeGrid(card)
  return card
}

export async function createTypographyRow(
  context: GenerateContext,
  styles: TextStyleInfo[],
): Promise<FrameNode> {
  const primary = styles[0]
  const row = createAutoFrame('Row', 'HORIZONTAL')
  row.itemSpacing = 40
  row.counterAxisAlignItems = 'CENTER'

  const copy = createAutoFrame('Copy', 'VERTICAL')
  copy.itemSpacing = 6
  lockWidthHugHeight(copy, COPY_WIDTH)
  copy.appendChild(
    await createText({
      name: 'Name',
      characters: primary.name,
      font: FONTS.medium,
      size: 14,
      width: COPY_WIDTH,
    }),
  )
  if (primary.description.trim()) {
    copy.appendChild(
      await createText({
        name: 'Description',
        characters: primary.description.trim(),
        size: 12,
        color: COLORS.muted,
        lineHeight: 18,
        width: COPY_WIDTH,
      }),
    )
  }
  row.appendChild(copy)

  const specimens = createAutoFrame('Specimens', 'HORIZONTAL')
  specimens.itemSpacing = 16
  specimens.counterAxisAlignItems = 'CENTER'
  for (const style of styles) {
    specimens.appendChild(await createSpecimenCard(context, style))
  }
  row.appendChild(specimens)
  return row
}

export function styleVariantKey(name: string): string {
  return name.replace(/[./_-]?(strong|bold|semibold)$/i, '')
}

export function isStrongStyle(name: string): boolean {
  return /(^|[./_-])(strong|bold|semibold)$/i.test(name)
}
