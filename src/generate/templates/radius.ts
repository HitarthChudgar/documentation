/// <reference types="@figma/plugin-typings" />

import { formatNumber } from '../../data/format'
import { compareTokenValues } from '../../data/hierarchy'
import { COLORS, FONTS, INNER_WIDTH } from '../constants'
import { tryBind } from '../bind'
import { applyMode, createAutoFrame, createRect, createText, lockWidthHugHeight } from '../primitives'
import type { GenerateContext } from '../context'
import { selectedModes } from '../context'
import type { CollectionInfo, VariableInfo } from '../../shared/types'

const TOKEN_WIDTH = 360
const VALUE_WIDTH = 80
const PREVIEW = 32
const ROW_GAP = 8

async function createHeader(): Promise<FrameNode> {
  const header = createAutoFrame('Header', 'HORIZONTAL')
  header.itemSpacing = 16
  header.paddingLeft = 16
  header.paddingRight = 16
  lockWidthHugHeight(header, INNER_WIDTH)
  header.appendChild(await createText({ name: 'Label', characters: 'Token', size: 12, color: COLORS.faint, width: TOKEN_WIDTH }))
  header.appendChild(await createText({ name: 'Label', characters: 'px', size: 12, color: COLORS.faint, width: VALUE_WIDTH }))
  header.appendChild(await createText({ name: 'Label', characters: 'Example', size: 12, color: COLORS.faint }))
  return header
}

function bindRadius(node: RectangleNode, variable: Variable | undefined): void {
  if (variable) tryBind(node, 'cornerRadius', variable)
}

async function createRadiusExample(value: number | undefined, variable: Variable | undefined): Promise<FrameNode> {
  const example = createAutoFrame('Example', 'HORIZONTAL')
  example.itemSpacing = 8
  example.counterAxisAlignItems = 'CENTER'
  const radius = Math.max(0, value ?? 0)
  const full = radius >= 999 || radius >= PREVIEW / 2

  if (full) {
    const circle = createRect('Shape', PREVIEW, PREVIEW, COLORS.radius)
    circle.cornerRadius = PREVIEW / 2
    bindRadius(circle, variable)
    example.appendChild(circle)

    const pill = createRect('Shape', 56, PREVIEW, COLORS.radius)
    pill.cornerRadius = PREVIEW / 2
    bindRadius(pill, variable)
    example.appendChild(pill)
    return example
  }

  const square = createRect('Shape', PREVIEW, PREVIEW, COLORS.radius)
  square.cornerRadius = radius
  bindRadius(square, variable)
  example.appendChild(square)
  return example
}

async function createRadiusRow(
  context: GenerateContext,
  info: VariableInfo,
  modeId: string,
  modeName: string,
  showMode: boolean,
): Promise<FrameNode> {
  const variable = context.variables.get(info.id)
  const collection = context.collections.get(info.collectionId)
  const value = info.valuesByMode[modeId]?.number
  const row = createAutoFrame('Row', 'HORIZONTAL')
  row.itemSpacing = 16
  row.counterAxisAlignItems = 'CENTER'
  row.paddingTop = 14
  row.paddingBottom = 14
  row.paddingLeft = 16
  row.paddingRight = 16
  row.cornerRadius = 8
  row.fills = [{ type: 'SOLID', color: { r: COLORS.row.r, g: COLORS.row.g, b: COLORS.row.b } }]
  lockWidthHugHeight(row, INNER_WIDTH)
  if (collection) applyMode(row, collection, modeId)

  row.appendChild(
    await createText({
      name: 'Token',
      characters: showMode ? `${info.name}  ·  ${modeName}` : info.name,
      font: FONTS.medium,
      size: 13,
      width: TOKEN_WIDTH,
    }),
  )
  row.appendChild(
    await createText({
      name: 'Value',
      characters: value === undefined ? '—' : formatNumber(value),
      size: 13,
      color: COLORS.muted,
      width: VALUE_WIDTH,
    }),
  )
  row.appendChild(await createRadiusExample(value, variable))
  return row
}

export async function createRadiusGroup(
  context: GenerateContext,
  variables: VariableInfo[],
  collectionInfo: CollectionInfo,
): Promise<FrameNode> {
  const group = createAutoFrame('Radius', 'VERTICAL')
  group.itemSpacing = ROW_GAP
  lockWidthHugHeight(group, INNER_WIDTH)
  group.appendChild(await createHeader())

  const modes = selectedModes(context, collectionInfo)
  const sortModeId = modes[0]?.id ?? collectionInfo.defaultModeId
  const sorted = [...variables].sort((left, right) => compareTokenValues(left, right, sortModeId))
  for (const variable of sorted) {
    for (const mode of modes) {
      group.appendChild(await createRadiusRow(context, variable, mode.id, mode.name, modes.length > 1))
    }
  }
  return group
}
