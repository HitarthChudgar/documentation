import { buildTree, collectTreeItems, type TreeNode } from '../data/hierarchy'
import { COLORS, CONTENT_WIDTH, FONTS, GROUP_GAP, INNER_WIDTH, PAGE_PADDING, SECTION_GAP } from './constants'
import { setFill } from './bind'
import { createAutoFrame, createText, lockWidthHugHeight, stretch } from './primitives'
import { loadChromeFonts } from './fonts'
import { visualizationFor, type GenerateContext } from './context'
import {
  createColorGroup,
  createPaletteColumns,
  isPaletteFamily,
  paletteTitle,
} from './templates/color'
import { createTypographySpecimen } from './templates/typography'
import { createSpacingGroup } from './templates/spacing'
import { createRadiusGroup } from './templates/radius'
import { createFontSizeGroup } from './templates/fontsize'
import { createCardGrid, createFloatGroup, createOpacityGroup, createValueCard } from './templates/other'
import { createSwatchSheet } from './templates/swatches'
import type { CollectionInfo, TextStyleInfo, VariableInfo, Visualization } from '../shared/types'

async function createSectionHeader(title: string, subtitle?: string): Promise<FrameNode> {
  const header = createAutoFrame(title, 'VERTICAL')
  header.itemSpacing = 6
  header.appendChild(
    await createText({
      characters: title,
      font: FONTS.semibold,
      size: 22,
    }),
  )
  if (subtitle) {
    header.appendChild(
      await createText({
        characters: subtitle,
        size: 13,
        color: COLORS.muted,
        width: INNER_WIDTH,
      }),
    )
  }
  return header
}

async function createGroupHeader(title: string, depth: number): Promise<TextNode> {
  return createText({
    characters: title,
    font: FONTS.medium,
    size: depth <= 1 ? 14 : 12,
    color: depth <= 1 ? COLORS.ink : COLORS.muted,
  })
}

async function createTypeLabel(title: string): Promise<TextNode> {
  return createText({
    characters: title,
    font: FONTS.medium,
    size: 11,
    color: COLORS.faint,
  })
}

function colorItems(node: TreeNode<VariableInfo>): VariableInfo[] {
  return collectTreeItems(node).filter((item) => item.resolvedType === 'COLOR')
}

function isColorOnly(node: TreeNode<VariableInfo>): boolean {
  const items = collectTreeItems(node)
  return items.length > 0 && items.every((item) => item.resolvedType === 'COLOR')
}

async function renderVariableItems(
  context: GenerateContext,
  items: VariableInfo[],
  collection: CollectionInfo,
): Promise<FrameNode[]> {
  const buckets = new Map<Visualization, VariableInfo[]>()
  for (const item of items) {
    const kind = visualizationFor(context, item.id, item.inferredKind)
    const list = buckets.get(kind) ?? []
    list.push(item)
    buckets.set(kind, list)
  }

  const nodes: FrameNode[] = []

  async function addLabeled(title: string, node: FrameNode): Promise<void> {
    const wrap = createAutoFrame(title, 'VERTICAL')
    wrap.itemSpacing = 8
    lockWidthHugHeight(wrap, INNER_WIDTH)
    const label = await createTypeLabel(title)
    wrap.appendChild(label)
    stretch(label)
    wrap.appendChild(node)
    stretch(node)
    nodes.push(wrap)
  }

  const colors = buckets.get('color')
  if (colors?.length) await addLabeled('Colors', await createColorGroup(context, colors, collection))

  const radii = buckets.get('radius')
  if (radii?.length) await addLabeled('Radius', await createRadiusGroup(context, radii, collection))

  const spacing = buckets.get('spacing')
  if (spacing?.length) await addLabeled('Spacing', await createSpacingGroup(context, spacing, collection))

  const fontSizes = buckets.get('font-size')
  if (fontSizes?.length) await addLabeled('Font size', await createFontSizeGroup(context, fontSizes, collection))

  const opacities = buckets.get('opacity')
  if (opacities?.length) await addLabeled('Opacity', await createOpacityGroup(context, opacities, collection))

  const floats = [...(buckets.get('typography-number') ?? []), ...(buckets.get('number') ?? [])]
  if (floats.length) await addLabeled('Floats', await createFloatGroup(context, floats, collection))

  for (const kind of ['string', 'boolean', 'text'] as const) {
    const group = buckets.get(kind)
    if (!group?.length) continue
    const cards = []
    for (const item of group) {
      cards.push(await createValueCard(context, item, collection, kind === 'text' ? 'string' : kind))
    }
    await addLabeled(kind === 'boolean' ? 'Booleans' : kind === 'string' ? 'Strings' : 'Values', await createCardGrid(cards, `${kind} tokens`))
  }

  return nodes
}

async function renderVariableTree(
  context: GenerateContext,
  node: TreeNode<VariableInfo>,
  collection: CollectionInfo,
  depth: number,
): Promise<FrameNode> {
  const frame = createAutoFrame(node.path || collection.name, 'VERTICAL')
  frame.itemSpacing = depth === 0 ? GROUP_GAP : 16
  lockWidthHugHeight(frame, INNER_WIDTH)

  if (node.name) {
    const header = await createGroupHeader(node.name, depth)
    frame.appendChild(header)
    stretch(header)
  }

  const paletteChildren = node.children.filter(
    (child) => isColorOnly(child) && isPaletteFamily(colorItems(child)),
  )
  const usePaletteColumns = paletteChildren.length >= 2
  if (usePaletteColumns) {
    const palettes = await createPaletteColumns(
      context,
      paletteChildren.map((child) => ({
        title: paletteTitle(child.path || child.name),
        variables: colorItems(child),
      })),
      collection,
    )
    frame.appendChild(palettes)
    stretch(palettes)
  }

  if (node.items.length > 0) {
    const rendered = await renderVariableItems(context, node.items, collection)
    for (const child of rendered) {
      frame.appendChild(child)
      stretch(child)
    }
  }

  for (const child of node.children) {
    if (usePaletteColumns && paletteChildren.includes(child)) continue
    const subtree = await renderVariableTree(context, child, collection, depth + 1)
    frame.appendChild(subtree)
    stretch(subtree)
  }

  return frame
}

