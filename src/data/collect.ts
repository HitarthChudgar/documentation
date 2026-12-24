import { inferVariableKind } from './infer'
import {
  formatLetterSpacing,
  formatLineHeight,
  formatTextCase,
  formatTextDecoration,
} from './format'
import { describeResolvedValue, resolveVariableValue } from './resolve'
import type {
  Catalog,
  CollectionInfo,
  ResolvedModeValue,
  TextStyleInfo,
  VariableInfo,
} from '../shared/types'

function isLocalCollection(collection: VariableCollection): boolean {
  return collection.remote === false
}

async function collectVariable(
  variable: Variable,
  collection: VariableCollection,
): Promise<VariableInfo> {
  const valuesByMode: Record<string, ResolvedModeValue> = {}

  for (const mode of collection.modes) {
    const resolved = await resolveVariableValue(variable, collection, mode.modeId)
    const described = describeResolvedValue(variable.resolvedType, resolved.value)
    valuesByMode[mode.modeId] = {
      modeId: mode.modeId,
      modeName: mode.name,
      aliasId: resolved.aliasId,
      aliasName: resolved.aliasName,
      ...described,
    }
  }

  return {
    id: variable.id,
    name: variable.name,
    collectionId: collection.id,
    collectionName: collection.name,
    resolvedType: variable.resolvedType,
    description: variable.description,
    scopes: [...variable.scopes],
    hiddenFromPublishing: variable.hiddenFromPublishing,
    inferredKind: inferVariableKind(variable.resolvedType, variable.name, variable.scopes),
    valuesByMode,
  }
}

function collectTextStyle(style: TextStyle): TextStyleInfo {
  const extras = [
    formatTextCase(style.textCase),
    formatTextDecoration(style.textDecoration),
  ].filter((value): value is string => Boolean(value))

  return {
    id: style.id,
    name: style.name,
    fontFamily: style.fontName.family,
    fontStyle: style.fontName.style,
    fontSize: style.fontSize,
    lineHeight: formatLineHeight(style.lineHeight),
    letterSpacing: formatLetterSpacing(style.letterSpacing),
    textCase: extras.find((value) => value.toLowerCase().includes('case') || value.includes('caps')) ?? 'Original',
    textDecoration: formatTextDecoration(style.textDecoration) ?? 'None',
  }
}

export async function collectCatalog(hasExistingDocs: boolean): Promise<Catalog> {
  const collections = (await figma.variables.getLocalVariableCollectionsAsync()).filter(
    isLocalCollection,
  )
  const variables = await figma.variables.getLocalVariablesAsync()
  const styles = await figma.getLocalTextStylesAsync()

  const collectionInfos: CollectionInfo[] = collections.map((collection) => ({
    id: collection.id,
    name: collection.name,
    modes: collection.modes.map((mode) => ({ id: mode.modeId, name: mode.name })),
    defaultModeId: collection.defaultModeId,
    hiddenFromPublishing: collection.hiddenFromPublishing,
    isExtension: collection.isExtension,
  }))

  const collectionById = new Map(collections.map((collection) => [collection.id, collection]))
  const variableInfos: VariableInfo[] = []

  for (const collection of collections) {
    for (const variableId of collection.variableIds) {
      const variable = variables.find((entry) => entry.id === variableId)
      if (!variable || variable.remote) continue
      const owner = collectionById.get(variable.variableCollectionId)
      if (!owner) continue
      if (collection.isExtension && owner.id !== collection.id) {
        variableInfos.push(await collectVariable(variable, collection))
        continue
      }
      if (!collection.isExtension) {
        variableInfos.push(await collectVariable(variable, collection))
      }
    }
  }

  return {
    fileName: figma.root.name,
    collections: collectionInfos,
    variables: variableInfos,
    textStyles: styles.map(collectTextStyle),
    hasExistingDocs,
  }
}
