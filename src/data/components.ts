import { compareLabels } from './hierarchy'
import type { ComponentPropInfo, ComponentPropsInfo } from '../shared/types'

const TYPE_LABELS: Record<ComponentPropertyType, string> = {
  BOOLEAN: 'Boolean',
  TEXT: 'Text',
  INSTANCE_SWAP: 'Instance swap',
  VARIANT: 'Variant',
  SLOT: 'Slot',
}

function displayName(raw: string): string {
  const hash = raw.indexOf('#')
  return hash === -1 ? raw : raw.slice(0, hash)
}

function formatDefault(value: string | boolean): string {
  if (typeof value === 'boolean') return value ? 'True' : 'False'
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : '—'
}

function joinTypes(values: string[]): string {
  const unique: string[] = []
  for (const value of values) {
    const trimmed = value.trim()
    if (trimmed.length === 0 || unique.includes(trimmed)) continue
    unique.push(trimmed)
  }
  return unique.length > 0 ? unique.join(' | ') : '—'
}

async function resolveInstanceName(key: string, preferredType?: InstanceSwapPreferredValue['type']): Promise<string> {
  if (!key) return '—'
  const tryComponent = preferredType !== 'COMPONENT_SET'
  const trySet = preferredType !== 'COMPONENT'
  if (tryComponent) {
    try {
      const component = await figma.importComponentByKeyAsync(key)
      return component.name
    } catch {
      // Fall through to a component set or the raw key.
    }
  }
  if (trySet) {
    try {
      const set = await figma.importComponentSetByKeyAsync(key)
      return set.name
    } catch {
      // Keep the key when the asset cannot be imported.
    }
  }
  return key
}

async function resolvePreferredNames(values: InstanceSwapPreferredValue[] | undefined): Promise<string[]> {
  if (!values || values.length === 0) return []
  const names: string[] = []
  for (const value of values) {
    names.push(await resolveInstanceName(value.key, value.type))
  }
  return names
}

async function typeLabel(
  definition: ComponentPropertyDefinitions[string],
  defaultValue: string,
): Promise<string> {
  if (definition.type === 'VARIANT') {
    const options = definition.variantOptions ?? []
    return joinTypes(options.length > 0 ? options : [defaultValue])
  }
  if (definition.type === 'BOOLEAN') return 'True | False'
  if (definition.type === 'INSTANCE_SWAP' || definition.type === 'SLOT') {
    const names = await resolvePreferredNames(definition.preferredValues)
    if (defaultValue !== '—' && !names.includes(defaultValue)) names.unshift(defaultValue)
    if (names.length > 0) return joinTypes(names)
  }
  return TYPE_LABELS[definition.type]
}

async function readProps(node: ComponentNode | ComponentSetNode): Promise<ComponentPropInfo[]> {
  const definitions = node.componentPropertyDefinitions
  const props: ComponentPropInfo[] = []

  for (const [rawName, definition] of Object.entries(definitions)) {
    let defaultValue = formatDefault(definition.defaultValue)
    if (definition.type === 'INSTANCE_SWAP' && typeof definition.defaultValue === 'string') {
      defaultValue = await resolveInstanceName(definition.defaultValue)
    }
    props.push({
      name: displayName(rawName),
      kind: TYPE_LABELS[definition.type],
      type: await typeLabel(definition, defaultValue),
      defaultValue,
    })
  }

  return props.sort((left, right) => {
    if (left.kind === 'Variant' && right.kind !== 'Variant') return -1
    if (right.kind === 'Variant' && left.kind !== 'Variant') return 1
    return compareLabels(left.name, right.name)
  })
}

async function componentFromNode(node: SceneNode): Promise<ComponentNode | ComponentSetNode | null> {
  let current: BaseNode | null = node
  while (current && current.type !== 'PAGE' && current.type !== 'DOCUMENT') {
    if (current.type === 'COMPONENT_SET') return current
    if (current.type === 'COMPONENT') {
      return current.parent?.type === 'COMPONENT_SET' ? current.parent : current
    }
    if (current.type === 'INSTANCE') {
      const main = await current.getMainComponentAsync()
      if (!main) return null
      return main.parent?.type === 'COMPONENT_SET' ? main.parent : main
    }
    current = current.parent
  }
  return null
}

export async function collectSelectedComponents(): Promise<ComponentPropsInfo[]> {
  const seen = new Set<string>()
  const components: ComponentPropsInfo[] = []

  for (const node of figma.currentPage.selection) {
    const component = await componentFromNode(node)
    if (!component || seen.has(component.id)) continue
    seen.add(component.id)
    components.push({
      id: component.id,
      name: component.name,
      props: await readProps(component),
    })
  }

  return components
}
