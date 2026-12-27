import { buildTree, collectTreeItems, leafName, type TreeNode } from '../data/hierarchy'
import type {
  Catalog,
  CollectionInfo,
  ColorPreset,
  ComponentPropsInfo,
  GenerateRequest,
  OutputMode,
  PluginMessage,
  TextStyleInfo,
  VariableInfo,
  Visualization,
} from '../shared/types'

const searchInput = document.getElementById('search') as HTMLInputElement
const content = document.getElementById('content') as HTMLElement
const options = document.getElementById('options') as HTMLElement
const optionsWrap = document.getElementById('options-wrap') as HTMLElement
const listThumb = document.getElementById('list-thumb') as HTMLElement
const optionsThumb = document.getElementById('options-thumb') as HTMLElement
const countLabel = document.getElementById('count') as HTMLElement
const selectionTitle = document.getElementById('selection-title') as HTMLElement
const generateButton = document.getElementById('generate') as HTMLButtonElement
const selectAllButton = document.getElementById('select-all') as HTMLButtonElement
const clearButton = document.getElementById('clear') as HTMLButtonElement
const expandToggleButton = document.getElementById('expand-toggle') as HTMLButtonElement
const docsModeButton = document.getElementById('mode-docs') as HTMLButtonElement
const swatchModeButton = document.getElementById('mode-swatches') as HTMLButtonElement
const propsModeButton = document.getElementById('mode-props') as HTMLButtonElement
const filters = document.getElementById('filters') as HTMLElement
const swatchHint = document.getElementById('swatch-hint') as HTMLElement
const searchWrap = document.querySelector('.search-wrap') as HTMLElement
const sectionHead = document.querySelector('.section-head') as HTMLElement
const filterButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.filter'))

interface SelectionState {
  variables: Set<string>
  styles: Set<string>
  modes: Map<string, Set<string>>
}

let catalog: Catalog | null = null
let query = ''
let outputMode: OutputMode = 'documentation'
let filter: 'all' | 'color' | 'float' | 'other' | 'styles' = 'all'
let generating = false
let focusedRowId: string | null = null
const selections: Record<'documentation' | 'swatches', SelectionState> = {
  documentation: { variables: new Set(), styles: new Set(), modes: new Map() },
  swatches: { variables: new Set(), styles: new Set(), modes: new Map() },
}
let selectedComponents: ComponentPropsInfo[] = []
let floatVisualization: Visualization = 'number'
const expanded = new Set<string>()
let selectedPreset: ColorPreset | null = null
const PRESET_OPTIONS: Array<{ id: ColorPreset; label: string }> = [
  { id: 'text', label: 'Text colors' },
  { id: 'background', label: 'Backgrounds' },
  { id: 'border', label: 'Borders' },
  { id: 'interactive', label: 'Interactive' },
]

function post(message: unknown): void {
  parent.postMessage({ pluginMessage: message }, '*')
}

function selection(): SelectionState {
  return selections[outputMode === 'swatches' ? 'swatches' : 'documentation']
}

function matches(text: string): boolean {
  return text.toLowerCase().includes(query)
}

function formatFloat(value: number): string {
  if (Number.isInteger(value)) return String(value)
  return String(Math.round(value * 10000) / 10000)
}

function isExpanded(id: string): boolean {
  return Boolean(query) || expanded.has(id)
}

function variableMatchesFilter(variable: VariableInfo): boolean {
  if (outputMode === 'swatches' || filter === 'color') return variable.resolvedType === 'COLOR'
  if (filter === 'float') return variable.resolvedType === 'FLOAT'
  if (filter === 'other') return variable.resolvedType !== 'COLOR' && variable.resolvedType !== 'FLOAT'
  if (filter === 'styles') return false
  return true
}

function variableVisible(variable: VariableInfo): boolean {
  if (!variableMatchesFilter(variable)) return false
  if (!query) return true
  return (
    matches(variable.name) ||
    matches(variable.collectionName) ||
    matches(variable.description) ||
    matches(variable.resolvedType)
  )
}

function styleVisible(style: TextStyleInfo): boolean {
  if (outputMode === 'swatches' || filter === 'color' || filter === 'float' || filter === 'other') return false
  if (!query) return true
  return matches(style.name) || matches(style.description) || matches(style.fontFamily) || matches(style.fontStyle)
}

function treeHasVisibleVariable(node: TreeNode<VariableInfo>): boolean {
  return collectTreeItems(node).some(variableVisible)
}

function treeHasVisibleStyle(node: TreeNode<TextStyleInfo>): boolean {
  return collectTreeItems(node).some(styleVisible)
}

