import { collectCatalog } from './data/collect'
import { buildDocumentation } from './generate/document'
import { clearChildren, findExistingRoot, placeNewRoot, stampRoot } from './generate/refresh'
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
  const existing = await findExistingRoot()
  const catalog = await collectCatalog(Boolean(existing))
  figma.ui.postMessage({ type: 'catalog', catalog })
}

async function generate(payload: GenerateRequest): Promise<void> {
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
  const existing = await findExistingRoot()
  const catalog = await collectCatalog(Boolean(existing))
  const live = await loadLiveMaps(catalog)
  const context: GenerateContext = {
    request: payload,
    catalog,
    ...live,
  }

  const refreshed = Boolean(existing)
  const root = existing ?? figma.createFrame()
  if (!existing) {
    figma.currentPage.appendChild(root)
    placeNewRoot(root)
  } else {
    clearChildren(root)
  }

  await buildDocumentation(root, context, (message) => {
    figma.ui.postMessage({ type: 'progress', message })
  })

  stampRoot(root)
  const parent = root.parent
  if (parent && parent.type === 'PAGE' && parent.id !== figma.currentPage.id) {
    await figma.setCurrentPageAsync(parent)
  }
  figma.currentPage.selection = [root]
  figma.viewport.scrollAndZoomIntoView([root])
  const swatches = payload.outputMode === 'swatches'
  figma.notify(
    swatches
      ? refreshed
        ? 'Swatches refreshed'
        : 'Swatches generated'
      : refreshed
        ? 'Documentation refreshed'
        : 'Documentation generated',
  )
  figma.ui.postMessage({ type: 'done', refreshed })
  await sendCatalog()
}

figma.ui.onmessage = async (message: UiMessage) => {
  try {
    if (message.type === 'ui-ready') {
      await sendCatalog()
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
