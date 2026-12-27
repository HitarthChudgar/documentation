import { collectCatalog } from './data/collect'
import { collectSelectedComponents } from './data/components'
import { buildDocumentation } from './generate/document'
import { buildPropsDocumentation } from './generate/props'
import { placeNewRoot, stampRoot } from './generate/refresh'
import type { GenerateContext } from './generate/context'
import type { Catalog, GenerateRequest, UiMessage } from './shared/types'

figma.showUI(__html__, {
  themeColors: true,
  width: 380,
  height: 680,
  title: 'Design System Documentation',
})

async function loadLiveMaps(catalog: Catalog): Promise<Pick<GenerateContext, 'collections' | 'variables' | 'styles'>> {
  const collections = new Map<string, VariableCollection>()
  const variables = new Map<string, Variable>()
  const styles = new Map<string, TextStyle>()

  for (const collection of catalog.collections) {
    const live = await figma.variables.getVariableCollectionByIdAsync(collection.id)
    if (live) collections.set(collection.id, live)
  }

  for (const variable of catalog.variables) {
    const live = await figma.variables.getVariableByIdAsync(variable.id)
    if (live) variables.set(variable.id, live)
  }

  for (const style of catalog.textStyles) {
    const live = await figma.getStyleByIdAsync(style.id)
    if (live && live.type === 'TEXT') styles.set(style.id, live)
  }

  return { collections, variables, styles }
}

async function sendCatalog(): Promise<void> {
  const catalog = await collectCatalog()
  figma.ui.postMessage({ type: 'catalog', catalog })
}

async function sendComponentSelection(): Promise<void> {
  const components = await collectSelectedComponents()
  figma.ui.postMessage({ type: 'component-selection', components })
}

async function finishRoot(root: SectionNode, message: string): Promise<void> {
  stampRoot(root)
  const parent = root.parent
  if (parent && parent.type === 'PAGE' && parent.id !== figma.currentPage.id) {
    await figma.setCurrentPageAsync(parent)
  }
  figma.currentPage.selection = [root]
  figma.viewport.scrollAndZoomIntoView([root])
  figma.notify(message)
  figma.ui.postMessage({ type: 'done', refreshed: false })
}

async function generateProps(): Promise<void> {
  const components = await collectSelectedComponents()
  if (components.length === 0) {
    const message = 'Select a component to create a props table.'
    figma.notify(message, { error: true })
    figma.ui.postMessage({ type: 'error', message })
    return
  }

  figma.ui.postMessage({
    type: 'progress',
    message: `Reading ${components.length === 1 ? components[0].name : `${components.length} components`}`,
  })

  const root = figma.createSection()
  figma.currentPage.appendChild(root)
  placeNewRoot(root)

  try {
    await buildPropsDocumentation(root, components)
  } catch (error) {
    root.remove()
    throw error
  }

  await finishRoot(root, 'Props table generated')
}

async function generate(payload: GenerateRequest): Promise<void> {
  if (payload.outputMode === 'props') {
    await generateProps()
    return
  }

  if (payload.variableIds.length === 0 && payload.textStyleIds.length === 0) {
    const message = payload.outputMode === 'swatches' ? 'Select at least one color.' : 'Select at least one variable or text style.'
    figma.notify(message, { error: true })
    figma.ui.postMessage({ type: 'error', message })
    return
  }

  const total = payload.variableIds.length + payload.textStyleIds.length
  figma.ui.postMessage({
    type: 'progress',
    message: `Collecting tokens · ${total} selected`,
  })
  const catalog = await collectCatalog()
  const live = await loadLiveMaps(catalog)
  const context: GenerateContext = {
    request: payload,
    catalog,
    ...live,
  }

  const root = figma.createSection()
  figma.currentPage.appendChild(root)
  placeNewRoot(root)

  try {
    await buildDocumentation(root, context, (message) => {
      figma.ui.postMessage({ type: 'progress', message })
    })
  } catch (error) {
    root.remove()
    throw error
  }

  await finishRoot(root, payload.outputMode === 'swatches' ? 'Swatches generated' : 'Documentation generated')
  await sendCatalog()
  await sendComponentSelection()
}

figma.on('selectionchange', () => {
  void sendComponentSelection()
})

figma.ui.onmessage = async (message: UiMessage) => {
  try {
    if (message.type === 'ui-ready') {
      await sendCatalog()
      await sendComponentSelection()
      return
    }
    if (message.type === 'generate') {
      await generate(message.payload)
      return
    }
    if (message.type === 'cancel') {
      figma.closePlugin()
    }
  } catch (error) {
    const text = error instanceof Error ? error.message : 'Something went wrong.'
    figma.ui.postMessage({ type: 'error', message: text })
    figma.notify(text, { error: true })
  }
}