function setIndeterminate(input: HTMLInputElement, selected: number, total: number): void {
  input.checked = total > 0 && selected === total
  input.indeterminate = selected > 0 && selected < total
}

interface CheckControl {
  wrap: HTMLLabelElement
  input: HTMLInputElement
}

function checkbox(checked: boolean, onChange: (checked: boolean) => void): CheckControl {
  const wrap = document.createElement('label')
  wrap.className = 'check-wrap'
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.checked = checked
  input.tabIndex = -1
  input.disabled = generating
  input.addEventListener('click', (event) => event.stopPropagation())
  input.addEventListener('change', () => onChange(input.checked))
  const check = document.createElement('span')
  check.className = 'check'
  check.innerHTML =
    '<svg class="tick" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 6.2 4.8 8.5 9.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><svg class="dash" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M3 6h6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
  wrap.append(input, check)
  return { wrap, input }
}

function twist(id: string, hasChildren: boolean): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.tabIndex = -1
  button.className = hasChildren ? `twist${isExpanded(id) ? ' open' : ''}` : 'twist placeholder'
  button.setAttribute('aria-label', isExpanded(id) ? 'Collapse' : 'Expand')
  button.disabled = generating
  button.addEventListener('click', (event) => {
    event.stopPropagation()
    if (!hasChildren || generating) return
    toggleExpanded(id)
  })
  return button
}

function toggleExpanded(id: string): void {
  if (expanded.has(id)) expanded.delete(id)
  else expanded.add(id)
  focusedRowId = id
  render()
}

function row(depth: number, id: string, parentId: string | null, kind?: string): HTMLDivElement {
  const element = document.createElement('div')
  element.className = kind ? `row selectable ${kind}` : 'row selectable'
  element.style.paddingLeft = `${8 + depth * 16}px`
  element.tabIndex = -1
  element.dataset.rowId = id
  if (parentId) element.dataset.parentId = parentId
  element.setAttribute('role', 'treeitem')
  element.addEventListener('focus', () => {
    focusedRowId = id
    for (const item of treeRows()) item.tabIndex = item === element ? 0 : -1
  })
  return element
}

function parentState(selected: number, total: number): string | undefined {
  if (selected === 0) return undefined
  if (selected === total) return 'selected'
  return 'partial'
}

function countLabelText(selected: number, total: number): string {
  return `${selected}/${total}`
}

function hexChannel(value: number): string {
  return Math.round(Math.min(1, Math.max(0, value)) * 255)
    .toString(16)
    .padStart(2, '0')
}

function formatColorHex(color: { r: number; g: number; b: number; a: number }): string {
  const hex = `#${hexChannel(color.r)}${hexChannel(color.g)}${hexChannel(color.b)}`
  if (typeof color.a === 'number' && color.a < 1) return `${hex}${hexChannel(color.a)}`
  return hex
}

function defaultModeValue(variable: VariableInfo): string {
  const collection = catalog?.collections.find((entry) => entry.id === variable.collectionId)
  const preferred = collection ? variable.valuesByMode[collection.defaultModeId] : undefined
  const value = preferred ?? Object.values(variable.valuesByMode)[0]
  if (!value) return ''
  if (variable.resolvedType === 'FLOAT' && value.number !== undefined) return formatFloat(value.number)
  if (variable.resolvedType === 'COLOR' && value.color) return formatColorHex(value.color)
  return value.display
}

function bindLabelToggle(label: HTMLElement, input: HTMLInputElement): void {
  label.addEventListener('click', (event) => {
    event.stopPropagation()
    if (generating) return
    input.checked = !input.checked
    input.indeterminate = false
    input.dispatchEvent(new Event('change'))
  })
}

function createModeChips(collection: CollectionInfo): HTMLDivElement | null {
  if (collection.modes.length <= 1) return null
  const modes = document.createElement('div')
  modes.className = 'modes'
  const selectedModeSet = selection().modes.get(collection.id) ?? new Set(collection.modes.map((mode) => mode.id))
  selection().modes.set(collection.id, selectedModeSet)
  for (const mode of collection.modes) {
    const chip = document.createElement('button')
    chip.type = 'button'
    chip.className = 'chip'
    chip.tabIndex = -1
    chip.disabled = generating
    chip.textContent = mode.name
    chip.title = mode.name
    chip.setAttribute('aria-pressed', selectedModeSet.has(mode.id) ? 'true' : 'false')
    chip.addEventListener('click', (event) => {
      event.stopPropagation()
      if (generating) return
      if (selectedModeSet.has(mode.id)) {
        if (selectedModeSet.size > 1) selectedModeSet.delete(mode.id)
      } else {
        selectedModeSet.add(mode.id)
      }
      render()
    })
    modes.appendChild(chip)
  }
  return modes
}

