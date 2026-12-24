import { formatHex, isShadeLabel } from '../../data/format'
import { compareLabels, leafName, buildTree, collectTreeItems, type TreeNode } from '../../data/hierarchy'
import { COLORS, FONTS } from '../constants'
import { bindFill, setFill } from '../bind'
import { applyMode, createAutoFrame, createText } from '../primitives'
import type { GenerateContext } from '../context'
import { selectedModes } from '../context'
import type { CollectionInfo, VariableInfo } from '../../shared/types'

const SWATCH_WIDTH = 160
const SWATCH_HEIGHT = 156
const SWATCH_GAP = 8
const COPY_WIDTH = 240
const DESCRIPTION_PLACEHOLDER = 'Add a description for this color.'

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

function modeHex(info: VariableInfo, modeId: string): string {
  const value = info.valuesByMode[modeId]
  if (value?.color) return formatHex(value.color)
  return value?.display ?? ''
}

async function createCopy(title: string): Promise<FrameNode> {
  const copy = createAutoFrame('Copy', 'VERTICAL')
  copy.itemSpacing = 6
  copy.resize(COPY_WIDTH, 1)
  copy.counterAxisSizingMode = 'FIXED'
  copy.primaryAxisSizingMode = 'AUTO'
  copy.appendChild(
    await createText({
      characters: title,
      font: FONTS.semibold,
      size: 16,
      width: COPY_WIDTH,
    }),
  )
  copy.appendChild(
    await createText({
      name: 'Description',
      characters: DESCRIPTION_PLACEHOLDER,
      size: 12,
      color: COLORS.muted,
      lineHeight: 18,
      width: COPY_WIDTH,
    }),
  )
  return copy
}

async function createSwatchCard(
  context: GenerateContext,
  info: VariableInfo,
  modeId: string,
  label: string,
): Promise<FrameNode> {
  const variable = context.variables.get(info.id)
  const collection = context.collections.get(info.collectionId)
  const color = info.valuesByMode[modeId]?.color ?? { r: 0.85, g: 0.85, b: 0.85, a: 1 }
  const card = createAutoFrame(info.name, 'VERTICAL')
  card.itemSpacing = 8

  const swatch = figma.createFrame()
  swatch.name = 'Swatch'
  swatch.resize(SWATCH_WIDTH, SWATCH_HEIGHT)
  swatch.cornerRadius = 6
  swatch.clipsContent = true
  swatch.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: 0.08 }]
  swatch.strokeWeight = 1
  swatch.strokeAlign = 'INSIDE'
  setFill(swatch, color)
  if (collection) applyMode(swatch, collection, modeId)
  if (variable) bindFill(swatch, variable, color)
  card.appendChild(swatch)

  card.appendChild(
    await createText({
      characters: label,
      font: FONTS.medium,
      size: 12,
    }),
  )
  card.appendChild(
    await createText({
      characters: modeHex(info, modeId),
      size: 11,
      color: COLORS.faint,
    }),
  )
  return card
}

async function createEmptyCard(label: string): Promise<FrameNode> {
  const card = createAutoFrame('Empty', 'VERTICAL')
  card.itemSpacing = 8
  const swatch = figma.createFrame()
  swatch.name = 'Swatch'
  swatch.resize(SWATCH_WIDTH, SWATCH_HEIGHT)
  swatch.cornerRadius = 6
  swatch.fills = []
  swatch.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, opacity: 0.06 }]
  swatch.strokeWeight = 1
  swatch.strokeAlign = 'INSIDE'
  card.appendChild(swatch)
  card.appendChild(
    await createText({
      characters: label,
      font: FONTS.medium,
      size: 12,
      color: COLORS.faint,
    }),
  )
  return card
}

async function createScaleRow(
  context: GenerateContext,
  title: string,
  variables: VariableInfo[],
  steps: string[],
  modeId: string,
): Promise<FrameNode> {
  const byStep = new Map(variables.map((variable) => [leafName(variable.name), variable]))
  const row = createAutoFrame(title, 'HORIZONTAL')
  row.itemSpacing = 32
  row.counterAxisAlignItems = 'MIN'
  row.appendChild(await createCopy(title))

  const swatches = createAutoFrame('Swatches', 'HORIZONTAL')
  swatches.itemSpacing = SWATCH_GAP
  for (const step of steps) {
    const variable = byStep.get(step)
    swatches.appendChild(
      variable
        ? await createSwatchCard(context, variable, modeId, step)
        : await createEmptyCard(step),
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
  family.itemSpacing = 28

  for (const mode of modes) {
    const rowTitle = modes.length > 1 ? `${displayTitle(title)} (${mode.name.toLowerCase()} mode)` : displayTitle(title)
    const row = createAutoFrame(rowTitle, 'HORIZONTAL')
    row.itemSpacing = 32
    row.counterAxisAlignItems = 'MIN'
    row.appendChild(await createCopy(rowTitle))

    const swatches = createAutoFrame('Swatches', 'HORIZONTAL')
    swatches.itemSpacing = SWATCH_GAP
    swatches.layoutWrap = 'WRAP'
    swatches.counterAxisSpacing = 16
    for (const variable of variables) {
      swatches.appendChild(await createSwatchCard(context, variable, mode.id, leafName(variable.name)))
    }
    row.appendChild(swatches)
    family.appendChild(row)
  }

  return family
}

function rowTitle(
  familyTitle: string,
  rowLabel: string,
  familyNodeCount: number,
  modeCount: number,
): string {
  const family = displayTitle(familyTitle)
  if (familyNodeCount > 1) {
    return isDarkName(rowLabel) ? `${family} (dark mode)` : `${family} (light mode)`
  }
  if (modeCount > 1) return `${family} (${rowLabel.toLowerCase()} mode)`
  return family
}

async function createFamilyBlock(
  context: GenerateContext,
  title: string,
  rows: Array<{ label: string; variables: VariableInfo[]; collection: CollectionInfo; modeId: string }>,
  familyNodeCount: number,
  modeCount: number,
): Promise<FrameNode> {
  const family = createAutoFrame(title, 'VERTICAL')
  family.itemSpacing = 28

  const steps = [...new Set(rows.flatMap((row) => row.variables.map((variable) => leafName(variable.name))))].sort(
    compareLabels,
  )

  for (const row of rows) {
    family.appendChild(
      await createScaleRow(
        context,
        rowTitle(title, row.label, familyNodeCount, modeCount),
        row.variables,
        steps,
        row.modeId,
      ),
    )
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
    sheet.appendChild(await createFamilyBlock(context, family.title, rows, family.nodes.length, modes.length))
  }

  if (leftovers.length > 0) {
    sheet.appendChild(await createLooseSwatches(context, families.length > 0 ? 'Other colors' : collection.name, leftovers, collection))
  }

  return sheet
}
