import { COLORS, FONTS, PAGE_PADDING } from './constants'
import { setFill, solidPaint } from './bind'
import { createAutoFrame, createText, lockWidthHugHeight } from './primitives'
import { loadChromeFonts } from './fonts'
import { SectionLayout } from './layout'
import type { ComponentPropsInfo } from '../shared/types'

const TABLE_WIDTH = 760
const PROP_WIDTH = 168
const TYPE_WIDTH = 400
const DEFAULT_WIDTH = 192

function splitValues(value: string): string[] {
  const parts = value
    .split(' | ')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
  return parts.length > 0 ? parts : ['—']
}

function setGridStroke(node: FrameNode, edges: { right: boolean; bottom: boolean }): void {
  node.strokes = [solidPaint(COLORS.line)]
  node.strokeTopWeight = 0
  node.strokeLeftWeight = 0
  node.strokeRightWeight = edges.right ? 1 : 0
  node.strokeBottomWeight = edges.bottom ? 1 : 0
}

async function createBadge(label: string): Promise<FrameNode> {
  const badge = createAutoFrame('Badge', 'HORIZONTAL')
  badge.paddingLeft = 8
  badge.paddingRight = 8
  badge.paddingTop = 3
  badge.paddingBottom = 3
  badge.cornerRadius = 6
  badge.counterAxisAlignItems = 'CENTER'
  setFill(badge, COLORS.track)
  badge.appendChild(
    await createText({
      name: 'Label',
      characters: label,
      size: 12,
      color: COLORS.muted,
    }),
  )
  return badge
}

async function createSeparator(): Promise<TextNode> {
  return createText({
    name: 'Sep',
    characters: '|',
    size: 12,
    color: COLORS.muted,
  })
}

async function createValueGroup(values: string[], width: number): Promise<FrameNode> {
  const group = createAutoFrame('Values', 'HORIZONTAL')
  group.itemSpacing = 6
  group.counterAxisSpacing = 6
  group.counterAxisAlignItems = 'CENTER'
  lockWidthHugHeight(group, width)
  group.layoutWrap = 'WRAP'
  for (const [index, value] of values.entries()) {
    if (index === 0) {
      group.appendChild(await createBadge(value))
      continue
    }
    const pair = createAutoFrame('Pair', 'HORIZONTAL')
    pair.itemSpacing = 6
    pair.counterAxisAlignItems = 'CENTER'
    pair.appendChild(await createSeparator())
    pair.appendChild(await createBadge(value))
    group.appendChild(pair)
  }
  lockWidthHugHeight(group, width)
  group.layoutWrap = 'WRAP'
  return group
}

async function createCell(options: {
  name: string
  width: number
  header?: boolean
  lastCol: boolean
  lastRow: boolean
  content: SceneNode
}): Promise<FrameNode> {
  const cell = createAutoFrame(options.name, 'VERTICAL')
  cell.paddingTop = 10
  cell.paddingBottom = 10
  cell.paddingLeft = 12
  cell.paddingRight = 12
  cell.primaryAxisAlignItems = 'CENTER'
  lockWidthHugHeight(cell, options.width)
  if (options.header) setFill(cell, COLORS.row)
  setGridStroke(cell, { right: !options.lastCol, bottom: !options.lastRow })
  cell.appendChild(options.content)
  return cell
}

function fillRowHeight(row: FrameNode): void {
  const cells = row.children.filter((child): child is FrameNode => child.type === 'FRAME')
  let height = 1
  for (const cell of cells) {
    height = Math.max(height, cell.height)
  }
  for (const cell of cells) {
    const width = cell.width
    cell.layoutAlign = 'INHERIT'
    cell.resize(width, height)
    cell.counterAxisSizingMode = 'FIXED'
    cell.primaryAxisSizingMode = 'FIXED'
  }
}