function renderVariableTree(
  parent: HTMLElement,
  node: TreeNode<VariableInfo>,
  collection: CollectionInfo,
  depth: number,
  parentId: string,
): void {
  for (const child of node.children) {
    if (!treeHasVisibleVariable(child)) continue
    const id = `group:${collection.id}:${child.path}`
    const items = collectTreeItems(child).filter(variableVisible)
    const selected = items.filter((item) => selection().variables.has(item.id)).length
    const line = row(depth, id, parentId, ['group', parentState(selected, items.length)].filter(Boolean).join(' '))
    line.setAttribute('aria-expanded', isExpanded(id) ? 'true' : 'false')
    line.appendChild(twist(id, true))
    const box = checkbox(false, (checked) => {
      for (const item of collectTreeItems(child)) {
        if (!variableMatchesFilter(item)) continue
        if (checked) selection().variables.add(item.id)
        else selection().variables.delete(item.id)
      }
      focusedRowId = id
      render()
    })
    setIndeterminate(box.input, selected, items.length)
    line.appendChild(box.wrap)
    const label = document.createElement('span')
    label.className = 'label'
    label.textContent = child.name
    bindLabelToggle(label, box.input)
    line.appendChild(label)
    const meta = document.createElement('span')
    meta.className = 'meta'
    meta.textContent = countLabelText(selected, items.length)
    line.appendChild(meta)
    parent.appendChild(line)

    if (isExpanded(id)) {
      renderVariableTree(parent, child, collection, depth + 1, id)
    }
  }

  for (const variable of node.items) {
    if (!variableVisible(variable)) continue
    const id = `var:${variable.id}`
    const line = row(depth, id, parentId, selection().variables.has(variable.id) ? 'selected' : undefined)
    line.appendChild(twist(id, false))
    const box = checkbox(selection().variables.has(variable.id), (checked) => {
      if (checked) selection().variables.add(variable.id)
      else selection().variables.delete(variable.id)
      focusedRowId = id
      render()
    })
    line.appendChild(box.wrap)
    if (variable.resolvedType === 'COLOR') {
      const swatch = document.createElement('span')
      swatch.className = 'swatch'
      const collection = catalog?.collections.find((entry) => entry.id === variable.collectionId)
      const color =
        (collection ? variable.valuesByMode[collection.defaultModeId]?.color : undefined) ??
        Object.values(variable.valuesByMode)[0]?.color
      if (color) {
        swatch.style.background = `rgba(${Math.round(color.r * 255)}, ${Math.round(color.g * 255)}, ${Math.round(color.b * 255)}, ${color.a})`
      }
      line.appendChild(swatch)
    }
    const label = document.createElement('span')
    label.className = 'label'
    label.textContent = leafName(variable.name)
    label.title = variable.name
    bindLabelToggle(label, box.input)
    line.appendChild(label)
    const meta = document.createElement('span')
    meta.className = 'meta'
    meta.textContent = defaultModeValue(variable)
    line.appendChild(meta)
    parent.appendChild(line)
  }
}

function renderStyleTree(parent: HTMLElement, node: TreeNode<TextStyleInfo>, depth: number, parentId: string): void {
  for (const child of node.children) {
    if (!treeHasVisibleStyle(child)) continue
    const id = `style-group:${child.path}`
    const items = collectTreeItems(child).filter(styleVisible)
    const selected = items.filter((item) => selection().styles.has(item.id)).length
    const line = row(depth, id, parentId, ['group', parentState(selected, items.length)].filter(Boolean).join(' '))
    line.setAttribute('aria-expanded', isExpanded(id) ? 'true' : 'false')
    line.appendChild(twist(id, true))
    const box = checkbox(false, (checked) => {
      for (const item of collectTreeItems(child)) {
        if (checked) selection().styles.add(item.id)
        else selection().styles.delete(item.id)
      }
      focusedRowId = id
      render()
    })
    setIndeterminate(box.input, selected, items.length)
    line.appendChild(box.wrap)
    const label = document.createElement('span')
    label.className = 'label'
    label.textContent = child.name
    bindLabelToggle(label, box.input)
    line.appendChild(label)
    const meta = document.createElement('span')
    meta.className = 'meta'
    meta.textContent = countLabelText(selected, items.length)
    line.appendChild(meta)
    parent.appendChild(line)
    if (isExpanded(id)) renderStyleTree(parent, child, depth + 1, id)
  }

  for (const style of node.items) {
    if (!styleVisible(style)) continue
    const id = `style:${style.id}`
    const line = row(depth, id, parentId, selection().styles.has(style.id) ? 'selected' : undefined)
    line.appendChild(twist(id, false))
    const box = checkbox(selection().styles.has(style.id), (checked) => {
      if (checked) selection().styles.add(style.id)
      else selection().styles.delete(style.id)
      focusedRowId = id
      render()
    })
    line.appendChild(box.wrap)
    const label = document.createElement('span')
    label.className = 'label'
    label.textContent = leafName(style.name)
    label.title = style.name
    bindLabelToggle(label, box.input)
    line.appendChild(label)
    const meta = document.createElement('span')
    meta.className = 'meta'
    meta.textContent = `${style.fontSize}px`
    line.appendChild(meta)
    parent.appendChild(line)
  }
}

