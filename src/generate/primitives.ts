import { COLORS, FONTS } from './constants'
import { loadFont } from './fonts'
import { setFill, solidPaint } from './bind'
import type { ColorValue } from '../shared/types'

export function createAutoFrame(
  name: string,
  direction: 'HORIZONTAL' | 'VERTICAL',
): FrameNode {
  const frame = figma.createFrame()
  frame.name = name
  frame.layoutMode = direction
  frame.primaryAxisSizingMode = 'AUTO'
  frame.counterAxisSizingMode = 'AUTO'
  frame.fills = []
  frame.clipsContent = false
  return frame
}

export function lockWidthHugHeight(frame: FrameNode, width: number): void {
  frame.resize(width, Math.max(frame.height, 1))
  if (frame.layoutMode === 'VERTICAL') {
    frame.counterAxisSizingMode = 'FIXED'
    frame.primaryAxisSizingMode = 'AUTO'
    return
  }
  frame.primaryAxisSizingMode = 'FIXED'
  frame.counterAxisSizingMode = 'AUTO'
}

export function stretch(node: SceneNode): void {
  if ('layoutAlign' in node) {
    node.layoutAlign = 'STRETCH'
  }
}

export function grow(node: SceneNode): void {
  if ('layoutGrow' in node) {
    node.layoutGrow = 1
  }
}

export async function createText(options: {
  name?: string
  characters: string
  font?: FontName
  size?: number
  color?: ColorValue
  lineHeight?: number
  width?: number
}): Promise<TextNode> {
  const text = figma.createText()
  const font = await loadFont(options.font ?? FONTS.regular)
  text.fontName = font
  text.fontSize = options.size ?? 12
  text.characters = options.characters
  text.fills = [solidPaint(options.color ?? COLORS.ink)]
  if (options.lineHeight) {
    text.lineHeight = { unit: 'PIXELS', value: options.lineHeight }
  }
  if (options.width) {
    text.textAutoResize = 'HEIGHT'
    text.resize(options.width, text.height)
  } else {
    text.textAutoResize = 'WIDTH_AND_HEIGHT'
  }
  text.name = options.name ?? 'Text'
  text.autoRename = false
  return text
}

export function createRect(name: string, width: number, height: number, color: ColorValue): RectangleNode {
  const rect = figma.createRectangle()
  rect.name = name
  rect.resize(width, height)
  setFill(rect, color)
  return rect
}

export function applyMode(node: SceneNode, collection: VariableCollection, modeId: string): void {
  node.setExplicitVariableModeForCollection(collection, modeId)
}

