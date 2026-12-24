import { COLORS } from './constants'
import { setFill } from './bind'
import { createAutoFrame, lockWidthHugHeight } from './primitives'
import type { ColorValue } from '../shared/types'

export function applyCardChrome(frame: FrameNode, fill: ColorValue = COLORS.surface): void {
  setFill(frame, fill)
  frame.strokes = [{ type: 'SOLID', color: { r: COLORS.line.r, g: COLORS.line.g, b: COLORS.line.b } }]
  frame.strokeWeight = 1
  frame.strokeAlign = 'INSIDE'
  frame.cornerRadius = 8
}

export function createRow(name: string, width: number): FrameNode {
  const row = createAutoFrame(name, 'HORIZONTAL')
  row.itemSpacing = 16
  row.counterAxisAlignItems = 'CENTER'
  row.paddingTop = 12
  row.paddingBottom = 12
  row.paddingLeft = 12
  row.paddingRight = 16
  applyCardChrome(row, COLORS.row)
  lockWidthHugHeight(row, width)
  return row
}

export function createStack(name: string, width: number, gap: number): FrameNode {
  const stack = createAutoFrame(name, 'VERTICAL')
  stack.itemSpacing = gap
  lockWidthHugHeight(stack, width)
  return stack
}