const VISUALIZATION_CHOICES: Array<[Visualization, string]> = [
  ['number', 'Number'],
  ['spacing', 'Spacing bar'],
  ['radius', 'Radius'],
  ['text', 'Text'],
]

function visualizationRadio(value: Visualization, labelText: string): HTMLButtonElement {
  const selected = floatVisualization === value
  const option = document.createElement('button')
  option.type = 'button'
  option.className = 'viz-option'
  option.disabled = generating
  option.setAttribute('role', 'radio')
  option.setAttribute('aria-checked', selected ? 'true' : 'false')
  option.setAttribute('aria-label', labelText)

  const radio = document.createElement('span')
  radio.className = 'preset-radio'
  radio.setAttribute('aria-hidden', 'true')

  const label = document.createElement('span')
  label.className = 'viz-name'
  label.textContent = labelText

  option.append(radio, label)
  option.addEventListener('click', () => {
    if (generating) return
    floatVisualization = value
    renderOptions()
  })
  return option
}

function presetPreview(id: ColorPreset): HTMLDivElement {
  const preview = document.createElement('div')
  preview.className = `preset-preview preset-preview-${id}`
  preview.setAttribute('aria-hidden', 'true')

  const column = (dark: boolean): HTMLDivElement => {
    const col = document.createElement('div')
    col.className = dark ? 'lofi-col dark' : 'lofi-col'
    const chip = document.createElement('div')
    chip.className = 'lofi-chip'
    chip.innerHTML = '<i></i><span></span><b></b>'
    col.appendChild(chip)

    if (id === 'text') {
      const specimen = document.createElement('div')
      specimen.className = 'lofi-fox'
      specimen.textContent = 'Aa'
      col.appendChild(specimen)
    } else if (id === 'background' || id === 'interactive') {
      const surface = document.createElement('div')
      surface.className = 'lofi-surface'
      surface.innerHTML = id === 'interactive' ? '<em>Aa</em><span><i></i><i></i><i></i></span>' : '<em>Aa</em><span><i></i><i></i></span>'
      col.appendChild(surface)
    } else {
      const border = document.createElement('div')
      border.className = 'lofi-border'
      border.innerHTML = '<i></i><b></b>'
      col.appendChild(border)
    }
    return col
  }

  preview.append(column(false), column(true))
  return preview
}

function presetCard(id: ColorPreset, labelText: string): HTMLButtonElement {
  const selected = selectedPreset === id
  const card = document.createElement('button')
  card.type = 'button'
  card.className = 'preset-card'
  card.disabled = generating
  card.setAttribute('role', 'radio')
  card.setAttribute('aria-checked', selected ? 'true' : 'false')
  card.setAttribute('aria-label', labelText)

  const radio = document.createElement('span')
  radio.className = 'preset-radio'
  radio.setAttribute('aria-hidden', 'true')

  const copy = document.createElement('span')
  copy.className = 'preset-copy'
  const label = document.createElement('span')
  label.className = 'preset-name'
  label.textContent = labelText
  copy.append(label, presetPreview(id))

  card.append(radio, copy)
  card.addEventListener('click', () => {
    if (generating) return
    selectedPreset = selectedPreset === id ? null : id
    renderOptions()
  })
  return card
}

function updateOverlayScroll(list: HTMLElement, thumb: HTMLElement): void {
  const overflow = list.scrollHeight - list.clientHeight
  if (overflow <= 1) {
    thumb.hidden = true
    return
  }

  thumb.hidden = false
  const track = Math.max(list.clientHeight - 12, 0)
  const thumbHeight = Math.max(24, Math.round((list.clientHeight / list.scrollHeight) * track))
  const maxTop = Math.max(track - thumbHeight, 0)
  const top = (list.scrollTop / overflow) * maxTop
  thumb.style.height = `${thumbHeight}px`
  thumb.style.transform = `translateY(${top}px)`
}