async function renderStyleTree(
  context: GenerateContext,
  node: TreeNode<TextStyleInfo>,
): Promise<FrameNode> {
  const frame = createAutoFrame(node.path || 'Text styles', 'VERTICAL')
  frame.itemSpacing = 16
  lockWidthHugHeight(frame, INNER_WIDTH)

  if (node.name) {
    const header = await createGroupHeader(node.name, 1)
    frame.appendChild(header)
    stretch(header)
  }

  for (const style of node.items) {
    const specimen = await createTypographySpecimen(context, style)
    frame.appendChild(specimen)
    stretch(specimen)
  }

  for (const child of node.children) {
    const subtree = await renderStyleTree(context, child)
    frame.appendChild(subtree)
    stretch(subtree)
  }

  return frame
}

export async function buildDocumentation(
  root: FrameNode,
  context: GenerateContext,
  onProgress: (message: string) => void,
): Promise<void> {
  await loadChromeFonts()

  const swatchMode = (context.request.outputMode ?? 'documentation') === 'swatches'

  root.name = swatchMode ? 'Color Swatches' : 'Design System Documentation'
  root.layoutMode = 'VERTICAL'
  root.paddingTop = swatchMode ? 48 : PAGE_PADDING
  root.paddingBottom = swatchMode ? 48 : PAGE_PADDING
  root.paddingLeft = swatchMode ? 48 : PAGE_PADDING
  root.paddingRight = swatchMode ? 48 : PAGE_PADDING
  root.itemSpacing = swatchMode ? 40 : SECTION_GAP
  root.clipsContent = false
  setFill(root, swatchMode ? COLORS.surface : COLORS.canvas)
  if (swatchMode) {
    root.primaryAxisSizingMode = 'AUTO'
    root.counterAxisSizingMode = 'AUTO'
  } else {
    lockWidthHugHeight(root, CONTENT_WIDTH)
  }

  const selectedVariables = context.catalog.variables.filter((variable) =>
    context.request.variableIds.includes(variable.id),
  )
  const selectedStyles = context.catalog.textStyles.filter((style) =>
    context.request.textStyleIds.includes(style.id),
  )
  if (!swatchMode) {
    const header = createAutoFrame('Header', 'VERTICAL')
    header.itemSpacing = 6
    header.appendChild(
      await createText({
        characters: 'Design System',
        font: FONTS.bold,
        size: 32,
      }),
    )
    header.appendChild(
      await createText({
        characters: context.catalog.fileName,
        size: 14,
        color: COLORS.muted,
      }),
    )
    header.appendChild(
      await createText({
        characters: `${selectedVariables.length} variables  ·  ${selectedStyles.length} text styles`,
        size: 12,
        color: COLORS.faint,
      }),
    )
    root.appendChild(header)
    stretch(header)
  }

  const selectedCollections = context.catalog.collections.filter((collection) =>
    selectedVariables.some((variable) => variable.collectionId === collection.id),
  )

  for (const [index, collection] of selectedCollections.entries()) {
    const variables = selectedVariables.filter((variable) => variable.collectionId === collection.id)
    if (variables.length === 0) continue
    onProgress(
      swatchMode
        ? `Building ${collection.name} swatches · ${index + 1}/${selectedCollections.length}`
        : `Documenting ${collection.name} · ${index + 1}/${selectedCollections.length}`,
    )
    const section = createAutoFrame(collection.name, 'VERTICAL')
    section.itemSpacing = swatchMode ? 28 : GROUP_GAP
    if (!swatchMode) lockWidthHugHeight(section, INNER_WIDTH)
    if (!swatchMode || selectedCollections.length > 1) {
      section.appendChild(
        await createSectionHeader(
          collection.name,
          !swatchMode && collection.modes.length > 1
            ? `Modes: ${collection.modes
                .filter((mode) =>
                  (context.request.modeIdsByCollection[collection.id] ?? collection.modes.map((entry) => entry.id)).includes(
                    mode.id,
                  ),
                )
                .map((mode) => mode.name)
                .join(', ')}`
            : undefined,
        ),
      )
    }
    const tree = swatchMode
      ? await createSwatchSheet(context, variables, collection)
      : await renderVariableTree(context, buildTree(variables), collection, 0)
    section.appendChild(tree)
    if (!swatchMode) stretch(tree)
    root.appendChild(section)
    if (!swatchMode) stretch(section)
  }

  if (!swatchMode && selectedStyles.length > 0) {
    onProgress(`Documenting text styles · ${selectedStyles.length}`)
    const section = createAutoFrame('Text styles', 'VERTICAL')
    section.itemSpacing = GROUP_GAP
    lockWidthHugHeight(section, INNER_WIDTH)
    section.appendChild(await createSectionHeader('Typography'))
    const tree = await renderStyleTree(context, buildTree(selectedStyles))
    section.appendChild(tree)
    stretch(tree)
    root.appendChild(section)
    stretch(section)
  }
}
