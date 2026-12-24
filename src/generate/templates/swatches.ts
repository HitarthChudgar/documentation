import { isShadeLabel } from '../../data/format'
import { compareLabels, leafName, buildTree, collectTreeItems, type TreeNode } from '../../data/hierarchy'
import { COLORS, FONTS } from '../constants'
import { bindFill, setFill } from '../bind'
import { applyMode, createAutoFrame, createRect, createText } from '../primitives'
import type { GenerateContext } from '../context'
import { selectedModes } from '../context'
import type { CollectionInfo, VariableInfo } from '../../shared/types'

const SWATCH = 24
const SWATCH_GAP = 8
const LABEL_WIDTH = 80

function shadeSort(a: VariableInfo, b: VariableInfo): number {
  return compareLabels(leafName(a.name), leafName(b.name))
}

function familyKey(name: string): string {
  return name
    .replace(/[\s_-]*dark$/i, '')
    .replace(/dark$/i, '')
    .trim()
    .toLowerCase()
}

function isDarkName(name: string): boolean {
  return /dark$/i.test(name.trim())
}

function displayTitle(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return trimmed
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
}

function colorLeaves(node: TreeNode<VariableInfo>): VariableInfo[] {
  return collectTreeItems(node)
    .filter((item) => item.resolvedType === 'COLOR')
    .sort(shadeSort)
}

function directColors(node: TreeNode<VariableInfo>): VariableInfo[] {
  return node.items.filter((item) => item.resolvedType === 'COLOR').sort(shadeSort)
}

function looksLikeScale(variables: VariableInfo[]): boolean {
  if (variables.length < 4) return false
  const shades = variables.filter((variable) => isShadeLabel(leafName(variable.name)))
  return shades.length >= Math.ceil(variables.length * 0.6)
}

function isScaleFamily(node: TreeNode<VariableInfo>): boolean {
  return looksLikeScale(directColors(node))
}

function familyColors(node: TreeNode<VariableInfo>): VariableInfo[] {
  const direct = directColors(node)
  return direct.length > 0 ? direct : colorLeaves(node)
}

async function createSwatch(
  context: GenerateContext,
  info: VariableInfo,
  collectionInfo: CollectionInfo,
  modeId: string,
): Promise<FrameNode> {
  const variable = context.variables.get(info.id)
  const collection = context.collections.get(info.collectionId)
  const color = info.valuesByMode[modeId]?.color ?? { r: 0.85, g: 0.85, b: 0.85, a: 1 }
  const frame = figma.createFrame()
  frame.name = info.name
  frame.resize(SWATCH, SWATCH)
  frame.cornerRadius = 5
  frame.clipsContent = true
  frame.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: 0.08 }]
  frame.strokeWeight = 1
  frame.strokeAlign = 'INSIDE'
  setFill(frame, COLORS.checker)
  if (collection) applyMode(frame, collection, modeId)

  const fill = createRect('Fill', SWATCH, SWATCH, color)
  if (variable) bindFill(fill, variable, color)
  frame.appendChild(fill)
  return frame
}

function emptySwatch(): FrameNode {
  const frame = figma.createFrame()
  frame.name = 'Empty'
  frame.resize(SWATCH, SWATCH)
  frame.fills = []
  return frame
}

async function createScaleHeader(labels: string[]): Promise<FrameNode> {
  const row = createAutoFrame('Scale', 'HORIZONTAL')
  row.itemSpacing = SWATCH_GAP
  row.paddingLeft = LABEL_WIDTH + 16
  for (const label of labels) {
    const cell = createAutoFrame(label, 'HORIZONTAL')
    cell.primaryAxisAlignItems = 'CENTER'
    cell.counterAxisAlignItems = 'CENTER'
    cell.resize(SWATCH, 14)
    cell.primaryAxisSizingMode = 'FIXED'
    cell.counterAxisSizingMode = 'FIXED'
    cell.appendChild(
      await createText({
        characters: label,
        size: 10,
        color: COLORS.faint,
      }),
    )
    row.appendChild(cell)
  }
  return row
}

async function createScaleRow(
  context: GenerateContext,
  label: string,
  variables: VariableInfo[],
  steps: string[],
  collectionInfo: CollectionInfo,
  modeId: string,
): Promise<FrameNode> {
  const byStep = new Map(variables.map((variable) => [leafName(variable.name), variable]))
  const row = createAutoFrame(label, 'HORIZONTAL')
  row.itemSpacing = 16
  row.counterAxisAlignItems = 'CENTER'
  row.appendChild(
    await createText({
      characters: label,
      size: 11,
      color: COLORS.muted,
      width: LABEL_WIDTH,
    }),
  )

  const swatches = createAutoFrame('Swatches', 'HORIZONTAL')
  swatches.itemSpacing = SWATCH_GAP
  for (const step of steps) {
    const variable = byStep.get(step)
    swatches.appendChild(
      variable ? await createSwatch(context, variable, collectionInfo, modeId) : emptySwatch(),
    )
  }
  row.appendChild(swatches)
  return row
}