function bindOverlayScroll(list: HTMLElement, thumb: HTMLElement): void {
  const update = () => updateOverlayScroll(list, thumb)
  list.addEventListener('scroll', update, { passive: true })
  new ResizeObserver(update).observe(list)
}

function renderOptions(): void {
  if (!catalog || outputMode === 'swatches' || outputMode === 'props') {
    optionsWrap.hidden = true
    options.replaceChildren()
    optionsThumb.hidden = true
    return
  }

  const ambiguous = catalog.variables.filter(
    (variable) => selection().variables.has(variable.id) && variable.inferredKind === 'ambiguous',
  )

  optionsWrap.hidden = false
  options.replaceChildren()

  const presetTitle = document.createElement('p')
  presetTitle.className = 'section-title'
  presetTitle.textContent = 'Presets'
  options.appendChild(presetTitle)
  const presetGrid = document.createElement('div')
  presetGrid.className = 'preset-grid'
  presetGrid.setAttribute('role', 'radiogroup')
  presetGrid.setAttribute('aria-label', 'Presets')
  for (const preset of PRESET_OPTIONS) {
    presetGrid.appendChild(presetCard(preset.id, preset.label))
  }
  options.appendChild(presetGrid)

  if (ambiguous.length === 0) {
    updateOverlayScroll(options, optionsThumb)
    return
  }

  const title = document.createElement('p')
  title.className = 'section-title'
  title.textContent = 'Float visualization'
  options.appendChild(title)

  const group = document.createElement('div')
  group.className = 'viz-grid'
  group.setAttribute('role', 'radiogroup')
  group.setAttribute('aria-label', 'Float visualization')
  for (const [choice, text] of VISUALIZATION_CHOICES) {
    group.appendChild(visualizationRadio(choice, text))
  }
  options.appendChild(group)
  updateOverlayScroll(options, optionsThumb)
}

function selectedCount(): number {
  if (outputMode === 'props') return selectedComponents.length
  if (outputMode === 'swatches') {
    return catalog?.variables.filter((variable) => selection().variables.has(variable.id) && variable.resolvedType === 'COLOR').length ?? 0
  }
  return selection().variables.size + selection().styles.size
}

function updateSelectionTitle(): void {
  if (outputMode === 'props') {
    selectionTitle.textContent = 'Component'
    return
  }
  if (outputMode === 'swatches') {
    selectionTitle.textContent = 'Colors'
    return
  }
  selectionTitle.textContent = filter === 'styles' ? 'Text styles' : 'Variables'
}

function actionLabel(): string {
  const total = selectedCount()
  if (generating) {
    if (outputMode === 'props') return 'Generating props table…'
    return outputMode === 'swatches' ? 'Generating swatches…' : 'Generating documentation…'
  }
  if (outputMode === 'props') return total === 0 ? 'Select a component' : total === 1 ? 'Generate props table' : `Generate ${total} tables`
  if (total === 0) return outputMode === 'swatches' ? 'Select colors' : 'Select tokens'
  if (outputMode === 'swatches') return `Generate ${total} swatches`
  return `Generate ${total} selected`
}

function setBusy(busy: boolean): void {
  generating = busy
  selectAllButton.disabled = busy
  clearButton.disabled = busy
  expandToggleButton.disabled = busy
  searchInput.disabled = busy
  docsModeButton.disabled = busy
  swatchModeButton.disabled = busy
  propsModeButton.disabled = busy
  for (const button of filterButtons) button.disabled = busy
  content.classList.toggle('busy', busy)
}

function updateFooter(): void {
  const total = selectedCount()
  if (!generating) {
    countLabel.textContent =
      outputMode === 'props' ? `${total} component${total === 1 ? '' : 's'}` : `${total} selected`
  }
  generateButton.disabled = generating || total === 0
  if (generating) {
    generateButton.innerHTML = `<span class="spinner" aria-hidden="true"></span>${actionLabel()}`
    return
  }
  generateButton.textContent = actionLabel()
}

function treeRows(): HTMLElement[] {
  return Array.from(content.querySelectorAll<HTMLElement>('.row'))
}

function restoreFocus(shouldFocus: boolean): void {
  const rows = treeRows()
  if (rows.length === 0) return
  const target = rows.find((item) => item.dataset.rowId === focusedRowId) ?? rows[0]
  for (const item of rows) item.tabIndex = item === target ? 0 : -1
  if (shouldFocus) {
    target.focus()
    target.scrollIntoView({ block: 'nearest' })
  }
}

