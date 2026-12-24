export interface TreeNode<T> {
  name: string
  path: string
  children: TreeNode<T>[]
  items: T[]
}

export function splitName(name: string): string[] {
  const separator = name.includes('/') ? '/' : '.'
  return name
    .split(separator)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
}

export function leafName(name: string): string {
  const parts = splitName(name)
  return parts[parts.length - 1] ?? name
}

export function compareTokenValues(
  left: { name: string; valuesByMode: Record<string, { number?: number }> },
  right: { name: string; valuesByMode: Record<string, { number?: number }> },
  modeId: string,
): number {
  const leftValue = left.valuesByMode[modeId]?.number
  const rightValue = right.valuesByMode[modeId]?.number
  if (leftValue === undefined && rightValue === undefined) return compareLabels(left.name, right.name)
  if (leftValue === undefined) return 1
  if (rightValue === undefined) return -1
  if (leftValue !== rightValue) return leftValue - rightValue
  return compareLabels(left.name, right.name)
}

export function compareLabels(left: string, right: string): number {
  const leftParts = left.match(/\d+|\D+/g) ?? [left]
  const rightParts = right.match(/\d+|\D+/g) ?? [right]
  const length = Math.max(leftParts.length, rightParts.length)

  for (let index = 0; index < length; index += 1) {
    const leftPart = leftParts[index]
    const rightPart = rightParts[index]
    if (leftPart === undefined) return -1
    if (rightPart === undefined) return 1

    const leftNumber = Number(leftPart)
    const rightNumber = Number(rightPart)
    const leftIsNumber = leftPart.trim() !== '' && !Number.isNaN(leftNumber)
    const rightIsNumber = rightPart.trim() !== '' && !Number.isNaN(rightNumber)

    if (leftIsNumber && rightIsNumber) {
      if (leftNumber !== rightNumber) return leftNumber - rightNumber
      continue
    }

    const compared = leftPart.localeCompare(rightPart)
    if (compared !== 0) return compared
  }

  return 0
}

export function buildTree<T extends { name: string }>(items: T[]): TreeNode<T> {
  const root: TreeNode<T> = { name: '', path: '', children: [], items: [] }

  for (const item of items) {
    const parts = splitName(item.name)
    if (parts.length === 0) {
      root.items.push(item)
      continue
    }

    let node = root
    for (let index = 0; index < parts.length - 1; index += 1) {
      const part = parts[index]
      const path = parts.slice(0, index + 1).join('/')
      let child = node.children.find((entry) => entry.name === part)
      if (!child) {
        child = { name: part, path, children: [], items: [] }
        node.children.push(child)
      }
      node = child
    }

    node.items.push(item)
  }

  return root
}

export function collectTreeItems<T>(node: TreeNode<T>): T[] {
  const items = [...node.items]
  for (const child of node.children) {
    items.push(...collectTreeItems(child))
  }
  return items
}
