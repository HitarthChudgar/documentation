import { formatAlias, formatPx, formatRem } from '../../data/format'
import { CARD_GAP, COLORS, FONTS, INNER_WIDTH } from '../constants'
import { applyCardChrome } from '../chrome'
import { applyMode, createAutoFrame, createText, grow, lockWidthHugHeight, stretch } from '../primitives'
import { loadFont } from '../fonts'
import type { GenerateContext } from '../context'
import { selectedModes } from '../context'
import type { CollectionInfo, VariableInfo } from '../../shared/types'

const REM_WIDTH = 64
const ALIAS_WIDTH = 132
const PX_WIDTH = 48

export async function createFontSizeCard(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
  width: number,
): Promise<FrameNode> {
  const variable = context.variables.get(info.id)
  const collection = context.collections.get(info.collectionId)
  const modes = selectedModes(context, collectionInfo)
  const mode = modes[0]
  const value = mode ? info.valuesByMode[mode.id] : undefined
  const size = Math.max(10, value?.number ?? 16)

  const card = createAutoFrame('Card', 'VERTICAL')
  card.itemSpacing = 16
  card.paddingTop = 20
  card.paddingBottom = 16
  card.paddingLeft = 20
  card.paddingRight = 20
  applyCardChrome(card)
  lockWidthHugHeight(card, width)
  if (collection && mode) applyMode(card, collection, mode.id)

  const specimen = figma.createText()
  const font = await loadFont(FONTS.regular)
  specimen.fontName = font
  specimen.fontSize = size
  specimen.characters = 'Aa'
  specimen.fills = [{ type: 'SOLID', color: { r: COLORS.accent.r, g: COLORS.accent.g, b: COLORS.accent.b } }]
  specimen.textAutoResize = 'WIDTH_AND_HEIGHT'
  if (variable) {
    try {
      specimen.setBoundVariable('fontSize', variable)
    } catch {
      // Keep the resolved size if binding is unavailable.
    }
  }
  specimen.name = 'Specimen'
  specimen.autoRename = false
  card.appendChild(specimen)

  const meta = createAutoFrame('Meta', 'HORIZONTAL')
  meta.itemSpacing = 16
  meta.counterAxisAlignItems = 'CENTER'
  lockWidthHugHeight(meta, width - 40)

  const name = await createText({
    name: 'Name',
    characters: info.name,
    font: FONTS.medium,
    size: 12,
    width: 120,
  })
  meta.appendChild(name)
  grow(name)

  meta.appendChild(
    await createText({
      name: 'Value',
      characters: value?.number === undefined ? '—' : formatRem(value.number),
      size: 12,
      color: COLORS.accent,
      width: REM_WIDTH,
    }),
  )
  meta.appendChild(
    await createText({
      name: 'Alias',
      characters: value?.aliasName
        ? formatAlias(value.aliasName)
        : value?.number === undefined
          ? '—'
          : formatRem(value.number),
      font: FONTS.medium,
      size: 12,
      width: ALIAS_WIDTH,
    }),
  )
  meta.appendChild(
    await createText({
      name: 'Label',
      characters: value?.number === undefined ? '—' : formatPx(value.number),
      size: 12,
      color: COLORS.faint,
      width: PX_WIDTH,
    }),
  )
  card.appendChild(meta)
  stretch(meta)

  if (modes.length > 1) {
    for (const extra of modes.slice(1)) {
      const extraValue = info.valuesByMode[extra.id]
      const line = await createText({
        name: 'Value',
        characters: `${extra.name}: ${extraValue?.number === undefined ? '—' : `${formatRem(extraValue.number)} · ${formatPx(extraValue.number)}`}`,
        size: 11,
        color: COLORS.muted,
        width: width - 40,
      })
      card.appendChild(line)
      stretch(line)
    }
  }

  return card
}

export async function createFontSizeGroup(
  context: GenerateContext,
  variables: VariableInfo[],
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const cardWidth = Math.floor((INNER_WIDTH - CARD_GAP) / 2)
  const group = createAutoFrame('Font sizes', 'HORIZONTAL')
  group.itemSpacing = CARD_GAP
  group.layoutWrap = 'WRAP'
  group.counterAxisSpacing = CARD_GAP
  lockWidthHugHeight(group, INNER_WIDTH)

  const sorted = [...variables].sort((left, right) => {
    const leftValue = left.valuesByMode[collectionInfo.defaultModeId]?.number ?? 0
    const rightValue = right.valuesByMode[collectionInfo.defaultModeId]?.number ?? 0
    return leftValue - rightValue
  })

  for (const variable of sorted) {
    group.appendChild(await createFontSizeCard(context, variable, collectionInfo, cardWidth))
  }

  return group
}
