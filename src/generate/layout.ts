import { createAutoFrame } from './primitives'

export function wrapItem(node: SceneNode): FrameNode {
  const item = createAutoFrame('Item', 'VERTICAL')
  item.appendChild(node)
  return item
}

export class SectionLayout {
  x: number
  y: number
  maxX: number
  maxY: number

  constructor(
    readonly section: SectionNode,
    readonly pad: number,
    readonly contentWidth: number,
  ) {
    this.x = pad
    this.y = pad
    this.maxX = pad
    this.maxY = pad
  }

  place(node: SceneNode, wrap = true): FrameNode | SceneNode {
    const placed = wrap ? wrapItem(node) : node
    this.section.appendChild(placed)
    placed.x = this.x
    placed.y = this.y
    this.maxX = Math.max(this.maxX, placed.x + placed.width)
    this.maxY = Math.max(this.maxY, placed.y + placed.height)
    return placed
  }

  placeAt(node: SceneNode, x: number, y: number, wrap = true): FrameNode | SceneNode {
    const placed = wrap ? wrapItem(node) : node
    this.section.appendChild(placed)
    placed.x = x
    placed.y = y
    this.maxX = Math.max(this.maxX, placed.x + placed.width)
    this.maxY = Math.max(this.maxY, placed.y + placed.height)
    return placed
  }

  nextRow(gap: number): void {
    this.y = this.maxY + gap
    this.x = this.pad
  }

  placeStack(nodes: SceneNode[], gap: number): void {
    for (const node of nodes) {
      this.place(node)
      this.nextRow(gap)
    }
  }

  placeWrap(nodes: SceneNode[], gapX: number, gapY: number): void {
    if (nodes.length === 0) return
    let rowHeight = 0
    const right = this.pad + this.contentWidth
    for (const node of nodes) {
      const placed = wrapItem(node)
      if (this.x > this.pad && this.x + placed.width > right) {
        this.y += rowHeight + gapY
        this.x = this.pad
        rowHeight = 0
      }
      this.section.appendChild(placed)
      placed.x = this.x
      placed.y = this.y
      this.x += placed.width + gapX
      rowHeight = Math.max(rowHeight, placed.height)
      this.maxX = Math.max(this.maxX, placed.x + placed.width)
      this.maxY = Math.max(this.maxY, placed.y + placed.height)
    }
    this.nextRow(gapY)
  }

  finish(): void {
    this.section.resize(Math.max(this.maxX + this.pad, this.pad * 2 + 1), Math.max(this.maxY + this.pad, this.pad * 2 + 1))
  }
}

export function takeChildren(frame: FrameNode): SceneNode[] {
  return [...frame.children]
}