function collectExpandableIds(): string[] {
  if (!catalog) return []
  const ids: string[] = []
  if (filter !== 'styles') {
    for (const collection of catalog.collections) {
      const visible = catalog.variables.filter((variable) => variable.collectionId === collection.id && variableVisible(variable))
      if (visible.length === 0) continue
      ids.push(`collection:${collection.id}`)
      const walk = (node: TreeNode<VariableInfo>) => {
        for (const child of node.children) {
          if (!treeHasVisibleVariable(child)) continue
          ids.push(`group:${collection.id}:${child.path}`)
          walk(child)
        }
      }
      walk(buildTree(visible))
    }
  }
  if (outputMode === 'documentation' && (filter === 'all' || filter === 'styles')) {
    const visibleStyles = catalog.textStyles.filter(styleVisible)
    if (visibleStyles.length > 0) {
      ids.push('styles')
      const walk = (node: TreeNode<TextStyleInfo>) => {
        for (const child of node.children) {
          if (!treeHasVisibleStyle(child)) continue
          ids.push(`style-group:${child.path}`)
          walk(child)
        }
      }
      walk(buildTree(visibleStyles))
    }
  }
  return ids
}

function allExpanded(): boolean {
  const ids = collectExpandableIds()
  return ids.length > 0 && ids.every((id) => expanded.has(id))
}

function updateExpandToggle(): void {
  const collapse = allExpanded()
  expandToggleButton.textContent = collapse ? 'Collapse all' : 'Expand all'
  expandToggleButton.setAttribute('aria-pressed', collapse ? 'true' : 'false')
}

function splitValues(value: string): string[] {
  const parts = value
    .split(' | ')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
  return parts.length > 0 ? parts : ['—']
}

function appendBadges(parent: HTMLElement, values: string[]): void {
  const wrap = document.createElement('span')
  wrap.className = 'props-values'
  values.forEach((value, index) => {
    const badge = document.createElement('span')
    badge.className = 'props-badge'
    badge.textContent = value
    badge.title = value
    if (index === 0) {
      wrap.appendChild(badge)
      return
    }
    const pair = document.createElement('span')
    pair.className = 'props-pair'
    const sep = document.createElement('span')
    sep.className = 'props-sep'
    sep.textContent = '|'
    pair.appendChild(sep)
    pair.appendChild(badge)
    wrap.appendChild(pair)
  })
  parent.appendChild(wrap)
}

function renderProps(): void {
  content.replaceChildren()
  if (selectedComponents.length === 0) {
    const empty = document.createElement('p')
    empty.className = 'empty'
    empty.textContent = 'Select a component, component set, or instance on the canvas.'
    content.appendChild(empty)
    return
  }

  for (const component of selectedComponents) {
    const block = document.createElement('section')
    block.className = 'props-block'
    const title = document.createElement('p')
    title.className = 'props-title'
    title.textContent = component.name
    block.appendChild(title)

    const table = document.createElement('div')
    table.className = 'props-table'
    const header = document.createElement('div')
    header.className = 'props-row header'
    header.innerHTML = '<span>Prop</span><span>Type</span><span>Default</span>'
    table.appendChild(header)

    if (component.props.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'props-empty'
      empty.textContent = 'No component properties'
      table.appendChild(empty)
    } else {
      for (const prop of component.props) {
        const row = document.createElement('div')
        row.className = 'props-row'
        const name = document.createElement('span')
        name.className = 'props-name'
        name.textContent = prop.name
        name.title = prop.name
        row.appendChild(name)
        appendBadges(row, splitValues(prop.type))
        appendBadges(row, splitValues(prop.defaultValue))
        table.appendChild(row)
      }
    }
    block.appendChild(table)
    content.appendChild(block)
  }
}

