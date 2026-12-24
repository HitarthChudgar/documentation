import { formatAlias, formatNumber } from '../../data/format'
import { COLORS, FONTS, INNER_WIDTH, ITEM_GAP } from '../constants'
import { setFill, tryBind } from '../bind'
import { applyCardChrome, createRow } from '../chrome'
import { applyMode, createAutoFrame, createRect, createText, grow, lockWidthHugHeight, stretch } from '../primitives'
import type { GenerateContext } from '../context'
import { selectedModes } from '../context'
import type { CollectionInfo, VariableInfo } from '../../shared/types'
import { loadFont } from '../fonts'

function opacityAmount(value: number | undefined): number {
  if (value === undefined) return 1
  return value > 1 ? Math.min(1, value / 100) : Math.max(0, value)
}

export async function createOpacityRow(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const variable = context.variables.get(info.id)
  const collection = context.collections.get(info.collectionId)
  const modes = selectedModes(context, collectionInfo)
  const stack = createAutoFrame('Stack', 'VERTICAL')
  stack.itemSpacing = ITEM_GAP

  for (const mode of modes) {
    const value = info.valuesByMode[mode.id]
    const row = createRow('Row', INNER_WIDTH)
    if (collection) applyMode(row, collection, mode.id)

    const chip = createRect('Example', 72, 28, COLORS.accent)
    chip.cornerRadius = 6
    chip.opacity = opacityAmount(value?.number)
    if (variable) tryBind(chip, 'opacity', variable)
    row.appendChild(chip)
    row.appendChild(
      await createText({
        name: 'Value',
        characters: value?.display ?? 'Unresolved',
        font: FONTS.medium,
        size: 12,
        color: COLORS.accent,
        width: 88,
      }),
    )
    const name = await createText({
      name: 'Token',
      characters: modes.length > 1 ? `${info.name}  ·  ${mode.name}` : info.name,
      font: FONTS.medium,
      size: 12,
      width: 280,
    })
    row.appendChild(name)
    grow(name)
    if (value?.aliasName) {
      row.appendChild(
        await createText({
          name: 'Alias',
          characters: formatAlias(value.aliasName),
          size: 12,
          color: COLORS.muted,
        }),
      )
    }
    stack.appendChild(row)
    stretch(row)
  }

  return stack
}

export async function createValueCard(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
  kind: 'string' | 'boolean' | 'number' | 'text' | 'typography-number',
): Promise<FrameNode> {
  const collection = context.collections.get(info.collectionId)
  const variable = context.variables.get(info.id)
  const card = createAutoFrame('Card', 'VERTICAL')
  card.itemSpacing = 10
  card.paddingTop = 16
  card.paddingBottom = 16
  card.paddingLeft = 16
  card.paddingRight = 16
  applyCardChrome(card)
  lockWidthHugHeight(card, 320)

  const modes = selectedModes(context, collectionInfo)
  card.appendChild(
    await createText({
      name: 'Name',
      characters: info.name,
      font: FONTS.medium,
      size: 12,
      width: 288,
    }),
  )

  for (const mode of modes) {
    const value = info.valuesByMode[mode.id]
    const block = createAutoFrame('Mode', 'VERTICAL')
    block.itemSpacing = 6
    if (collection) applyMode(block, collection, mode.id)

    if (modes.length > 1) {
      block.appendChild(
        await createText({
          name: 'Label',
          characters: mode.name,
          font: FONTS.medium,
          size: 11,
          color: COLORS.muted,
        }),
      )
    }

    if (kind === 'boolean') {
      const pill = createAutoFrame('Boolean', 'HORIZONTAL')
      pill.paddingLeft = 10
      pill.paddingRight = 10
      pill.paddingTop = 6
      pill.paddingBottom = 6
      pill.cornerRadius = 999
      setFill(pill, value?.boolean ? COLORS.accent : COLORS.track)
      pill.appendChild(
        await createText({
          name: 'Value',
          characters: value?.boolean ? 'True' : 'False',
          font: FONTS.medium,
          size: 12,
          color: value?.boolean ? COLORS.surface : COLORS.ink,
        }),
      )
      block.appendChild(pill)
    } else if (kind === 'string' && value?.string) {
      const sample = await createText({
        name: 'Specimen',
        characters: value.string,
        size: 16,
        width: 288,
      })
      if (info.scopes.includes('FONT_FAMILY')) {
        const font = await loadFont({ family: value.string, style: 'Regular' })
        sample.fontName = font
      }
      if (variable && modes.length === 1) {
        try {
          sample.setBoundVariable('characters', variable)
        } catch {
          // Binding is best-effort; the resolved string remains visible.
        }
      }
      sample.name = 'Specimen'
      sample.autoRename = false
      block.appendChild(sample)
    } else {
      block.appendChild(
        await createText({
          name: 'Value',
          characters: value?.number !== undefined ? formatNumber(value.number) : (value?.display ?? 'Unresolved'),
          font: FONTS.medium,
          size: kind === 'typography-number' || kind === 'number' ? 20 : 14,
        }),
      )
    }

    if (value?.aliasName) {
      block.appendChild(
        await createText({
          name: 'Alias',
          characters: formatAlias(value.aliasName),
          size: 11,
          color: COLORS.faint,
        }),
      )
    }

    if (info.description && modes.length === 1) {
      block.appendChild(
        await createText({
          name: 'Description',
          characters: info.description,
          size: 11,
          color: COLORS.faint,
          width: 288,
        }),
      )
    }

    card.appendChild(block)
  }

  return card
}

