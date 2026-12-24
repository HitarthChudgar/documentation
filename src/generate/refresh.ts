import { PLUGIN_DATA_KEY, ROOT_ID_KEY, ROOT_MARKER } from './constants'

export async function findExistingRoot(): Promise<FrameNode | null> {
  const storedId = figma.root.getPluginData(ROOT_ID_KEY)
  if (storedId) {
    const node = await figma.getNodeByIdAsync(storedId)
    if (node && node.type === 'FRAME' && !node.removed) {
      return node
    }
  }

  const match = figma.currentPage.findOne(
    (node) => node.type === 'FRAME' && node.getPluginData(PLUGIN_DATA_KEY) === ROOT_MARKER,
  )
  return match && match.type === 'FRAME' ? match : null
}

export function stampRoot(root: FrameNode): void {
  root.setPluginData(PLUGIN_DATA_KEY, ROOT_MARKER)
  figma.root.setPluginData(ROOT_ID_KEY, root.id)
}

export function placeNewRoot(root: FrameNode): void {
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

export function clearChildren(node: FrameNode): void {
  for (const child of [...node.children]) {
    child.remove()
  }
}