function render(): void {
  if (!catalog) return
  const scrollTop = content.scrollTop
  const activeWasTree = content.contains(document.activeElement)
  content.replaceChildren()
  docsModeButton.setAttribute('aria-selected', outputMode === 'documentation' ? 'true' : 'false')
  swatchModeButton.setAttribute('aria-selected', outputMode === 'swatches' ? 'true' : 'false')
  propsModeButton.setAttribute('aria-selected', outputMode === 'props' ? 'true' : 'false')
  filters.hidden = outputMode !== 'documentation'
  swatchHint.hidden = outputMode !== 'swatches'
  searchWrap.hidden = outputMode === 'props'
  sectionHead.hidden = outputMode === 'props'
  for (const button of filterButtons) {
    button.setAttribute('aria-selected', button.dataset.filter === filter ? 'true' : 'false')
  }
  updateSelectionTitle()
  updateExpandToggle()

  if (outputMode === 'props') {
    renderProps()
    renderOptions()
    updateFooter()
    content.scrollTop = scrollTop
    updateOverlayScroll(content, listThumb)
    return
  }

  if (catalog.collections.length === 0 && catalog.textStyles.length === 0) {
    const empty = document.createElement('p')
    empty.className = 'empty'
    empty.textContent = 'No local variables or text styles found in this file.'
    content.appendChild(empty)
    renderOptions()
    updateFooter()
    content.scrollTop = scrollTop
    updateOverlayScroll(content, listThumb)
    return
  }

  if (catalog.collections.length > 0 && filter !== 'styles') {
    for (const collection of catalog.collections) {
      const variables = catalog.variables.filter((variable) => variable.collectionId === collection.id)
      const visible = variables.filter(variableVisible)
      if (visible.length === 0) continue

      const id = `collection:${collection.id}`
      const selected = visible.filter((variable) => selection().variables.has(variable.id)).length
      const line = row(0, id, null, ['collection', parentState(selected, visible.length)].filter(Boolean).join(' '))
      line.setAttribute('aria-expanded', isExpanded(id) ? 'true' : 'false')
      line.appendChild(twist(id, true))
      const box = checkbox(false, (checked) => {
        for (const variable of visible) {
          if (checked) selection().variables.add(variable.id)
          else selection().variables.delete(variable.id)
        }
        focusedRowId = id
        render()
      })
      setIndeterminate(box.input, selected, visible.length)
      line.appendChild(box.wrap)
      const label = document.createElement('span')
      label.className = 'label'
      label.textContent = collection.name
      bindLabelToggle(label, box.input)
      line.appendChild(label)
      const meta = document.createElement('span')
      meta.className = 'meta'
      meta.textContent = countLabelText(selected, visible.length)
      line.appendChild(meta)
      const block = document.createElement('div')
      block.className = 'collection-block'
      block.appendChild(line)
      const modes = createModeChips(collection)
      if (modes) block.appendChild(modes)
      content.appendChild(block)

      if (isExpanded(id)) {
        renderVariableTree(content, buildTree(visible), collection, 1, id)
      }
    }
  }

  if (catalog.textStyles.length > 0 && outputMode === 'documentation' && (filter === 'all' || filter === 'styles')) {
    const visibleStyles = catalog.textStyles.filter(styleVisible)
    if (visibleStyles.length > 0) {
      if (filter === 'all') {
        const section = document.createElement('p')
        section.className = 'section-label'
        section.textContent = 'Text styles'
        content.appendChild(section)
      }

      const id = 'styles'
      const selected = visibleStyles.filter((style) => selection().styles.has(style.id)).length
      const line = row(0, id, null, ['collection', parentState(selected, visibleStyles.length)].filter(Boolean).join(' '))
      line.setAttribute('aria-expanded', isExpanded(id) ? 'true' : 'false')
      line.appendChild(twist(id, true))
      const box = checkbox(false, (checked) => {
        for (const style of visibleStyles) {
          if (checked) selection().styles.add(style.id)
          else selection().styles.delete(style.id)
        }
        focusedRowId = id
        render()
      })
      setIndeterminate(box.input, selected, visibleStyles.length)
      line.appendChild(box.wrap)
      const label = document.createElement('span')
      label.className = 'label'
      label.textContent = 'All text styles'
      bindLabelToggle(label, box.input)
      line.appendChild(label)
      const meta = document.createElement('span')
      meta.className = 'meta'
      meta.textContent = countLabelText(selected, visibleStyles.length)
      line.appendChild(meta)
      content.appendChild(line)

      if (isExpanded(id)) {
        renderStyleTree(content, buildTree(visibleStyles), 1, id)
      }
    }
  }

  renderOptions()
  updateFooter()
  content.scrollTop = scrollTop
  updateOverlayScroll(content, listThumb)
  restoreFocus(activeWasTree)
}

function currentRequest(): GenerateRequest {
  const modeIdsByCollection: Record<string, string[]> = {}
  if (catalog) {
    for (const collection of catalog.collections) {
      const selected = selection().modes.get(collection.id)
      modeIdsByCollection[collection.id] = selected
        ? [...selected]
        : collection.modes.map((mode) => mode.id)
    }
  }

  const variableIds =
    outputMode === 'swatches'
      ? [...selection().variables].filter((id) => catalog?.variables.find((variable) => variable.id === id)?.resolvedType === 'COLOR')
      : [...selection().variables]

  const visualizations: Record<string, Visualization> = {}
  if (catalog && outputMode === 'documentation') {
    for (const variable of catalog.variables) {
      if (selection().variables.has(variable.id) && variable.inferredKind === 'ambiguous') {
        visualizations[variable.id] = floatVisualization
      }
    }
  }

  return {
    variableIds,
    textStyleIds: outputMode === 'documentation' ? [...selection().styles] : [],
    modeIdsByCollection,
    visualizations,
    outputMode,
    presets: outputMode === 'documentation' && selectedPreset ? [selectedPreset] : [],
  }
}

