import { COLORS, FONTS } from '../constants'
import { createAutoFrame, createText } from '../primitives'
import type { ResolvedModeValue, VariableInfo } from '../../shared/types'
import { leafName } from '../../data/hierarchy'

export async function createTokenMeta(
  variable: VariableInfo,
  value: ResolvedModeValue | undefined,
  width?: number,
): Promise<FrameNode> {
  const meta = createAutoFrame('Meta', 'VERTICAL')
  meta.itemSpacing = 4

  meta.appendChild(
    await createText({
      name: 'Name',
      characters: leafName(variable.name),
      font: FONTS.medium,
      size: 13,
      width,
    }),
  )

  meta.appendChild(
    await createText({
      name: 'Path',
      characters: variable.name,
      size: 11,
      color: COLORS.muted,
      width,
    }),
  )

  if (value?.aliasName) {
    meta.appendChild(
      await createText({
        name: 'Alias',
        characters: `Alias → ${value.aliasName}`,
        size: 11,
        color: COLORS.faint,
        width,
      }),
    )
  }

  if (value) {
    meta.appendChild(
      await createText({
        name: 'Value',
        characters: value.display,
        size: 11,
        color: COLORS.muted,
        width,
      }),
    )
  }

  if (variable.description) {
    meta.appendChild(
      await createText({
        name: 'Description',
        characters: variable.description,
        size: 11,
        color: COLORS.faint,
        width,
      }),
    )
  }

  return meta
}
