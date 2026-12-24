import { formatAlias, formatPx, formatRem } from '../../data/format'
import { COLORS, INNER_WIDTH } from '../constants'
import { tryBind } from '../bind'
import { createStack } from '../chrome'
import { applyMode, createAutoFrame, createRect, createText, stretch } from '../primitives'
import type { GenerateContext } from '../context'
import { selectedModes } from '../context'
import type { CollectionInfo, VariableInfo } from '../../shared/types'

const MAX_BAR = 480
const NAME_WIDTH = 220
const REM_WIDTH = 72
const PX_WIDTH = 64
const ROW_GAP = 8

function barWidth(value: number | undefined, maxValue: number): number {
  if (value === undefined || Number.isNaN(value)) return 2
  const absolute = Math.abs(value)
  if (maxValue <= MAX_BAR) return Math.max(2, absolute)
  return Math.max(2, Math.round((absolute / maxValue) * MAX_BAR))
}

export function spacingMax(variables: VariableInfo[], collectionInfo: CollectionInfo, context: GenerateContext): number {
  const modes = selectedModes(context, collectionInfo)
  let max = 0
  for (const variable of variables) {
    for (const mode of modes) {
      const value = variable.valuesByMode[mode.id]?.number
      if (value !== undefined) max = Math.max(max, Math.abs(value))
    }
  }
  return max
}

export async function createSpacingRow(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
  maxValue: number,
): Promise<FrameNode> {
  const variable = context.variables.get(info.id)
  const collection = context.collections.get(info.collectionId)
  const modes = selectedModes(context, collectionInfo)
  const row = createStack(info.name, INNER_WIDTH, 6)

  for (const mode of modes) {
    const value = info.valuesByMode[mode.id]
    const line = createAutoFrame(mode.name, 'HORIZONTAL')
    line.itemSpacing = 16
    line.counterAxisAlignItems = 'CENTER'
    if (collection) applyMode(line, collection, mode.id)

    line.appendChild(
      await createText({
        characters: modes.length > 1 ? `${info.name}  ·  ${mode.name}` : info.name,
        size: 12,
        color: COLORS.muted,
        width: NAME_WIDTH,
      }),
    )

    const numeric = value?.number
    line.appendChild(
      await createText({
        characters: numeric === undefined ? '—' : formatRem(numeric),
        size: 12,
        color: COLORS.ink,
        width: REM_WIDTH,
      }),
    )
    line.appendChild(
      await createText({
        characters: numeric === undefined ? '—' : formatPx(numeric),
        size: 12,
        color: COLORS.faint,
        width: PX_WIDTH,
      }),
    )

    const bar = createRect('Bar', barWidth(numeric, maxValue), 10, COLORS.accent)
    bar.cornerRadius = 2
    if (variable && numeric !== undefined && maxValue <= MAX_BAR && numeric > 0) {
      tryBind(bar, 'width', variable)
    }
    line.appendChild(bar)

    if (value?.aliasName) {
      line.appendChild(
        await createText({
          characters: formatAlias(value.aliasName),
          size: 11,
          color: COLORS.faint,
        }),
      )
    }

    row.appendChild(line)
    stretch(line)
  }

  return row
}

export async function createSpacingGroup(
  context: GenerateContext,
  variables: VariableInfo[],
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const stack = createStack('Spacing tokens', INNER_WIDTH, ROW_GAP)

  const sorted = [...variables].sort((left, right) => {
    const leftValue = left.valuesByMode[collectionInfo.defaultModeId]?.number ?? 0
    const rightValue = right.valuesByMode[collectionInfo.defaultModeId]?.number ?? 0
    return leftValue - rightValue
  })
  const maxValue = spacingMax(sorted, collectionInfo, context)

  for (const variable of sorted) {
    const row = await createSpacingRow(context, variable, collectionInfo, maxValue)
    stack.appendChild(row)
    stretch(row)
  }

  return stack
}
