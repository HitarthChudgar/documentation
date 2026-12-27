import { buildTree, compareLabels, type TreeNode } from '../data/hierarchy'
import { COLORS, CONTENT_WIDTH, FONTS, GROUP_GAP, INNER_WIDTH, PAGE_PADDING, SECTION_GAP } from './constants'
import { setFill } from './bind'
import { createAutoFrame, createText } from './primitives'
import { SectionLayout, takeChildren } from './layout'
import { loadChromeFonts } from './fonts'
import { visualizationFor, type GenerateContext } from './context'
import { classifyColorPreset, enabledPresets, groupBackgroundPresets, groupInteractivePresets } from './presets'
import { createColorGroup } from './templates/color'
import {
  createBackgroundPresetCard,
  createBorderPresetCard,
  createTextPresetCard,
} from './templates/presets'
import { createTypographyRow, isStrongStyle, styleVariantKey } from './templates/typography'
import { createSpacingGroup } from './templates/spacing'
import { createRadiusGroup } from './templates/radius'
import { createFontSizeGroup } from './templates/fontsize'
import { createCardGrid, createFloatGroup, createOpacityGroup, createValueCard } from './templates/other'
import { placeSwatchSheet } from './templates/swatches'
import type { CollectionInfo, TextStyleInfo, VariableInfo, Visualization } from '../shared/types'

