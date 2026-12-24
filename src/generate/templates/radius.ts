import { formatAlias, formatPx, formatRem } from '../../data/format'
import { COLORS, FONTS, INNER_WIDTH, ROW_GAP } from '../constants'
import { tryBind } from '../bind'
import { createRow, createStack } from '../chrome'
import { applyMode, createRect, createText, grow, stretch } from '../primitives'
import type { GenerateContext } from '../context'
import { selectedModes } from '../context'
import type { CollectionInfo, VariableInfo } from '../../shared/types'

const PREVIEW = 40
const VALUE_WIDTH = 88

function radiusLabel(value: number | undefined): string {
  if (value === undefined) return '—'
  if (value >= 999) return formatPx(value)
  return formatRem(value)
}

export async function createRadiusRow(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const variable = context.variables.get(info.id)
  const collection = context.collections.get(info.collectionId)
  const modes = selectedModes(context, collectionInfo)
  const stack = createStack(info.name, INNER_WIDTH, ROW_GAP)

  for (const mode of modes) {
    const value = info.valuesByMode[mode.id]
    const row = createRow(`${info.name} ${mode.name}`, INNER_WIDTH)
    if (collection) applyMode(row, collection, mode.id)

    const shape = createRect('Radius', PREVIEW, PREVIEW, COLORS.accent)
    const radius = Math.max(0, value?.number ?? 0)
    shape.cornerRadius = radius
    if (variable) tryBind(shape, 'cornerRadius', variable)
    row.appendChild(shape)

    row.appendChild(
      await createText({
        characters: radiusLabel(value?.number),
        font: FONTS.medium,
        size: 12,
        color: COLORS.accent,
        width: VALUE_WIDTH,
      }),
    )

    const name = await createText({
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

export async function createRadiusGroup(
  context: GenerateContext,
  variables: VariableInfo[],
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const group = createStack('Radius tokens', INNER_WIDTH, ROW_GAP)

  const sorted = [...variables].sort((left, right) => {
    const leftValue = left.valuesByMode[collectionInfo.defaultModeId]?.number ?? 0
    const rightValue = right.valuesByMode[collectionInfo.defaultModeId]?.number ?? 0
    return leftValue - rightValue
  })

  for (const variable of sorted) {
    const row = await createRadiusRow(context, variable, collectionInfo)
    group.appendChild(row)
    stretch(row)
  }

  return group
}