function focusRow(rowElement: HTMLElement | undefined): void {
  if (!rowElement) return
  focusedRowId = rowElement.dataset.rowId ?? null
  for (const item of treeRows()) item.tabIndex = item === rowElement ? 0 : -1
  rowElement.focus()
  rowElement.scrollIntoView({ block: 'nearest' })
}

content.addEventListener('keydown', (event) => {
  if (generating) return
  const rows = treeRows()
  const current = (document.activeElement as HTMLElement | null)?.closest('.row') as HTMLElement | null
  if (!current) return
  const index = rows.indexOf(current)
  const expandId = current.dataset.rowId
  const expandable = current.hasAttribute('aria-expanded')

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    focusRow(rows[Math.min(index + 1, rows.length - 1)])
    return
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    focusRow(rows[Math.max(index - 1, 0)])
    return
  }
  if (event.key === 'ArrowRight') {
    event.preventDefault()
    if (expandable && expandId && current.getAttribute('aria-expanded') === 'false') {
      toggleExpanded(expandId)
      return
    }
    focusRow(rows[index + 1])
    return
  }
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    if (expandable && expandId && current.getAttribute('aria-expanded') === 'true') {
      toggleExpanded(expandId)
      return
    }
    const parentId = current.dataset.parentId
    focusRow(rows.find((item) => item.dataset.rowId === parentId))
    return
  }
  if (event.key === ' ' || event.key === 'Spacebar') {
    event.preventDefault()
    const input = current.querySelector('input')
    if (!input) return
    input.checked = input.indeterminate ? true : !input.checked
    input.indeterminate = false
    input.dispatchEvent(new Event('change'))
    return
  }
  if (event.key === 'Enter' && expandable && expandId) {
    event.preventDefault()
    toggleExpanded(expandId)
  }
})

searchInput.addEventListener('input', () => {
  query = searchInput.value.trim().toLowerCase()
  render()
})

selectAllButton.addEventListener('click', () => {
  if (!catalog || generating) return
  for (const variable of catalog.variables) {
    if (variableVisible(variable)) selection().variables.add(variable.id)
  }
  for (const style of catalog.textStyles) {
    if (styleVisible(style)) selection().styles.add(style.id)
  }
  render()
})

clearButton.addEventListener('click', () => {
  if (generating) return
  selection().variables.clear()
  selection().styles.clear()
  render()
})

expandToggleButton.addEventListener('click', () => {
  if (generating) return
  if (allExpanded()) expanded.clear()
  else for (const id of collectExpandableIds()) expanded.add(id)
  render()
})

docsModeButton.addEventListener('click', () => {
  if (generating) return
  outputMode = 'documentation'
  filter = 'all'
  render()
})

swatchModeButton.addEventListener('click', () => {
  if (generating) return
  outputMode = 'swatches'
  filter = 'color'
  render()
})

propsModeButton.addEventListener('click', () => {
  if (generating) return
  outputMode = 'props'
  render()
})

for (const button of filterButtons) {
  button.addEventListener('click', () => {
    if (generating) return
    filter = (button.dataset.filter as typeof filter) ?? 'all'
    render()
  })
}

generateButton.addEventListener('click', () => {
  setBusy(true)
  updateFooter()
  post({ type: 'generate', payload: currentRequest() })
})

window.onmessage = (event: MessageEvent<{ pluginMessage?: PluginMessage }>) => {
  const message = event.data.pluginMessage
  if (!message) return

  if (message.type === 'component-selection') {
    selectedComponents = message.components
    if (outputMode === 'props') render()
    return
  }

  if (message.type === 'catalog') {
    catalog = message.catalog
    setBusy(false)
    for (const mode of ['documentation', 'swatches'] as const) {
      for (const collection of catalog.collections) {
        if (!selections[mode].modes.has(collection.id)) {
          selections[mode].modes.set(collection.id, new Set(collection.modes.map((entry) => entry.id)))
        }
      }
    }
    render()
    return
  }

  if (message.type === 'progress') {
    countLabel.textContent = message.message
    generateButton.innerHTML = `<span class="spinner" aria-hidden="true"></span>${message.message}`
    return
  }

  if (message.type === 'error') {
    setBusy(false)
    updateFooter()
    return
  }

  if (message.type === 'done') {
    setBusy(false)
    updateFooter()
  }
}

bindOverlayScroll(content, listThumb)
bindOverlayScroll(options, optionsThumb)
post({ type: 'ui-ready' })
