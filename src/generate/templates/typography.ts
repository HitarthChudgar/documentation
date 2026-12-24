import { leafName } from '../../data/hierarchy'
import { COLORS, FONTS, INNER_WIDTH } from '../constants'
import { applyCardChrome } from '../chrome'
import { createAutoFrame, createText, lockWidthHugHeight, stretch } from '../primitives'
import { loadFont } from '../fonts'
import type { GenerateContext } from '../context'
import type { TextStyleInfo } from '../../shared/types'

function specimenCopy(style: TextStyleInfo): string {
  const name = style.name.toLowerCase()
  if (/(display|hero|headline)/.test(name)) return 'Design systems, documented'
  if (/(title|heading|h[1-6])/.test(name)) return 'Section heading'
  if (/(caption|label|overline|eyebrow|meta)/.test(name)) return 'Supporting label'
  if (/(code|mono)/.test(name)) return 'token.name = value'
  if (style.fontSize >= 28) return 'Design systems, documented'
  if (style.fontSize >= 20) return 'Section heading'
  if (style.fontSize <= 12) return 'Supporting label for dense interface text'
  return 'The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs.'
}

export async function createTypographySpecimen(
  context: GenerateContext,
  info: TextStyleInfo,
): Promise<FrameNode> {
  const style = context.styles.get(info.id)
  const card = createAutoFrame(info.name, 'VERTICAL')
  card.itemSpacing = 16
  card.paddingTop = 24
  card.paddingBottom = 20
  card.paddingLeft = 24
  card.paddingRight = 24
  applyCardChrome(card)
  lockWidthHugHeight(card, INNER_WIDTH)

  const specimen = figma.createText()
  specimen.name = 'Specimen'
  const font = await loadFont({ family: info.fontFamily, style: info.fontStyle })
  specimen.fontName = font
  specimen.characters = specimenCopy(info)
  specimen.textAutoResize = 'HEIGHT'
  specimen.resize(INNER_WIDTH - 48, specimen.height)
  specimen.fills = [{ type: 'SOLID', color: { r: COLORS.ink.r, g: COLORS.ink.g, b: COLORS.ink.b } }]

  if (style && font.family === info.fontFamily) {
    await specimen.setTextStyleIdAsync(style.id)
    specimen.characters = specimenCopy(info)
  }

  card.appendChild(specimen)
  stretch(specimen)

  const details = [
    info.name,
    `${info.fontFamily} ${info.fontStyle}`,
    `${info.fontSize}px`,
    `Line height ${info.lineHeight}`,
    `Letter spacing ${info.letterSpacing}`,
  ]
  if (info.textCase !== 'Original') details.push(info.textCase)
  if (info.textDecoration !== 'None') details.push(info.textDecoration)
  if (!style || font.family !== info.fontFamily) {
    details.push('Font unavailable; specimen uses a fallback')
  }

  const meta = createAutoFrame('Meta', 'VERTICAL')
  meta.itemSpacing = 4
  lockWidthHugHeight(meta, INNER_WIDTH - 48)
  const styleName = await createText({
    name: 'Style name',
    characters: leafName(info.name),
    font: FONTS.medium,
    size: 13,
    width: INNER_WIDTH - 48,
  })
  meta.appendChild(styleName)
  stretch(styleName)
  const detailText = await createText({
    name: 'Details',
    characters: details.join('   ·   '),
    size: 12,
    color: COLORS.muted,
    width: INNER_WIDTH - 48,
  })
  meta.appendChild(detailText)
  stretch(detailText)
  card.appendChild(meta)
  stretch(meta)

  return card
}