async function createSectionHeader(title: string, subtitle?: string): Promise<FrameNode> {
  const header = createAutoFrame('Header', 'VERTICAL')
  header.itemSpacing = 6
  header.appendChild(
    await createText({
      name: 'Title',
      characters: title,
      font: FONTS.semibold,
      size: 22,
    }),
  )
  if (subtitle) {
    header.appendChild(
      await createText({
        name: 'Subtitle',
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
    name: 'Title',
    characters: title,
    font: FONTS.medium,
    size: depth <= 1 ? 14 : 12,
    color: depth <= 1 ? COLORS.ink : COLORS.muted,
  })
}

async function createTypeLabel(title: string): Promise<TextNode> {
  return createText({
    name: 'Label',
    characters: title,
    font: FONTS.medium,
    size: 11,
    color: COLORS.faint,
  })
}

async function placeLabeled(
  layout: SectionLayout,
  title: string,
  group: FrameNode,
  wrap: boolean,
): Promise<void> {
  const nodes = takeChildren(group)
  layout.place(await createTypeLabel(title))
  layout.nextRow(8)
  if (wrap) layout.placeWrap(nodes, 8, 8)
  else layout.placeStack(nodes, 8)
  group.remove()
}

async function renderVariableItems(
  layout: SectionLayout,
  context: GenerateContext,
  items: VariableInfo[],
  collection: CollectionInfo,
): Promise<void> {
  const buckets = new Map<Visualization, VariableInfo[]>()
  for (const item of items) {
    const kind = visualizationFor(context, item.id, item.inferredKind)
    const list = buckets.get(kind) ?? []
    list.push(item)
    buckets.set(kind, list)
  }

  const colors = buckets.get('color')
  if (colors?.length) {
    await placeLabeled(layout, 'Colors', await createColorGroup(context, colors, collection), true)
  }

  const radii = buckets.get('radius')
  if (radii?.length) {
    await placeLabeled(layout, 'Radius', await createRadiusGroup(context, radii, collection), false)
  }

  const spacing = buckets.get('spacing')
  if (spacing?.length) {
    await placeLabeled(layout, 'Spacing', await createSpacingGroup(context, spacing, collection), false)
  }

  const fontSizes = buckets.get('font-size')
  if (fontSizes?.length) {
    await placeLabeled(layout, 'Font size', await createFontSizeGroup(context, fontSizes, collection), true)
  }

  const opacities = buckets.get('opacity')
  if (opacities?.length) {
    await placeLabeled(layout, 'Opacity', await createOpacityGroup(context, opacities, collection), false)
  }

  const floats = [...(buckets.get('typography-number') ?? []), ...(buckets.get('number') ?? [])]
  if (floats.length) {
    await placeLabeled(layout, 'Floats', await createFloatGroup(context, floats, collection), false)
  }

  for (const kind of ['string', 'boolean', 'text'] as const) {
    const group = buckets.get(kind)
    if (!group?.length) continue
    const cards = []
    for (const item of group) {
      cards.push(await createValueCard(context, item, collection, kind === 'text' ? 'string' : kind))
    }
    await placeLabeled(
      layout,
      kind === 'boolean' ? 'Booleans' : kind === 'string' ? 'Strings' : 'Values',
      await createCardGrid(cards, 'Cards'),
      true,
    )
  }
}

async function renderVariableTree(
  layout: SectionLayout,
  context: GenerateContext,
  node: TreeNode<VariableInfo>,
  collection: CollectionInfo,
  depth: number,
): Promise<void> {
  if (node.name) {
    layout.place(await createGroupHeader(node.name, depth))
    layout.nextRow(depth === 0 ? GROUP_GAP : 16)
  }

  if (node.items.length > 0) {
    await renderVariableItems(layout, context, node.items, collection)
  }

  for (const child of node.children) {
    await renderVariableTree(layout, context, child, collection, depth + 1)
  }
}

function takePresetColors(
  context: GenerateContext,
  variables: VariableInfo[],
): {
  text: VariableInfo[]
  backgrounds: VariableInfo[]
  borders: VariableInfo[]
  interactive: ReturnType<typeof groupInteractivePresets>
  consumed: Set<string>
} {
  const presets = enabledPresets(context.request.presets)
  const text: VariableInfo[] = []
  const backgrounds: VariableInfo[] = []
  const borders: VariableInfo[] = []
  const consumed = new Set<string>()
  const interactive = presets.has('interactive')
    ? groupInteractivePresets(variables.filter((variable) => variable.resolvedType === 'COLOR'))
    : []

  for (const item of interactive) {
    consumed.add(item.base.id)
    for (const state of item.states) consumed.add(state.variable.id)
  }

  for (const variable of variables) {
    if (variable.resolvedType !== 'COLOR') continue
    const kind = classifyColorPreset(variable)
    if (!kind || !presets.has(kind)) continue
    if (kind === 'text') text.push(variable)
    if (kind === 'background') backgrounds.push(variable)
    if (kind === 'border') borders.push(variable)
    consumed.add(variable.id)
  }

  text.sort((left, right) => compareLabels(left.name, right.name))
  borders.sort((left, right) => compareLabels(left.name, right.name))
  return { text, backgrounds, borders, interactive, consumed }
}

async function placePresetCards(
  layout: SectionLayout,
  title: string,
  cards: FrameNode[],
): Promise<void> {
  if (cards.length === 0) return
  layout.place(await createTypeLabel(title))
  layout.nextRow(8)
  layout.placeStack(cards, 12)
}

async function renderCollectionPresets(
  layout: SectionLayout,
  context: GenerateContext,
  variables: VariableInfo[],
  collection: CollectionInfo,
): Promise<Set<string>> {
  const groups = takePresetColors(context, variables)
  if (groups.consumed.size === 0) return groups.consumed

  const textCards: FrameNode[] = []
  for (const variable of groups.text) {
    textCards.push(await createTextPresetCard(context, variable, collection))
  }
  await placePresetCards(layout, 'Text', textCards)

  const backgroundCards: FrameNode[] = []
  for (const item of groupBackgroundPresets(groups.backgrounds)) {
    backgroundCards.push(await createBackgroundPresetCard(context, item, collection))
  }
  await placePresetCards(layout, 'Backgrounds', backgroundCards)

  const borderCards: FrameNode[] = []
  for (const variable of groups.borders) {
    borderCards.push(await createBorderPresetCard(context, variable, collection))
  }
  await placePresetCards(layout, 'Borders', borderCards)

  const interactiveCards: FrameNode[] = []
  for (const item of groups.interactive) {
    interactiveCards.push(await createBackgroundPresetCard(context, item, collection))
  }
  await placePresetCards(layout, 'Interactive', interactiveCards)

  return groups.consumed
}

async function renderStyleTree(
  layout: SectionLayout,
  context: GenerateContext,
  node: TreeNode<TextStyleInfo>,
): Promise<void> {
  if (node.name) {
    layout.place(await createGroupHeader(node.name, 1))
    layout.nextRow(16)
  }

  const used = new Set<string>()
  for (const style of node.items) {
    if (used.has(style.id)) continue
    const strong = node.items.find(
      (entry) =>
        entry.id !== style.id &&
        isStrongStyle(entry.name) &&
        styleVariantKey(entry.name) === styleVariantKey(style.name),
    )
    const pair = strong && !isStrongStyle(style.name) ? [style, strong] : [style]
    for (const entry of pair) used.add(entry.id)
    layout.place(await createTypographyRow(context, pair))
    layout.nextRow(32)
  }

  for (const child of node.children) {
    await renderStyleTree(layout, context, child)
  }
}

export async function buildDocumentation(
  root: SectionNode,
  context: GenerateContext,
  onProgress: (message: string) => void,
): Promise<void> {
  await loadChromeFonts()

  const swatchMode = (context.request.outputMode ?? 'documentation') === 'swatches'
  const pad = swatchMode ? 48 : PAGE_PADDING

  root.name = swatchMode ? 'Color Swatches' : 'Design System Documentation'
  setFill(root, swatchMode ? COLORS.surface : COLORS.canvas)

  const layout = new SectionLayout(root, pad, swatchMode ? 2400 : INNER_WIDTH)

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
        name: 'Title',
        characters: 'Design System',
        font: FONTS.bold,
        size: 32,
      }),
    )
    header.appendChild(
      await createText({
        name: 'Subtitle',
        characters: context.catalog.fileName,
        size: 14,
        color: COLORS.muted,
      }),
    )
    header.appendChild(
      await createText({
        name: 'Meta',
        characters: `${selectedVariables.length} variables  ·  ${selectedStyles.length} text styles`,
        size: 12,
        color: COLORS.faint,
      }),
    )
    layout.place(header)
    layout.nextRow(SECTION_GAP)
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
    if (!swatchMode || selectedCollections.length > 1) {
      layout.place(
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
      layout.nextRow(swatchMode ? 28 : GROUP_GAP)
    }
    if (swatchMode) {
      await placeSwatchSheet(layout, context, variables, collection)
    } else {
      const consumed = await renderCollectionPresets(layout, context, variables, collection)
      const remaining = variables.filter((variable) => !consumed.has(variable.id))
      if (remaining.length > 0) {
        if (consumed.size > 0) layout.nextRow(GROUP_GAP)
        await renderVariableTree(layout, context, buildTree(remaining), collection, 0)
      }
    }
    layout.nextRow(swatchMode ? 40 : SECTION_GAP)
  }

  if (!swatchMode && selectedStyles.length > 0) {
    onProgress(`Documenting text styles · ${selectedStyles.length}`)
    layout.place(await createSectionHeader('Typography'))
    layout.nextRow(GROUP_GAP)
    await renderStyleTree(layout, context, buildTree(selectedStyles))
  }

  if (!swatchMode) {
    layout.maxX = Math.max(layout.maxX, pad + CONTENT_WIDTH)
  }
  layout.finish()
}