async function createLooseSwatches(
  context: GenerateContext,
  title: string,
  variables: VariableInfo[],
  collection: CollectionInfo,
): Promise<FrameNode> {
  const modes = selectedModes(context, collection)
  const family = createAutoFrame(title, 'VERTICAL')
  family.itemSpacing = 10
  family.appendChild(
    await createText({
      characters: displayTitle(title),
      font: FONTS.semibold,
      size: 16,
    }),
  )

  for (const mode of modes) {
    const block = createAutoFrame(mode.name, 'VERTICAL')
    block.itemSpacing = 6
    if (modes.length > 1) {
      block.appendChild(
        await createText({
          characters: mode.name,
          size: 11,
          color: COLORS.muted,
        }),
      )
    }
    const row = createAutoFrame('Swatches', 'HORIZONTAL')
    row.itemSpacing = 8
    row.layoutWrap = 'WRAP'
    row.counterAxisSpacing = 8
    for (const variable of variables) {
      row.appendChild(await createLabeledSwatch(context, variable, collection, mode.id))
    }
    block.appendChild(row)
    family.appendChild(block)
  }

  return family
}

async function createLabeledSwatch(
  context: GenerateContext,
  info: VariableInfo,
  collection: CollectionInfo,
  modeId: string,
): Promise<FrameNode> {
  const cell = createAutoFrame(info.name, 'VERTICAL')
  cell.itemSpacing = 4
  cell.counterAxisAlignItems = 'CENTER'
  cell.appendChild(await createSwatch(context, info, collection, modeId))
  cell.appendChild(
    await createText({
      characters: leafName(info.name),
      size: 10,
      color: COLORS.muted,
    }),
  )
  return cell
}

async function createFamilyBlock(
  context: GenerateContext,
  title: string,
  rows: Array<{ label: string; variables: VariableInfo[]; collection: CollectionInfo; modeId: string }>,
): Promise<FrameNode> {
  const family = createAutoFrame(title, 'VERTICAL')
  family.itemSpacing = 8

  family.appendChild(
    await createText({
      characters: displayTitle(title),
      font: FONTS.semibold,
      size: 16,
    }),
  )

  const steps = [...new Set(rows.flatMap((row) => row.variables.map((variable) => leafName(variable.name))))].sort(
    compareLabels,
  )

  if (steps.length > 0) {
    family.appendChild(await createScaleHeader(steps))
  }

  for (const row of rows) {
    family.appendChild(await createScaleRow(context, row.label, row.variables, steps, row.collection, row.modeId))
  }

  return family
}

interface FamilySpec {
  title: string
  nodes: TreeNode<VariableInfo>[]
}

function pairFamilies(nodes: TreeNode<VariableInfo>[]): FamilySpec[] {
  const families: FamilySpec[] = []
  const used = new Set<string>()

  for (const child of nodes) {
    if (used.has(child.path) || !isScaleFamily(child)) continue
    const darkSibling = nodes.find(
      (entry) =>
        entry.path !== child.path &&
        isScaleFamily(entry) &&
        familyKey(entry.name) === familyKey(child.name) &&
        isDarkName(entry.name),
    )
    if (!isDarkName(child.name) && darkSibling) {
      families.push({ title: familyKey(child.name) || child.name, nodes: [child, darkSibling] })
      used.add(child.path)
      used.add(darkSibling.path)
      continue
    }
    if (isDarkName(child.name) && nodes.some((entry) => familyKey(entry.name) === familyKey(child.name) && !isDarkName(entry.name))) {
      continue
    }
    families.push({ title: child.name, nodes: [child] })
    used.add(child.path)
  }

  return families
}

function collectFamilies(node: TreeNode<VariableInfo>, families: FamilySpec[], leftovers: VariableInfo[]): void {
  const paired = pairFamilies(node.children)
  const consumed = new Set(paired.flatMap((family) => family.nodes.map((entry) => entry.path)))
  families.push(...paired)

  if (node.items.length > 0) {
    const items = node.items.filter((item) => item.resolvedType === 'COLOR').sort(shadeSort)
    if (looksLikeScale(items)) {
      families.push({
        title: node.name || 'Colors',
        nodes: [{ name: node.name, path: node.path, children: [], items }],
      })
    } else {
      leftovers.push(...items)
    }
  }

  for (const child of node.children) {
    if (consumed.has(child.path)) continue
    collectFamilies(child, families, leftovers)
  }
}

export async function createSwatchSheet(
  context: GenerateContext,
  variables: VariableInfo[],
  collection: CollectionInfo,
): Promise<FrameNode> {
  const sheet = createAutoFrame(`${collection.name} swatches`, 'VERTICAL')
  sheet.itemSpacing = 36

  const tree = buildTree(variables.filter((variable) => variable.resolvedType === 'COLOR'))
  const modes = selectedModes(context, collection)
  const families: FamilySpec[] = []
  const leftovers: VariableInfo[] = []
  collectFamilies(tree, families, leftovers)
  families.sort((left, right) => compareLabels(left.title, right.title))

  for (const family of families) {
    const rows: Array<{ label: string; variables: VariableInfo[]; collection: CollectionInfo; modeId: string }> = []
    for (const node of family.nodes) {
      const leaves = familyColors(node)
      if (leaves.length === 0) continue
      if (family.nodes.length === 1 && modes.length > 1) {
        for (const mode of modes) {
          rows.push({
            label: mode.name,
            variables: leaves,
            collection,
            modeId: mode.id,
          })
        }
      } else {
        rows.push({
          label: displayTitle(node.name || family.title),
          variables: leaves,
          collection,
          modeId: modes[0]?.id ?? collection.defaultModeId,
        })
      }
    }
    if (rows.length === 0) continue
    sheet.appendChild(await createFamilyBlock(context, family.title, rows))
  }

  if (leftovers.length > 0) {
    sheet.appendChild(await createLooseSwatches(context, families.length > 0 ? 'Other colors' : collection.name, leftovers, collection))
  }

  return sheet
}