export async function createFloatRow(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const collection = context.collections.get(info.collectionId)
  const modes = selectedModes(context, collectionInfo)
  const stack = createAutoFrame('Stack', 'VERTICAL')
  stack.itemSpacing = 6

  for (const mode of modes) {
    const value = info.valuesByMode[mode.id]
    const row = createRow('Row', INNER_WIDTH)
    if (collection) applyMode(row, collection, mode.id)

    const name = await createText({
      name: 'Token',
      characters: modes.length > 1 ? `${info.name}  ·  ${mode.name}` : info.name,
      font: FONTS.medium,
      size: 12,
      width: 360,
    })
    row.appendChild(name)
    grow(name)

    row.appendChild(
      await createText({
        name: 'Value',
        characters: value?.number !== undefined ? formatNumber(value.number) : (value?.display ?? 'Unresolved'),
        font: FONTS.medium,
        size: 13,
        color: COLORS.accent,
        width: 88,
      }),
    )

    if (value?.aliasName) {
      row.appendChild(
        await createText({
          name: 'Alias',
          characters: formatAlias(value.aliasName),
          size: 12,
          color: COLORS.muted,
        }),
      )
    }

    stack.appendChild(row)
    stretch(row)
  }

  return stack
}

export async function createFloatGroup(
  context: GenerateContext,
  variables: VariableInfo[],
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const group = createAutoFrame('Floats', 'VERTICAL')
  group.itemSpacing = 8
  for (const variable of variables) {
    const row = await createFloatRow(context, variable, collectionInfo)
    group.appendChild(row)
    stretch(row)
  }
  return group
}

export async function createCardGrid(
  cards: FrameNode[],
  name: string,
): Promise<FrameNode> {
  const group = createAutoFrame(name, 'HORIZONTAL')
  group.itemSpacing = ITEM_GAP
  group.layoutWrap = 'WRAP'
  group.counterAxisSpacing = ITEM_GAP
  lockWidthHugHeight(group, INNER_WIDTH)
  for (const card of cards) group.appendChild(card)
  return group
}

export async function createOpacityGroup(
  context: GenerateContext,
  variables: VariableInfo[],
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const group = createAutoFrame('Opacity', 'VERTICAL')
  group.itemSpacing = ITEM_GAP
  for (const variable of variables) {
    group.appendChild(await createOpacityRow(context, variable, collectionInfo))
  }
  return group
}
