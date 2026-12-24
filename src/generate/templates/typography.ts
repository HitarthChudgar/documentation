import { COLORS, FONTS, INNER_WIDTH } from '../constants'
import { createAutoFrame, createText, lockWidthHugHeight } from '../primitives'
import { loadFont } from '../fonts'
import type { GenerateContext } from '../context'
import type { TextStyleInfo } from '../../shared/types'

const COPY_WIDTH = 280
const DESCRIPTION_PLACEHOLDER = 'Add a description for this style.'

function lineHeightLabel(info: TextStyleInfo): string {
  const match = info.lineHeight.match(/[\d.]+/)
  return match ? match[0] : info.lineHeight
}

function specimenLabel(info: TextStyleInfo): string {
  return `${info.name} (${info.fontSize}/${lineHeightLabel(info)})`
}

function specimenCopy(info: TextStyleInfo): string {
  if (info.fontSize >= 32) return 'Large display size for expressive moments and important announcements'
  return specimenLabel(info)
}

async function createGrid(width: number, height: number): Promise<FrameNode> {
  const grid = figma.createFrame()
  grid.name = 'Grid'
  grid.resize(width, height)
  grid.fills = []
  grid.clipsContent = true
  grid.layoutPositioning = 'ABSOLUTE'
  grid.x = 0
  grid.y = 0

  const step = 8
  for (let x = 0; x <= width; x += step) {
    const line = figma.createRectangle()
    line.name = 'Grid line'
    line.resize(1, height)
    line.x = x
    line.y = 0
    line.fills = [{ type: 'SOLID', color: { r: COLORS.grid.r, g: COLORS.grid.g, b: COLORS.grid.b } }]
    grid.appendChild(line)
  }
  for (let y = 0; y <= height; y += step) {
    const line = figma.createRectangle()
    line.name = 'Grid line'
    line.resize(width, 1)
    line.x = 0
    line.y = y
    line.fills = [{ type: 'SOLID', color: { r: COLORS.grid.r, g: COLORS.grid.g, b: COLORS.grid.b } }]
    grid.appendChild(line)
  }
  return grid
}

async function createSpecimenCard(
  context: GenerateContext,
  info: TextStyleInfo,
  width: number,
): Promise<FrameNode> {
  const style = context.styles.get(info.id)
  const card = createAutoFrame('Card', 'VERTICAL')
  card.paddingTop = 20
  card.paddingBottom = 20
  card.paddingLeft = 20
  card.paddingRight = 20
  card.cornerRadius = 8
  card.fills = [{ type: 'SOLID', color: { r: COLORS.surface.r, g: COLORS.surface.g, b: COLORS.surface.b } }]
  card.strokes = [{ type: 'SOLID', color: { r: COLORS.line.r, g: COLORS.line.g, b: COLORS.line.b } }]
  card.strokeWeight = 1
  card.strokeAlign = 'INSIDE'
  lockWidthHugHeight(card, width)

  const specimen = figma.createText()
  const font = await loadFont({ family: info.fontFamily, style: info.fontStyle })
  specimen.fontName = font
  specimen.characters = specimenCopy(info)
  specimen.textAutoResize = 'HEIGHT'
  specimen.resize(width - 40, specimen.height)
  specimen.fills = [{ type: 'SOLID', color: { r: COLORS.ink.r, g: COLORS.ink.g, b: COLORS.ink.b } }]

  if (style && font.family === info.fontFamily) {
    await specimen.setTextStyleIdAsync(style.id)
    specimen.characters = specimenCopy(info)
  }
  specimen.name = 'Specimen'
  specimen.autoRename = false

  card.appendChild(specimen)
  const grid = await createGrid(width, Math.max(card.height, 72))
  card.insertChild(0, grid)
  grid.layoutPositioning = 'ABSOLUTE'
  grid.constraints = { horizontal: 'STRETCH', vertical: 'STRETCH' }
  return card
}

export async function createTypographyRow(
  context: GenerateContext,
  styles: TextStyleInfo[],
): Promise<FrameNode> {
  const primary = styles[0]
  const row = createAutoFrame('Row', 'HORIZONTAL')
  row.itemSpacing = 32
  row.counterAxisAlignItems = 'MIN'
  lockWidthHugHeight(row, INNER_WIDTH)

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
  copy.appendChild(
    await createText({
      name: 'Description',
      characters: DESCRIPTION_PLACEHOLDER,
      size: 12,
      color: COLORS.muted,
      lineHeight: 18,
      width: COPY_WIDTH,
    }),
  )
  row.appendChild(copy)

  const specimens = createAutoFrame('Specimens', 'HORIZONTAL')
  specimens.itemSpacing = 16
  const specimenWidth = Math.floor((INNER_WIDTH - COPY_WIDTH - 32 - 16 * (styles.length - 1)) / styles.length)
  for (const style of styles) {
    specimens.appendChild(await createSpecimenCard(context, style, specimenWidth))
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