async function createHeader(): Promise<FrameNode> {
  const header = createAutoFrame('Header', 'HORIZONTAL')
  lockWidthHugHeight(header, TABLE_WIDTH)
  const labels = [
    { name: 'Prop', width: PROP_WIDTH, lastCol: false },
    { name: 'Type', width: TYPE_WIDTH, lastCol: false },
    { name: 'Default', width: DEFAULT_WIDTH, lastCol: true },
  ]
  for (const label of labels) {
    const cell = await createCell({
      name: 'Cell',
      width: label.width,
      header: true,
      lastCol: label.lastCol,
      lastRow: false,
      content: await createText({
        name: 'Label',
        characters: label.name,
        size: 12,
        color: COLORS.faint,
      }),
    })
    header.appendChild(cell)
  }
  fillRowHeight(header)
  return header
}

async function createRow(prop: ComponentPropsInfo['props'][number], lastRow: boolean): Promise<FrameNode> {
  const row = createAutoFrame('Row', 'HORIZONTAL')
  lockWidthHugHeight(row, TABLE_WIDTH)
  const cells = [
    await createCell({
      name: 'Cell',
      width: PROP_WIDTH,
      lastCol: false,
      lastRow,
      content: await createText({
        name: 'Prop',
        characters: prop.name,
        font: FONTS.medium,
        size: 13,
        width: PROP_WIDTH - 24,
      }),
    }),
    await createCell({
      name: 'Cell',
      width: TYPE_WIDTH,
      lastCol: false,
      lastRow,
      content: await createValueGroup(splitValues(prop.type), TYPE_WIDTH - 24),
    }),
    await createCell({
      name: 'Cell',
      width: DEFAULT_WIDTH,
      lastCol: true,
      lastRow,
      content: await createValueGroup(splitValues(prop.defaultValue), DEFAULT_WIDTH - 24),
    }),
  ]
  for (const cell of cells) {
    row.appendChild(cell)
  }
  fillRowHeight(row)
  return row
}

async function createComponentTable(component: ComponentPropsInfo): Promise<FrameNode> {
  const block = createAutoFrame('Component', 'VERTICAL')
  block.itemSpacing = 12
  block.appendChild(
    await createText({
      name: 'Title',
      characters: component.name,
      font: FONTS.semibold,
      size: 18,
    }),
  )

  const table = createAutoFrame('Table', 'VERTICAL')
  table.cornerRadius = 12
  table.clipsContent = true
  setFill(table, COLORS.surface)
  table.strokes = [solidPaint(COLORS.line)]
  table.strokeWeight = 1
  lockWidthHugHeight(table, TABLE_WIDTH)
  table.appendChild(await createHeader())

  if (component.props.length === 0) {
    const empty = createAutoFrame('Row', 'HORIZONTAL')
    empty.paddingTop = 12
    empty.paddingBottom = 12
    empty.paddingLeft = 12
    empty.paddingRight = 12
    lockWidthHugHeight(empty, TABLE_WIDTH)
    empty.appendChild(
      await createText({
        name: 'Empty',
        characters: 'No component properties',
        size: 13,
        color: COLORS.muted,
      }),
    )
    table.appendChild(empty)
  } else {
    for (const [index, prop] of component.props.entries()) {
      table.appendChild(await createRow(prop, index === component.props.length - 1))
    }
  }

  block.appendChild(table)
  return block
}

export async function buildPropsDocumentation(
  root: SectionNode,
  components: ComponentPropsInfo[],
): Promise<void> {
  await loadChromeFonts()
  root.name = 'Component Props'
  setFill(root, COLORS.canvas)

  const layout = new SectionLayout(root, PAGE_PADDING, TABLE_WIDTH)
  layout.place(
    await createText({
      name: 'Title',
      characters: 'Component props',
      font: FONTS.bold,
      size: 32,
    }),
  )
  layout.nextRow(24)

  for (const component of components) {
    layout.place(await createComponentTable(component))
    layout.nextRow(32)
  }

  layout.finish()
}
