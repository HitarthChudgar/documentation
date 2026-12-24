import { PLUGIN_DATA_KEY, ROOT_MARKER } from './constants'

export function stampRoot(root: SectionNode): void {
  root.setPluginData(PLUGIN_DATA_KEY, ROOT_MARKER)
}

export function placeNewRoot(root: SectionNode): void {
  const siblings = figma.currentPage.children.filter((node) => node.id !== root.id)
  if (siblings.length === 0) {
    root.x = 0
    root.y = 0
    return
  }

  const maxX = Math.max(...siblings.map((node) => node.x + node.width))
  const minY = Math.min(...siblings.map((node) => node.y))
  root.x = maxX + 80
  root.y = minY
}
