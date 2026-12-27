"use strict";
(() => {
  // src/data/infer.ts
  var RADIUS_NAME = /(^|[/.])(radius|radii|corner|rounded)([/.]|$)/i;
  var FONT_SIZE_NAME = /(^|[/.])(font-size|fontsize|type-size)([/.]|$)/i;
  var SPACING_NAME = /(^|[/.])(space|spacing|gap|padding|margin|inset|size|sizing|width|height|dimension|dimensions)([/.]|$)/i;
  var OPACITY_NAME = /(^|[/.])(opacity|alpha)([/.]|$)/i;
  var TYPOGRAPHY_SCOPES = /* @__PURE__ */ new Set([
    "FONT_SIZE",
    "LINE_HEIGHT",
    "LETTER_SPACING",
    "PARAGRAPH_SPACING",
    "PARAGRAPH_INDENT",
    "FONT_WEIGHT"
  ]);
  function hasScope(scopes, scope) {
    return scopes.includes(scope);
  }
  function onlyScopes(scopes, allowed) {
    if (scopes.length === 0 || scopes.includes("ALL_SCOPES")) return false;
    return scopes.every((scope) => allowed.includes(scope));
  }
  function inferVariableKind(resolvedType, name, scopes) {
    if (resolvedType === "COLOR") return "color";
    if (resolvedType === "BOOLEAN") return "boolean";
    if (resolvedType === "STRING") return "string";
    if (resolvedType === "EASING" || resolvedType === "TIMING") return "text";
    if (resolvedType !== "FLOAT") return "text";
    if (hasScope(scopes, "CORNER_RADIUS") || RADIUS_NAME.test(name)) return "radius";
    if (hasScope(scopes, "FONT_SIZE") || FONT_SIZE_NAME.test(name)) return "font-size";
    if (hasScope(scopes, "GAP") || hasScope(scopes, "WIDTH_HEIGHT") || SPACING_NAME.test(name)) {
      return "spacing";
    }
    if (hasScope(scopes, "OPACITY") || hasScope(scopes, "COLOR_OPACITY") || OPACITY_NAME.test(name)) {
      return "opacity";
    }
    if (scopes.some((scope) => TYPOGRAPHY_SCOPES.has(scope))) return "typography-number";
    if (onlyScopes(scopes, ["STROKE_FLOAT", "EFFECT_FLOAT"])) return "number";
    if (scopes.includes("ALL_SCOPES") || scopes.length === 0) return "ambiguous";
    return "ambiguous";
  }
  function defaultVisualization(kind) {
    if (kind === "ambiguous") return "number";
    return kind;
  }

  // src/data/format.ts
  function clamp01(value) {
    return Math.min(1, Math.max(0, value));
  }
  function toRgb255(value) {
    return Math.round(clamp01(value) * 255);
  }
  function toHexChannel(value) {
    return toRgb255(value).toString(16).padStart(2, "0").toUpperCase();
  }
  function formatHex(color) {
    const hex = `#${toHexChannel(color.r)}${toHexChannel(color.g)}${toHexChannel(color.b)}`;
    if (color.a < 1) {
      return `${hex}${toHexChannel(color.a)}`;
    }
    return hex;
  }
  function formatAlias(name) {
    return `{${name.replace(/\//g, ".")}}`;
  }
  function formatPx(value) {
    return `${formatNumber(value)}px`;
  }
  function formatRem(value) {
    return `${formatNumber(value / 16)}rem`;
  }
  function isShadeLabel(name) {
    return /^\d+$/.test(name) || /^(xs|sm|md|lg|xl|2xl|3xl)$/i.test(name);
  }
  function formatRgb(color) {
    const rgb = `${toRgb255(color.r)}, ${toRgb255(color.g)}, ${toRgb255(color.b)}`;
    if (color.a < 1) {
      return `rgba(${rgb}, ${formatOpacity(color.a)})`;
    }
    return `rgb(${rgb})`;
  }
  function formatOpacity(alpha) {
    const percent = Math.round(clamp01(alpha) * 1e3) / 10;
    return `${percent}%`;
  }
  function formatNumber(value) {
    if (Number.isInteger(value)) return String(value);
    const rounded = Math.round(value * 1e4) / 1e4;
    return String(rounded);
  }
  function formatLineHeight(lineHeight) {
    if (lineHeight.unit === "AUTO") return "Auto";
    if (lineHeight.unit === "PERCENT") return `${formatNumber(lineHeight.value)}%`;
    return `${formatNumber(lineHeight.value)}px`;
  }
  function formatLetterSpacing(letterSpacing) {
    if (letterSpacing.unit === "PERCENT") return `${formatNumber(letterSpacing.value)}%`;
    return `${formatNumber(letterSpacing.value)}px`;
  }
  function formatTextCase(textCase) {
    switch (textCase) {
      case "UPPER":
        return "Uppercase";
      case "LOWER":
        return "Lowercase";
      case "TITLE":
        return "Title case";
      case "SMALL_CAPS":
        return "Small caps";
      case "SMALL_CAPS_FORCED":
        return "Small caps forced";
      default:
        return null;
    }
  }
  function formatTextDecoration(decoration) {
    switch (decoration) {
      case "UNDERLINE":
        return "Underline";
      case "STRIKETHROUGH":
        return "Strikethrough";
      default:
        return null;
    }
  }
  function linearize(channel) {
    const value = clamp01(channel);
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }
  function relativeLuminance(color) {
    const alpha = clamp01(color.a);
    const r = color.r * alpha + (1 - alpha);
    const g = color.g * alpha + (1 - alpha);
    const b = color.b * alpha + (1 - alpha);
    return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
  }
  function contrastingInk(color) {
    return relativeLuminance(color) > 0.45 ? { r: 0.09, g: 0.09, b: 0.09, a: 1 } : { r: 1, g: 1, b: 1, a: 1 };
  }

  // src/data/resolve.ts
  function isAlias(value) {
    return typeof value === "object" && value !== null && "type" in value && value.type === "VARIABLE_ALIAS";
  }
  function isComposedColor(value) {
    return typeof value === "object" && value !== null && "color" in value && "opacity" in value;
  }
  function isRgb(value) {
    return typeof value === "object" && value !== null && "r" in value && "g" in value && "b" in value;
  }
  function toColorValue(value) {
    return {
      r: value.r,
      g: value.g,
      b: value.b,
      a: "a" in value && typeof value.a === "number" ? value.a : 1
    };
  }
  function matchingModeId(collection, preferredName) {
    if (preferredName) {
      const match = collection.modes.find((mode) => mode.name === preferredName);
      if (match) return match.modeId;
    }
    return collection.defaultModeId;
  }
  async function valuesForCollection(variable, collection) {
    if (collection.isExtension) {
      return variable.valuesByModeForCollectionAsync(collection);
    }
    return variable.valuesByMode;
  }
  async function resolveVariableValue(variable, collection, modeId, visited = /* @__PURE__ */ new Set()) {
    const visitKey = `${variable.id}:${collection.id}:${modeId}`;
    if (visited.has(visitKey)) {
      return { value: null };
    }
    visited.add(visitKey);
    const values = await valuesForCollection(variable, collection);
    const raw = values[modeId] ?? values[collection.defaultModeId];
    if (raw === void 0) return { value: null };
    if (isAlias(raw)) {
      const aliased = await figma.variables.getVariableByIdAsync(raw.id);
      if (!aliased) {
        return { value: null, aliasId: raw.id, aliasName: "Missing alias" };
      }
      const aliasedCollection = await figma.variables.getVariableCollectionByIdAsync(
        aliased.variableCollectionId
      );
      if (!aliasedCollection) {
        return { value: null, aliasId: aliased.id, aliasName: aliased.name };
      }
      const modeName = collection.modes.find((mode) => mode.modeId === modeId)?.name;
      const nextModeId = matchingModeId(aliasedCollection, modeName);
      const resolved = await resolveVariableValue(aliased, aliasedCollection, nextModeId, visited);
      return {
        value: resolved.value,
        aliasId: aliased.id,
        aliasName: aliased.name
      };
    }
    if (isComposedColor(raw)) {
      let color = null;
      let aliasId;
      let aliasName;
      if (isAlias(raw.color)) {
        const aliased = await figma.variables.getVariableByIdAsync(raw.color.id);
        if (aliased) {
          aliasId = aliased.id;
          aliasName = aliased.name;
          const aliasedCollection = await figma.variables.getVariableCollectionByIdAsync(
            aliased.variableCollectionId
          );
          if (aliasedCollection) {
            const modeName = collection.modes.find((mode) => mode.modeId === modeId)?.name;
            const nextModeId = matchingModeId(aliasedCollection, modeName);
            const resolved = await resolveVariableValue(
              aliased,
              aliasedCollection,
              nextModeId,
              visited
            );
            if (resolved.value && isRgb(resolved.value)) {
              color = toColorValue(resolved.value);
            }
          }
        }
      } else if (isRgb(raw.color)) {
        color = toColorValue(raw.color);
      }
      let opacity = 1;
      if (typeof raw.opacity === "number") {
        opacity = raw.opacity > 1 ? raw.opacity / 100 : raw.opacity;
      } else if (isAlias(raw.opacity)) {
        const aliased = await figma.variables.getVariableByIdAsync(raw.opacity.id);
        if (aliased) {
          const aliasedCollection = await figma.variables.getVariableCollectionByIdAsync(
            aliased.variableCollectionId
          );
          if (aliasedCollection) {
            const modeName = collection.modes.find((mode) => mode.modeId === modeId)?.name;
            const nextModeId = matchingModeId(aliasedCollection, modeName);
            const resolved = await resolveVariableValue(
              aliased,
              aliasedCollection,
              nextModeId,
              visited
            );
            if (typeof resolved.value === "number") {
              opacity = resolved.value > 1 ? resolved.value / 100 : resolved.value;
            }
          }
        }
      }
      if (!color) return { value: null, aliasId, aliasName };
      return {
        value: { ...color, a: color.a * opacity },
        aliasId,
        aliasName
      };
    }
    return { value: raw };
  }
  function describeResolvedValue(resolvedType, value) {
    if (value === null) {
      return { display: "Unresolved" };
    }
    if (resolvedType === "COLOR" && isRgb(value)) {
      const color = toColorValue(value);
      return {
        display: `${formatHex(color)} \xB7 ${formatRgb(color)} \xB7 ${formatOpacity(color.a)}`,
        color
      };
    }
    if (typeof value === "number") {
      return { display: formatNumber(value), number: value };
    }
    if (typeof value === "string") {
      return { display: value.length > 0 ? value : "Empty string", string: value };
    }
    if (typeof value === "boolean") {
      return { display: value ? "True" : "False", boolean: value };
    }
    if (typeof value === "object" && value !== null && "type" in value) {
      return { display: String(value.type) };
    }
    return { display: "Unsupported value" };
  }

  // src/data/collect.ts
  function isLocalCollection(collection) {
    return collection.remote === false;
  }
  async function collectVariable(variable, collection) {
    const valuesByMode = {};
    for (const mode of collection.modes) {
      const resolved = await resolveVariableValue(variable, collection, mode.modeId);
      const described = describeResolvedValue(variable.resolvedType, resolved.value);
      valuesByMode[mode.modeId] = {
        modeId: mode.modeId,
        modeName: mode.name,
        aliasId: resolved.aliasId,
        aliasName: resolved.aliasName,
        ...described
      };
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
      valuesByMode
    };
  }
  function collectTextStyle(style) {
    const extras = [
      formatTextCase(style.textCase),
      formatTextDecoration(style.textDecoration)
    ].filter((value) => Boolean(value));
    return {
      id: style.id,
      name: style.name,
      description: style.description,
      fontFamily: style.fontName.family,
      fontStyle: style.fontName.style,
      fontSize: style.fontSize,
      lineHeight: formatLineHeight(style.lineHeight),
      letterSpacing: formatLetterSpacing(style.letterSpacing),
      textCase: extras.find((value) => value.toLowerCase().includes("case") || value.includes("caps")) ?? "Original",
      textDecoration: formatTextDecoration(style.textDecoration) ?? "None"
    };
  }
  async function collectCatalog() {
    const collections = (await figma.variables.getLocalVariableCollectionsAsync()).filter(
      isLocalCollection
    );
    const variables = await figma.variables.getLocalVariablesAsync();
    const styles = await figma.getLocalTextStylesAsync();
    const collectionInfos = collections.map((collection) => ({
      id: collection.id,
      name: collection.name,
      modes: collection.modes.map((mode) => ({ id: mode.modeId, name: mode.name })),
      defaultModeId: collection.defaultModeId,
      hiddenFromPublishing: collection.hiddenFromPublishing,
      isExtension: collection.isExtension
    }));
    const collectionById = new Map(collections.map((collection) => [collection.id, collection]));
    const variableInfos = [];
    for (const collection of collections) {
      for (const variableId of collection.variableIds) {
        const variable = variables.find((entry) => entry.id === variableId);
        if (!variable || variable.remote) continue;
        const owner = collectionById.get(variable.variableCollectionId);
        if (!owner) continue;
        if (collection.isExtension && owner.id !== collection.id) {
          variableInfos.push(await collectVariable(variable, collection));
          continue;
        }
        if (!collection.isExtension) {
          variableInfos.push(await collectVariable(variable, collection));
        }
      }
    }
    return {
      fileName: figma.root.name,
      collections: collectionInfos,
      variables: variableInfos,
      textStyles: styles.map(collectTextStyle)
    };
  }

  // src/data/hierarchy.ts
  function splitName(name) {
    const separator = name.includes("/") ? "/" : ".";
    return name.split(separator).map((part) => part.trim()).filter((part) => part.length > 0);
  }
  function leafName(name) {
    const parts = splitName(name);
    return parts[parts.length - 1] ?? name;
  }
  function compareTokenValues(left, right, modeId) {
    const leftValue = left.valuesByMode[modeId]?.number;
    const rightValue = right.valuesByMode[modeId]?.number;
    if (leftValue === void 0 && rightValue === void 0) return compareLabels(left.name, right.name);
    if (leftValue === void 0) return 1;
    if (rightValue === void 0) return -1;
    if (leftValue !== rightValue) return leftValue - rightValue;
    return compareLabels(left.name, right.name);
  }
  function compareLabels(left, right) {
    const leftParts = left.match(/\d+|\D+/g) ?? [left];
    const rightParts = right.match(/\d+|\D+/g) ?? [right];
    const length = Math.max(leftParts.length, rightParts.length);
    for (let index = 0; index < length; index += 1) {
      const leftPart = leftParts[index];
      const rightPart = rightParts[index];
      if (leftPart === void 0) return -1;
      if (rightPart === void 0) return 1;
      const leftNumber = Number(leftPart);
      const rightNumber = Number(rightPart);
      const leftIsNumber = leftPart.trim() !== "" && !Number.isNaN(leftNumber);
      const rightIsNumber = rightPart.trim() !== "" && !Number.isNaN(rightNumber);
      if (leftIsNumber && rightIsNumber) {
        if (leftNumber !== rightNumber) return leftNumber - rightNumber;
        continue;
      }
      const compared = leftPart.localeCompare(rightPart);
      if (compared !== 0) return compared;
    }
    return 0;
  }
  function buildTree(items) {
    const root = { name: "", path: "", children: [], items: [] };
    for (const item of items) {
      const parts = splitName(item.name);
      if (parts.length === 0) {
        root.items.push(item);
        continue;
      }
      let node = root;
      for (let index = 0; index < parts.length - 1; index += 1) {
        const part = parts[index];
        const path = parts.slice(0, index + 1).join("/");
        let child = node.children.find((entry) => entry.name === part);
        if (!child) {
          child = { name: part, path, children: [], items: [] };
          node.children.push(child);
        }
        node = child;
      }
      node.items.push(item);
    }
    return root;
  }
  function collectTreeItems(node) {
    const items = [...node.items];
    for (const child of node.children) {
      items.push(...collectTreeItems(child));
    }
    return items;
  }

  // src/data/components.ts
  var TYPE_LABELS = {
    BOOLEAN: "Boolean",
    TEXT: "Text",
    INSTANCE_SWAP: "Instance swap",
    VARIANT: "Variant",
    SLOT: "Slot"
  };
  function displayName(raw) {
    const hash = raw.indexOf("#");
    return hash === -1 ? raw : raw.slice(0, hash);
  }
  function formatDefault(value) {
    if (typeof value === "boolean") return value ? "True" : "False";
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : "\u2014";
  }
  function joinTypes(values) {
    const unique = [];
    for (const value of values) {
      const trimmed = value.trim();
      if (trimmed.length === 0 || unique.includes(trimmed)) continue;
      unique.push(trimmed);
    }
    return unique.length > 0 ? unique.join(" | ") : "\u2014";
  }
  async function resolveInstanceName(key, preferredType) {
    if (!key) return "\u2014";
    const tryComponent = preferredType !== "COMPONENT_SET";
    const trySet = preferredType !== "COMPONENT";
    if (tryComponent) {
      try {
        const component = await figma.importComponentByKeyAsync(key);
        return component.name;
      } catch {
      }
    }
    if (trySet) {
      try {
        const set = await figma.importComponentSetByKeyAsync(key);
        return set.name;
      } catch {
      }
    }
    return key;
  }
  async function resolvePreferredNames(values) {
    if (!values || values.length === 0) return [];
    const names = [];
    for (const value of values) {
      names.push(await resolveInstanceName(value.key, value.type));
    }
    return names;
  }
  async function typeLabel(definition, defaultValue) {
    if (definition.type === "VARIANT") {
      const options = definition.variantOptions ?? [];
      return joinTypes(options.length > 0 ? options : [defaultValue]);
    }
    if (definition.type === "BOOLEAN") return "True | False";
    if (definition.type === "INSTANCE_SWAP" || definition.type === "SLOT") {
      const names = await resolvePreferredNames(definition.preferredValues);
      if (defaultValue !== "\u2014" && !names.includes(defaultValue)) names.unshift(defaultValue);
      if (names.length > 0) return joinTypes(names);
    }
    return TYPE_LABELS[definition.type];
  }
  async function readProps(node) {
    const definitions = node.componentPropertyDefinitions;
    const props = [];
    for (const [rawName, definition] of Object.entries(definitions)) {
      let defaultValue = formatDefault(definition.defaultValue);
      if (definition.type === "INSTANCE_SWAP" && typeof definition.defaultValue === "string") {
        defaultValue = await resolveInstanceName(definition.defaultValue);
      }
      props.push({
        name: displayName(rawName),
        kind: TYPE_LABELS[definition.type],
        type: await typeLabel(definition, defaultValue),
        defaultValue
      });
    }
    return props.sort((left, right) => {
      if (left.kind === "Variant" && right.kind !== "Variant") return -1;
      if (right.kind === "Variant" && left.kind !== "Variant") return 1;
      return compareLabels(left.name, right.name);
    });
  }
  async function componentFromNode(node) {
    let current = node;
    while (current && current.type !== "PAGE" && current.type !== "DOCUMENT") {
      if (current.type === "COMPONENT_SET") return current;
      if (current.type === "COMPONENT") {
        return current.parent?.type === "COMPONENT_SET" ? current.parent : current;
      }
      if (current.type === "INSTANCE") {
        const main = await current.getMainComponentAsync();
        if (!main) return null;
        return main.parent?.type === "COMPONENT_SET" ? main.parent : main;
      }
      current = current.parent;
    }
    return null;
  }
  async function collectSelectedComponents() {
    const seen = /* @__PURE__ */ new Set();
    const components = [];
    for (const node of figma.currentPage.selection) {
      const component = await componentFromNode(node);
      if (!component || seen.has(component.id)) continue;
      seen.add(component.id);
      components.push({
        id: component.id,
        name: component.name,
        props: await readProps(component)
      });
    }
    return components;
  }

  // src/generate/constants.ts
  var PLUGIN_DATA_KEY = "ds-docs";
  var ROOT_MARKER = "root";
  var CONTENT_WIDTH = 1200;
  var PAGE_PADDING = 56;
  var INNER_WIDTH = CONTENT_WIDTH - PAGE_PADDING * 2;
  var SECTION_GAP = 48;
  var GROUP_GAP = 24;
  var ITEM_GAP = 12;
  var CARD_GAP = 16;
  var COLORS = {
    canvas: { r: 0.973, g: 0.976, b: 0.976, a: 1 },
    surface: { r: 1, g: 1, b: 1, a: 1 },
    row: { r: 0.965, g: 0.969, b: 0.969, a: 1 },
    ink: { r: 0.11, g: 0.125, b: 0.129, a: 1 },
    muted: { r: 0.42, g: 0.455, b: 0.463, a: 1 },
    faint: { r: 0.58, g: 0.608, b: 0.612, a: 1 },
    line: { r: 0.886, g: 0.898, b: 0.898, a: 1 },
    track: { r: 0.925, g: 0.933, b: 0.933, a: 1 },
    accent: { r: 0.184, g: 0.435, b: 0.451, a: 1 },
    checker: { r: 0.91, g: 0.918, b: 0.918, a: 1 },
    space: { r: 0.925, g: 0.176, b: 0.659, a: 1 },
    radius: { r: 0.976, g: 0.62, b: 0.216, a: 1 },
    grid: { r: 0.965, g: 0.91, b: 0.925, a: 1 }
  };
  var FONTS = {
    regular: { family: "Inter", style: "Regular" },
    medium: { family: "Inter", style: "Medium" },
    semibold: { family: "Inter", style: "Semi Bold" },
    bold: { family: "Inter", style: "Bold" }
  };

  // src/generate/bind.ts
  function solidPaint(color) {
    return {
      type: "SOLID",
      color: { r: color.r, g: color.g, b: color.b },
      opacity: color.a ?? 1
    };
  }
  function bindFill(node, variable, fallback) {
    const paint = figma.variables.setBoundVariableForPaint(solidPaint(fallback), "color", variable);
    node.fills = [paint];
  }
  function bindStroke(node, variable, fallback) {
    const paint = figma.variables.setBoundVariableForPaint(solidPaint(fallback), "color", variable);
    node.strokes = [paint];
  }
  function setFill(node, color) {
    node.fills = [solidPaint(color)];
  }
  function tryBind(node, field, variable) {
    if (!("setBoundVariable" in node) || typeof node.setBoundVariable !== "function") {
      return false;
    }
    try {
      node.setBoundVariable(field, variable);
      return true;
    } catch {
      return false;
    }
  }

  // src/generate/fonts.ts
  var loaded = /* @__PURE__ */ new Set();
  function fontKey(font) {
    return `${font.family}::${font.style}`;
  }
  async function loadFont(font) {
    const key = fontKey(font);
    if (loaded.has(key)) return font;
    try {
      await figma.loadFontAsync(font);
      loaded.add(key);
      return font;
    } catch {
      if (font.family !== FONTS.regular.family || font.style !== FONTS.regular.style) {
        return loadFont(FONTS.regular);
      }
      throw new Error(`Unable to load font ${font.family} ${font.style}`);
    }
  }
  async function loadChromeFonts() {
    await Promise.all([
      loadFont(FONTS.regular),
      loadFont(FONTS.medium),
      loadFont(FONTS.semibold),
      loadFont(FONTS.bold)
    ]);
  }

  // src/generate/primitives.ts
  function createAutoFrame(name, direction) {
    const frame = figma.createFrame();
    frame.name = name;
    frame.layoutMode = direction;
    frame.primaryAxisSizingMode = "AUTO";
    frame.counterAxisSizingMode = "AUTO";
    frame.fills = [];
    frame.clipsContent = false;
    return frame;
  }
  function lockWidthHugHeight(frame, width) {
    frame.resize(width, Math.max(frame.height, 1));
    if (frame.layoutMode === "VERTICAL") {
      frame.counterAxisSizingMode = "FIXED";
      frame.primaryAxisSizingMode = "AUTO";
      return;
    }
    frame.primaryAxisSizingMode = "FIXED";
    frame.counterAxisSizingMode = "AUTO";
  }
  function stretch(node) {
    if ("layoutAlign" in node) {
      node.layoutAlign = "STRETCH";
    }
  }
  function grow(node) {
    if ("layoutGrow" in node) {
      node.layoutGrow = 1;
    }
  }
  async function createText(options) {
    const text = figma.createText();
    const font = await loadFont(options.font ?? FONTS.regular);
    text.fontName = font;
    text.fontSize = options.size ?? 12;
    text.characters = options.characters;
    text.fills = [solidPaint(options.color ?? COLORS.ink)];
    if (options.lineHeight) {
      text.lineHeight = { unit: "PIXELS", value: options.lineHeight };
    }
    if (options.width) {
      text.textAutoResize = "HEIGHT";
      text.resize(options.width, text.height);
    } else {
      text.textAutoResize = "WIDTH_AND_HEIGHT";
    }
    text.name = options.name ?? "Text";
    text.autoRename = false;
    return text;
  }
  function createRect(name, width, height, color) {
    const rect = figma.createRectangle();
    rect.name = name;
    rect.resize(width, height);
    setFill(rect, color);
    return rect;
  }
  function applyMode(node, collection, modeId) {
    node.setExplicitVariableModeForCollection(collection, modeId);
  }

  // src/generate/layout.ts
  function wrapItem(node) {
    const item = createAutoFrame("Item", "VERTICAL");
    item.appendChild(node);
    return item;
  }
  var SectionLayout = class {
    constructor(section, pad, contentWidth) {
      this.section = section;
      this.pad = pad;
      this.contentWidth = contentWidth;
      this.x = pad;
      this.y = pad;
      this.maxX = pad;
      this.maxY = pad;
    }
    place(node, wrap = true) {
      const placed = wrap ? wrapItem(node) : node;
      this.section.appendChild(placed);
      placed.x = this.x;
      placed.y = this.y;
      this.maxX = Math.max(this.maxX, placed.x + placed.width);
      this.maxY = Math.max(this.maxY, placed.y + placed.height);
      return placed;
    }
    placeAt(node, x, y, wrap = true) {
      const placed = wrap ? wrapItem(node) : node;
      this.section.appendChild(placed);
      placed.x = x;
      placed.y = y;
      this.maxX = Math.max(this.maxX, placed.x + placed.width);
      this.maxY = Math.max(this.maxY, placed.y + placed.height);
      return placed;
    }
    nextRow(gap) {
      this.y = this.maxY + gap;
      this.x = this.pad;
    }
    placeStack(nodes, gap) {
      for (const node of nodes) {
        this.place(node);
        this.nextRow(gap);
      }
    }
    placeWrap(nodes, gapX, gapY) {
      if (nodes.length === 0) return;
      let rowHeight = 0;
      const right = this.pad + this.contentWidth;
      for (const node of nodes) {
        const placed = wrapItem(node);
        if (this.x > this.pad && this.x + placed.width > right) {
          this.y += rowHeight + gapY;
          this.x = this.pad;
          rowHeight = 0;
        }
        this.section.appendChild(placed);
        placed.x = this.x;
        placed.y = this.y;
        this.x += placed.width + gapX;
        rowHeight = Math.max(rowHeight, placed.height);
        this.maxX = Math.max(this.maxX, placed.x + placed.width);
        this.maxY = Math.max(this.maxY, placed.y + placed.height);
      }
      this.nextRow(gapY);
    }
    finish() {
      this.section.resize(Math.max(this.maxX + this.pad, this.pad * 2 + 1), Math.max(this.maxY + this.pad, this.pad * 2 + 1));
    }
  };
  function takeChildren(frame) {
    return [...frame.children];
  }

  // src/generate/context.ts
  function visualizationFor(context, variableId, inferredKind) {
    return context.request.visualizations[variableId] ?? defaultVisualization(inferredKind);
  }
  function selectedModes(context, collection) {
    const selected = context.request.modeIdsByCollection[collection.id];
    if (selected && selected.length > 0) {
      return collection.modes.filter((mode) => selected.includes(mode.id));
    }
    const fallback = collection.modes.find((mode) => mode.id === collection.defaultModeId);
    return fallback ? [fallback] : collection.modes.slice(0, 1);
  }

  // src/generate/presets.ts
  var TEXT_NAME = /(^|[/.])(text|fg|foreground|icon)([/.]|$)|(^|[-_/])(text|fg|foreground)([-_/]|$)/i;
  var BACKGROUND_NAME = /(^|[/.])(bg|background|surface|fill)([/.]|$)|(^|[-_/])(bg|background|surface)([-_/]|$)/i;
  var BORDER_NAME = /(^|[/.])(border|stroke|outline|divider)([/.]|$)|(^|[-_/])(border|stroke|outline|divider)([-_/]|$)/i;
  var STATE_LEAF = /^(.*?)[-_/](hover|press|pressed|active|focus|selected|disabled|secondary|tertiary)$/i;
  var STATE_PATH = /^(hover|press|pressed|active|focus|selected|disabled|secondary|tertiary)$/i;
  var STATE_ORDER = ["hover", "press", "pressed", "active", "focus", "selected", "disabled", "secondary", "tertiary"];
  function hasScope2(scopes, scope) {
    return scopes.includes(scope);
  }
  function scopedOnly(scopes, allowed) {
    if (scopes.length === 0 || scopes.includes("ALL_SCOPES")) return false;
    return scopes.every((scope) => allowed.includes(scope));
  }
  function classifyColorPreset(variable) {
    if (variable.resolvedType !== "COLOR") return null;
    const name = variable.name;
    const scopes = variable.scopes;
    if (BORDER_NAME.test(name) || scopedOnly(scopes, ["STROKE_COLOR"])) return "border";
    if (TEXT_NAME.test(name) || scopedOnly(scopes, ["TEXT_FILL"])) return "text";
    if (BACKGROUND_NAME.test(name) || scopedOnly(scopes, ["FRAME_FILL"]) || scopedOnly(scopes, ["SHAPE_FILL"]) || scopedOnly(scopes, ["FRAME_FILL", "SHAPE_FILL"])) {
      return "background";
    }
    if (hasScope2(scopes, "STROKE_COLOR") && !hasScope2(scopes, "TEXT_FILL") && !hasScope2(scopes, "FRAME_FILL")) {
      return "border";
    }
    if (hasScope2(scopes, "TEXT_FILL") && !hasScope2(scopes, "FRAME_FILL") && !hasScope2(scopes, "SHAPE_FILL")) {
      return "text";
    }
    if ((hasScope2(scopes, "FRAME_FILL") || hasScope2(scopes, "SHAPE_FILL")) && !hasScope2(scopes, "TEXT_FILL")) {
      return "background";
    }
    return null;
  }
  function pathPrefix(name) {
    const leaf = leafName(name);
    if (name.endsWith(leaf)) return name.slice(0, name.length - leaf.length);
    return "";
  }
  function parentPath(name) {
    return pathPrefix(name).replace(/[/.]$/, "");
  }
  function normalizeName(name) {
    return name.replace(/^[/.]+/, "");
  }
  function namesMatch(left, right) {
    return left === right || normalizeName(left) === normalizeName(right);
  }
  function backgroundStateOf(name) {
    const leaf = leafName(name);
    const parent = parentPath(name);
    if (parent && STATE_PATH.test(leaf)) {
      return {
        baseName: parent,
        label: `-${leaf.toLowerCase()}`
      };
    }
    const match = leaf.match(STATE_LEAF);
    if (!match?.[1] || !match[2]) return null;
    return {
      baseName: `${pathPrefix(name)}${match[1]}`,
      label: `-${match[2].toLowerCase()}`
    };
  }
  function defaultGroupOf(name) {
    const leaf = leafName(name);
    const parent = parentPath(name);
    if (parent && /^default$/i.test(leaf)) return parent;
    return null;
  }
  function findBase(variables, group) {
    return variables.find((variable) => namesMatch(variable.name, group)) ?? variables.find((variable) => defaultGroupOf(variable.name) !== null && namesMatch(defaultGroupOf(variable.name) ?? "", group));
  }
  function groupBackgroundPresets(variables) {
    const consumed = /* @__PURE__ */ new Set();
    const grouped = [];
    const sorted = [...variables].sort((left, right) => compareLabels(left.name, right.name));
    for (const variable of sorted) {
      if (consumed.has(variable.id)) continue;
      const state = backgroundStateOf(variable.name);
      if (state && findBase(sorted, state.baseName)) continue;
      const defaultGroup = defaultGroupOf(variable.name);
      const group = defaultGroup ?? variable.name;
      const base = defaultGroup ? variable : findBase(sorted, variable.name) ?? variable;
      if (consumed.has(base.id)) continue;
      const states = sorted.map((candidate) => {
        const info = backgroundStateOf(candidate.name);
        if (!info) return null;
        if (!namesMatch(info.baseName, group) && !namesMatch(info.baseName, base.name)) return null;
        return { label: info.label, variable: candidate };
      }).filter((entry) => entry !== null);
      for (const stateItem of states) consumed.add(stateItem.variable.id);
      consumed.add(base.id);
      if (defaultGroup) consumed.add(variable.id);
      grouped.push({
        base,
        states: states.sort((left, right) => stateRank(left.label) - stateRank(right.label))
      });
    }
    return grouped;
  }
  function stateRank(label) {
    const name = label.replace(/^-/, "").toLowerCase();
    const index = STATE_ORDER.indexOf(name);
    return index === -1 ? STATE_ORDER.length : index;
  }
  function interactiveGroupKey(name) {
    return parentPath(name) || name;
  }
  function interactiveBase(items) {
    const base = items.find((variable) => /^default$/i.test(leafName(variable.name))) ?? items[0];
    if (!base) throw new Error("Interactive group is empty");
    return base;
  }
  function groupInteractivePresets(variables) {
    const groups = /* @__PURE__ */ new Map();
    const colors = variables.filter((variable) => variable.resolvedType === "COLOR").sort((left, right) => compareLabels(left.name, right.name));
    for (const variable of colors) {
      const key = interactiveGroupKey(variable.name);
      const items = groups.get(key) ?? [];
      items.push(variable);
      groups.set(key, items);
    }
    return [...groups.entries()].sort((left, right) => compareLabels(left[0], right[0])).map(([name, items]) => {
      const sorted = [...items].sort((left, right) => compareLabels(leafName(left.name), leafName(right.name)));
      return {
        base: interactiveBase(sorted),
        name,
        states: sorted.map((variable) => ({
          label: leafName(variable.name),
          variable
        }))
      };
    });
  }
  function enabledPresets(presets) {
    return new Set(presets ?? []);
  }

  // src/generate/templates/color.ts
  var CHIP_SWATCH = 20;
  function colorOf(info, modeId) {
    return info.valuesByMode[modeId]?.color ?? { r: 0.85, g: 0.85, b: 0.85, a: 1 };
  }
  function createDroplet() {
    const icon = figma.createVector();
    icon.name = "Icon";
    icon.resize(12, 14);
    icon.vectorPaths = [
      {
        windingRule: "NONZERO",
        data: "M 6 0 C 6 0 0 7.1 0 9.3 C 0 12.5 2.7 14 6 14 C 9.3 14 12 12.5 12 9.3 C 12 7.1 6 0 6 0 Z"
      }
    ];
    icon.fills = [{ type: "SOLID", color: { r: 0.72, g: 0.72, b: 0.72 } }];
    icon.strokes = [];
    return icon;
  }
  async function createModeSwatch(context, info, collectionInfo, modeId) {
    const variable = context.variables.get(info.id);
    const collection = context.collections.get(info.collectionId);
    const color = colorOf(info, modeId);
    const swatch = figma.createFrame();
    swatch.name = "Swatch";
    swatch.resize(CHIP_SWATCH, CHIP_SWATCH);
    swatch.cornerRadius = 4;
    swatch.clipsContent = true;
    swatch.strokes = [{ type: "SOLID", color: { r: 0, g: 0, b: 0 }, opacity: 0.08 }];
    swatch.strokeWeight = 1;
    swatch.strokeAlign = "INSIDE";
    setFill(swatch, color);
    if (collection) applyMode(swatch, collection, modeId);
    if (variable) bindFill(swatch, variable, color);
    return swatch;
  }
  async function createColorChip(context, info, collectionInfo) {
    const modes = selectedModes(context, collectionInfo);
    const chip = createAutoFrame("Chip", "HORIZONTAL");
    chip.itemSpacing = 8;
    chip.counterAxisAlignItems = "CENTER";
    chip.paddingTop = 8;
    chip.paddingBottom = 8;
    chip.paddingLeft = 10;
    chip.paddingRight = 10;
    chip.cornerRadius = 8;
    chip.fills = [{ type: "SOLID", color: { r: COLORS.surface.r, g: COLORS.surface.g, b: COLORS.surface.b } }];
    chip.strokes = [{ type: "SOLID", color: { r: COLORS.line.r, g: COLORS.line.g, b: COLORS.line.b } }];
    chip.strokeWeight = 1;
    chip.strokeAlign = "INSIDE";
    chip.appendChild(createDroplet());
    chip.appendChild(
      await createText({
        name: "Name",
        characters: info.name,
        size: 12,
        color: COLORS.muted
      })
    );
    const swatches = createAutoFrame("Swatches", "HORIZONTAL");
    swatches.itemSpacing = 4;
    swatches.counterAxisAlignItems = "CENTER";
    for (const mode of modes) {
      swatches.appendChild(await createModeSwatch(context, info, collectionInfo, mode.id));
    }
    chip.appendChild(swatches);
    return chip;
  }
  async function createColorGroup(context, variables, collectionInfo) {
    const group = createAutoFrame("Colors", "HORIZONTAL");
    group.itemSpacing = 8;
    group.layoutWrap = "WRAP";
    group.counterAxisSpacing = 8;
    lockWidthHugHeight(group, INNER_WIDTH);
    const sorted = [...variables].sort((left, right) => compareLabels(left.name, right.name));
    for (const variable of sorted) {
      group.appendChild(await createColorChip(context, variable, collectionInfo));
    }
    return group;
  }

  // src/generate/templates/presets.ts
  var COLUMN_GAP = 16;
  var COLUMN_PAD = 24;
  var COLUMN_MIN = 280;
  var PREVIEW_MIN = 232;
  var CHIP_RADIUS = 12;
  var PREVIEW_RADIUS = 12;
  var SAMPLE_RADIUS = 8;
  var SWATCH_SIZE = 20;
  var TEXT_SPECIMEN = "The quick brown fox";
  var MODE_LIGHT = { r: 1, g: 1, b: 1, a: 1 };
  var MODE_DARK = { r: 0.173, g: 0.173, b: 0.173, a: 1 };
  var CHIP_LIGHT = { r: 1, g: 1, b: 1, a: 1 };
  var CHIP_DARK = { r: 0.22, g: 0.22, b: 0.22, a: 1 };
  var LINE_LIGHT = { r: 0.9, g: 0.9, b: 0.9, a: 1 };
  var LINE_DARK = { r: 0.32, g: 0.32, b: 0.32, a: 1 };
  var MUTED_LIGHT = { r: 0.55, g: 0.55, b: 0.55, a: 1 };
  var MUTED_DARK = { r: 0.62, g: 0.62, b: 0.62, a: 1 };
  function colorOf2(info, modeId) {
    return info.valuesByMode[modeId]?.color ?? { r: 0.85, g: 0.85, b: 0.85, a: 1 };
  }
  function fillParent(node) {
    node.layoutSizingHorizontal = "FILL";
    node.layoutSizingVertical = "FILL";
  }
  function isDarkMode(name, index, total) {
    if (/dark|night/i.test(name)) return true;
    if (/light|day/i.test(name)) return false;
    return total > 1 && index === total - 1;
  }
  function themeFor(name, index, total) {
    const dark = isDarkMode(name, index, total);
    return dark ? { dark, canvas: MODE_DARK, chip: CHIP_DARK, line: LINE_DARK, muted: MUTED_DARK, ink: { r: 1, g: 1, b: 1, a: 1 } } : { dark, canvas: MODE_LIGHT, chip: CHIP_LIGHT, line: LINE_LIGHT, muted: MUTED_LIGHT, ink: { r: 0.11, g: 0.11, b: 0.11, a: 1 } };
  }
  function borderBadgeLabel(name) {
    const leaf = leafName(name).replace(/^color[-_]?/i, "");
    if (!leaf || /^border$/i.test(leaf)) return "Default";
    return leaf.split(/[-_]+/).filter(Boolean).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
  }
  function splitDisplayName(name) {
    const trimmed = name.replace(/[/.]$/, "");
    const slash = trimmed.lastIndexOf("/");
    if (slash >= 0) return { prefix: trimmed.slice(0, slash + 1), accent: trimmed.slice(slash + 1) };
    const hyphen = trimmed.indexOf("-");
    if (hyphen > 0) return { prefix: trimmed.slice(0, hyphen + 1), accent: trimmed.slice(hyphen + 1) };
    return { prefix: "", accent: trimmed };
  }
  function displayName2(info, modeId, name = info.name) {
    if (name !== info.name) return name;
    return info.valuesByMode[modeId]?.aliasName ?? info.name;
  }
  function createDiamond() {
    const icon = figma.createVector();
    icon.name = "Alias";
    icon.resize(10, 10);
    icon.vectorPaths = [
      {
        windingRule: "NONZERO",
        data: "M 5 0 L 10 5 L 5 10 L 0 5 Z"
      }
    ];
    icon.fills = [{ type: "SOLID", color: { r: 0.72, g: 0.72, b: 0.72 } }];
    icon.strokes = [];
    return icon;
  }
  function applyBoundFill(context, node, info, modeId) {
    const color = colorOf2(info, modeId);
    const variable = context.variables.get(info.id);
    setFill(node, color);
    if (variable) bindFill(node, variable, color);
  }
  async function createName(info, modeId, theme, label) {
    const name = createAutoFrame("Name", "HORIZONTAL");
    name.itemSpacing = 0;
    name.counterAxisAlignItems = "CENTER";
    const parts = splitDisplayName(displayName2(info, modeId, label));
    if (parts.prefix) {
      name.appendChild(
        await createText({
          name: "Prefix",
          characters: parts.prefix,
          size: 12,
          color: theme.muted
        })
      );
    }
    if (parts.accent) {
      name.appendChild(
        await createText({
          name: "Leaf",
          characters: parts.accent,
          size: 12,
          color: COLORS.space
        })
      );
    }
    return name;
  }
  async function createChip(context, info, collectionInfo, modeId, theme, label) {
    const collection = context.collections.get(info.collectionId);
    const chip = createAutoFrame("Chip", "HORIZONTAL");
    chip.itemSpacing = 8;
    chip.counterAxisAlignItems = "CENTER";
    chip.paddingTop = 10;
    chip.paddingBottom = 10;
    chip.paddingLeft = 12;
    chip.paddingRight = 10;
    chip.cornerRadius = CHIP_RADIUS;
    setFill(chip, theme.chip);
    chip.strokes = [{ type: "SOLID", color: { r: theme.line.r, g: theme.line.g, b: theme.line.b } }];
    chip.strokeWeight = 1;
    chip.strokeAlign = "INSIDE";
    stretch(chip);
    chip.appendChild(createDroplet());
    if (!label && info.valuesByMode[modeId]?.aliasName) chip.appendChild(createDiamond());
    chip.appendChild(await createName(info, modeId, theme, label));
    const swatch = figma.createFrame();
    swatch.name = "Swatch";
    swatch.resize(SWATCH_SIZE, SWATCH_SIZE);
    swatch.cornerRadius = 6;
    swatch.clipsContent = true;
    swatch.strokes = [{ type: "SOLID", color: { r: 0, g: 0, b: 0 }, opacity: theme.dark ? 0.2 : 0.08 }];
    swatch.strokeWeight = 1;
    swatch.strokeAlign = "INSIDE";
    if (collection) applyMode(swatch, collection, modeId);
    applyBoundFill(context, swatch, info, modeId);
    chip.appendChild(swatch);
    return chip;
  }
  async function createTextPreview(context, info, collectionInfo, modeId) {
    const collection = context.collections.get(collectionInfo.id);
    const specimen = await createText({
      name: "Specimen",
      characters: TEXT_SPECIMEN,
      font: FONTS.medium,
      size: 28,
      color: colorOf2(info, modeId)
    });
    if (collection) applyMode(specimen, collection, modeId);
    applyBoundFill(context, specimen, info, modeId);
    return specimen;
  }
  async function createSampleBox(context, info, collection, modeId, fill) {
    const color = colorOf2(info, modeId);
    const sample = createAutoFrame("Sample", "HORIZONTAL");
    sample.primaryAxisAlignItems = "CENTER";
    sample.counterAxisAlignItems = "CENTER";
    sample.paddingTop = 20;
    sample.paddingBottom = 20;
    sample.paddingLeft = 20;
    sample.paddingRight = 20;
    sample.cornerRadius = SAMPLE_RADIUS;
    sample.resize(72, 72);
    sample.primaryAxisSizingMode = "FIXED";
    sample.counterAxisSizingMode = "FIXED";
    if (collection) applyMode(sample, collection, modeId);
    if (fill) applyBoundFill(context, sample, info, modeId);
    else sample.fills = [];
    const ink = contrastingInk(color);
    sample.strokes = [
      {
        type: "SOLID",
        color: { r: ink.r, g: ink.g, b: ink.b },
        opacity: 0.16
      }
    ];
    sample.strokeWeight = 1;
    sample.strokeAlign = "INSIDE";
    sample.appendChild(
      await createText({
        name: "Label",
        characters: "Aa",
        font: FONTS.medium,
        size: 22,
        color: contrastingInk(color)
      })
    );
    return sample;
  }
  async function createBackgroundPreview(context, item, collectionInfo, modeId) {
    const collection = context.collections.get(collectionInfo.id);
    const preview = createAutoFrame("Preview", item.states.length > 0 ? "HORIZONTAL" : "VERTICAL");
    preview.cornerRadius = PREVIEW_RADIUS;
    preview.clipsContent = true;
    preview.counterAxisAlignItems = item.states.length > 0 ? "CENTER" : "MIN";
    preview.minWidth = PREVIEW_MIN;
    stretch(preview);
    if (collection) applyMode(preview, collection, modeId);
    applyBoundFill(context, preview, item.base, modeId);
    if (item.states.length === 0) {
      preview.paddingTop = 24;
      preview.paddingBottom = 24;
      preview.paddingLeft = 24;
      preview.paddingRight = 24;
      preview.appendChild(await createSampleBox(context, item.base, collection, modeId, false));
      return preview;
    }
    const previewHeight = Math.max(120, item.states.length * 40);
    preview.itemSpacing = 0;
    preview.counterAxisAlignItems = "MIN";
    preview.resize(PREVIEW_MIN, previewHeight);
    preview.primaryAxisSizingMode = "FIXED";
    preview.counterAxisSizingMode = "FIXED";
    const sampleColor = colorOf2(item.base, modeId);
    const sample = createAutoFrame("Sample", "HORIZONTAL");
    sample.primaryAxisAlignItems = "CENTER";
    sample.counterAxisAlignItems = "CENTER";
    if (collection) applyMode(sample, collection, modeId);
    applyBoundFill(context, sample, item.base, modeId);
    sample.appendChild(
      await createText({
        name: "Label",
        characters: "Aa",
        font: FONTS.medium,
        size: 22,
        color: contrastingInk(sampleColor)
      })
    );
    preview.appendChild(sample);
    fillParent(sample);
    const states = createAutoFrame("States", "VERTICAL");
    states.itemSpacing = 0;
    preview.appendChild(states);
    fillParent(states);
    for (const state of item.states) {
      const row = createAutoFrame("State", "HORIZONTAL");
      row.primaryAxisAlignItems = "CENTER";
      row.counterAxisAlignItems = "CENTER";
      if (collection) applyMode(row, collection, modeId);
      applyBoundFill(context, row, state.variable, modeId);
      row.appendChild(
        await createText({
          name: "Label",
          characters: state.label,
          size: 12,
          color: contrastingInk(colorOf2(state.variable, modeId))
        })
      );
      states.appendChild(row);
      fillParent(row);
    }
    return preview;
  }
  async function createBorderPreview(context, info, collectionInfo, modeId, theme) {
    const collection = context.collections.get(collectionInfo.id);
    const preview = createAutoFrame("Preview", "VERTICAL");
    preview.primaryAxisAlignItems = "CENTER";
    preview.counterAxisAlignItems = "CENTER";
    preview.paddingTop = 28;
    preview.paddingBottom = 28;
    preview.paddingLeft = 24;
    preview.paddingRight = 24;
    preview.cornerRadius = PREVIEW_RADIUS;
    preview.minWidth = PREVIEW_MIN;
    preview.fills = [];
    preview.strokes = [{ type: "SOLID", color: { r: theme.line.r, g: theme.line.g, b: theme.line.b } }];
    preview.strokeWeight = 1;
    preview.strokeAlign = "INSIDE";
    preview.dashPattern = [6, 4];
    stretch(preview);
    const innerWidth = PREVIEW_MIN - 48;
    const stage = figma.createFrame();
    stage.name = "Stage";
    stage.layoutMode = "NONE";
    stage.fills = [];
    stage.clipsContent = false;
    stage.resize(innerWidth, 28);
    stretch(stage);
    const line = figma.createRectangle();
    line.name = "Line";
    line.resize(innerWidth, 1);
    line.x = 0;
    line.y = 14;
    line.fills = [];
    line.strokeWeight = 1;
    line.strokeAlign = "CENTER";
    if (collection) applyMode(line, collection, modeId);
    const borderColor = colorOf2(info, modeId);
    const borderVariable = context.variables.get(info.id);
    line.strokes = [{ type: "SOLID", color: { r: borderColor.r, g: borderColor.g, b: borderColor.b }, opacity: borderColor.a ?? 1 }];
    if (borderVariable) bindStroke(line, borderVariable, borderColor);
    stage.appendChild(line);
    const badge = createAutoFrame("Badge", "HORIZONTAL");
    badge.paddingTop = 4;
    badge.paddingBottom = 4;
    badge.paddingLeft = 10;
    badge.paddingRight = 10;
    badge.cornerRadius = 999;
    setFill(badge, COLORS.space);
    badge.appendChild(
      await createText({
        name: "Label",
        characters: borderBadgeLabel(info.name),
        font: FONTS.medium,
        size: 11,
        color: { r: 1, g: 1, b: 1, a: 1 }
      })
    );
    stage.appendChild(badge);
    badge.x = Math.max(0, (stage.width - badge.width) / 2);
    badge.y = Math.max(0, (stage.height - badge.height) / 2);
    preview.appendChild(stage);
    const lineWidth = Math.max(preview.width - preview.paddingLeft - preview.paddingRight, badge.width);
    stage.resize(lineWidth, 28);
    line.resize(lineWidth, 1);
    badge.x = Math.max(0, (lineWidth - badge.width) / 2);
    return preview;
  }
  async function createModeColumn(context, collectionInfo, mode, index, total, buildPreview, chipInfo, chipLabel) {
    const collection = context.collections.get(collectionInfo.id);
    const theme = themeFor(mode.name, index, total);
    const column = createAutoFrame("Mode", "VERTICAL");
    column.itemSpacing = 16;
    column.paddingTop = COLUMN_PAD;
    column.paddingBottom = COLUMN_PAD;
    column.paddingLeft = COLUMN_PAD;
    column.paddingRight = COLUMN_PAD;
    column.cornerRadius = 16;
    column.minWidth = COLUMN_MIN;
    setFill(column, theme.canvas);
    if (collection) applyMode(column, collection, mode.id);
    column.appendChild(
      await createText({
        name: "Label",
        characters: /mode$/i.test(mode.name) ? mode.name.toUpperCase() : `${mode.name} mode`.toUpperCase(),
        font: FONTS.medium,
        size: 11,
        color: theme.muted
      })
    );
    column.appendChild(await createChip(context, chipInfo, collectionInfo, mode.id, theme, chipLabel));
    const preview = await buildPreview(theme);
    column.appendChild(preview);
    if ("layoutSizingHorizontal" in preview) preview.layoutSizingHorizontal = "FILL";
    return column;
  }
  async function createPresetCard(context, collectionInfo, chipInfo, buildPreview, chipLabel) {
    const modes = selectedModes(context, collectionInfo);
    const card = createAutoFrame("Card", "HORIZONTAL");
    card.itemSpacing = COLUMN_GAP;
    card.counterAxisAlignItems = "MIN";
    for (const [index, mode] of modes.entries()) {
      card.appendChild(
        await createModeColumn(
          context,
          collectionInfo,
          mode,
          index,
          modes.length,
          (theme) => buildPreview(mode.id, theme),
          chipInfo,
          chipLabel
        )
      );
    }
    return card;
  }
  async function createTextPresetCard(context, info, collectionInfo) {
    return createPresetCard(
      context,
      collectionInfo,
      info,
      (modeId) => createTextPreview(context, info, collectionInfo, modeId)
    );
  }
  async function createBackgroundPresetCard(context, item, collectionInfo) {
    return createPresetCard(
      context,
      collectionInfo,
      item.base,
      (modeId) => createBackgroundPreview(context, item, collectionInfo, modeId),
      item.name
    );
  }
  async function createBorderPresetCard(context, info, collectionInfo) {
    return createPresetCard(
      context,
      collectionInfo,
      info,
      (modeId, theme) => createBorderPreview(context, info, collectionInfo, modeId, theme)
    );
  }

  // src/generate/templates/typography.ts
  var COPY_WIDTH = 280;
  var CARD_PADDING_X = 24;
  var CARD_PADDING_Y = 20;
  var GRID_STEP = 8;
  function lineHeightLabel(info) {
    const match = info.lineHeight.match(/[\d.]+/);
    return match ? match[0] : info.lineHeight;
  }
  function titleCase(value) {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
  function specimenTitle(name) {
    const parts = leafName(name).split(/[._-]+/).filter(Boolean);
    if (parts.length === 0) return name;
    if (parts[0].toLowerCase() === "heading" && parts.length > 1) {
      return `${parts.slice(1).map(titleCase).join(" ")} heading`;
    }
    return parts.map(titleCase).join(" ");
  }
  function specimenCopy(info) {
    return `${specimenTitle(info.name)} (${info.fontSize}/${lineHeightLabel(info)})`;
  }
  function snapToGrid(value) {
    return Math.ceil(value / GRID_STEP) * GRID_STEP;
  }
  function createGrid(width, height) {
    const grid = figma.createFrame();
    grid.name = "Grid";
    grid.resize(width, height);
    grid.fills = [];
    grid.clipsContent = false;
    grid.x = 0;
    grid.y = 0;
    const lineColor = { r: COLORS.grid.r, g: COLORS.grid.g, b: COLORS.grid.b };
    for (let x = 0; x < width; x += GRID_STEP) {
      const line = figma.createRectangle();
      line.name = "Grid line";
      line.resize(1, height);
      line.x = x;
      line.y = 0;
      line.strokes = [];
      line.fills = [{ type: "SOLID", color: lineColor }];
      grid.appendChild(line);
    }
    for (let y = 0; y < height; y += GRID_STEP) {
      const line = figma.createRectangle();
      line.name = "Grid line";
      line.resize(width, 1);
      line.x = 0;
      line.y = y;
      line.strokes = [];
      line.fills = [{ type: "SOLID", color: lineColor }];
      grid.appendChild(line);
    }
    return grid;
  }
  function placeGrid(card) {
    const width = snapToGrid(card.width);
    const height = snapToGrid(card.height);
    card.paddingRight += width - card.width;
    card.paddingBottom += height - card.height;
    const grid = createGrid(card.width, card.height);
    card.insertChild(0, grid);
    grid.layoutPositioning = "ABSOLUTE";
    grid.x = 0;
    grid.y = 0;
    grid.locked = true;
  }
  async function createSpecimenCard(context, info) {
    const style = context.styles.get(info.id);
    const card = createAutoFrame("Card", "VERTICAL");
    card.paddingTop = CARD_PADDING_Y;
    card.paddingBottom = CARD_PADDING_Y;
    card.paddingLeft = CARD_PADDING_X;
    card.paddingRight = CARD_PADDING_X;
    card.cornerRadius = 12;
    card.clipsContent = true;
    card.fills = [{ type: "SOLID", color: { r: COLORS.surface.r, g: COLORS.surface.g, b: COLORS.surface.b } }];
    card.strokes = [{ type: "SOLID", color: { r: COLORS.line.r, g: COLORS.line.g, b: COLORS.line.b } }];
    card.strokeWeight = 1;
    card.strokeAlign = "INSIDE";
    card.primaryAxisAlignItems = "CENTER";
    card.counterAxisAlignItems = "CENTER";
    const specimen = figma.createText();
    const font = await loadFont({ family: info.fontFamily, style: info.fontStyle });
    specimen.fontName = font;
    specimen.characters = specimenCopy(info);
    specimen.textAutoResize = "WIDTH_AND_HEIGHT";
    specimen.textAlignHorizontal = "CENTER";
    specimen.textAlignVertical = "CENTER";
    specimen.fills = [{ type: "SOLID", color: { r: COLORS.ink.r, g: COLORS.ink.g, b: COLORS.ink.b } }];
    if (style && font.family === info.fontFamily) {
      await specimen.setTextStyleIdAsync(style.id);
      specimen.characters = specimenCopy(info);
      specimen.textAutoResize = "WIDTH_AND_HEIGHT";
    }
    specimen.name = "Specimen";
    specimen.autoRename = false;
    card.appendChild(specimen);
    placeGrid(card);
    return card;
  }
  async function createTypographyRow(context, styles) {
    const primary = styles[0];
    const row = createAutoFrame("Row", "HORIZONTAL");
    row.itemSpacing = 40;
    row.counterAxisAlignItems = "CENTER";
    const copy = createAutoFrame("Copy", "VERTICAL");
    copy.itemSpacing = 6;
    lockWidthHugHeight(copy, COPY_WIDTH);
    copy.appendChild(
      await createText({
        name: "Name",
        characters: primary.name,
        font: FONTS.medium,
        size: 14,
        width: COPY_WIDTH
      })
    );
    if (primary.description.trim()) {
      copy.appendChild(
        await createText({
          name: "Description",
          characters: primary.description.trim(),
          size: 12,
          color: COLORS.muted,
          lineHeight: 18,
          width: COPY_WIDTH
        })
      );
    }
    row.appendChild(copy);
    const specimens = createAutoFrame("Specimens", "HORIZONTAL");
    specimens.itemSpacing = 16;
    specimens.counterAxisAlignItems = "CENTER";
    for (const style of styles) {
      specimens.appendChild(await createSpecimenCard(context, style));
    }
    row.appendChild(specimens);
    return row;
  }
  function styleVariantKey(name) {
    return name.replace(/[./_-]?(strong|bold|semibold)$/i, "");
  }
  function isStrongStyle(name) {
    return /(^|[./_-])(strong|bold|semibold)$/i.test(name);
  }

  // src/generate/templates/spacing.ts
  var TOKEN_WIDTH = 360;
  var VALUE_WIDTH = 80;
  var ROW_GAP = 8;
  async function createHeader() {
    const header = createAutoFrame("Header", "HORIZONTAL");
    header.itemSpacing = 16;
    header.paddingLeft = 16;
    header.paddingRight = 16;
    lockWidthHugHeight(header, INNER_WIDTH);
    header.appendChild(await createText({ name: "Label", characters: "Token", size: 12, color: COLORS.faint, width: TOKEN_WIDTH }));
    header.appendChild(await createText({ name: "Label", characters: "px", size: 12, color: COLORS.faint, width: VALUE_WIDTH }));
    header.appendChild(await createText({ name: "Label", characters: "Example", size: 12, color: COLORS.faint }));
    return header;
  }
  async function createSpacingRow(context, info, modeId, modeName, showMode) {
    const variable = context.variables.get(info.id);
    const collection = context.collections.get(info.collectionId);
    const value = info.valuesByMode[modeId]?.number;
    const row = createAutoFrame("Row", "HORIZONTAL");
    row.itemSpacing = 16;
    row.counterAxisAlignItems = "CENTER";
    row.paddingTop = 14;
    row.paddingBottom = 14;
    row.paddingLeft = 16;
    row.paddingRight = 16;
    row.cornerRadius = 8;
    row.fills = [{ type: "SOLID", color: { r: COLORS.row.r, g: COLORS.row.g, b: COLORS.row.b } }];
    lockWidthHugHeight(row, INNER_WIDTH);
    if (collection) applyMode(row, collection, modeId);
    row.appendChild(
      await createText({
        name: "Token",
        characters: showMode ? `${info.name}  \xB7  ${modeName}` : info.name,
        font: FONTS.medium,
        size: 13,
        width: TOKEN_WIDTH
      })
    );
    row.appendChild(
      await createText({
        name: "Value",
        characters: value === void 0 ? "\u2014" : formatNumber(value),
        size: 13,
        color: COLORS.muted,
        width: VALUE_WIDTH
      })
    );
    const example = createAutoFrame("Example", "HORIZONTAL");
    example.counterAxisAlignItems = "CENTER";
    example.primaryAxisAlignItems = "MIN";
    if (value !== void 0 && value > 0) {
      const size = Math.max(1, Math.round(value));
      const square = createRect("Shape", size, size, COLORS.space);
      if (variable) {
        tryBind(square, "width", variable);
        tryBind(square, "height", variable);
      }
      example.appendChild(square);
    }
    row.appendChild(example);
    return row;
  }
  async function createSpacingGroup(context, variables, collectionInfo) {
    const group = createAutoFrame("Spacing", "VERTICAL");
    group.itemSpacing = ROW_GAP;
    lockWidthHugHeight(group, INNER_WIDTH);
    group.appendChild(await createHeader());
    const modes = selectedModes(context, collectionInfo);
    const sortModeId = modes[0]?.id ?? collectionInfo.defaultModeId;
    const sorted = [...variables].sort((left, right) => compareTokenValues(left, right, sortModeId));
    for (const variable of sorted) {
      for (const mode of modes) {
        group.appendChild(await createSpacingRow(context, variable, mode.id, mode.name, modes.length > 1));
      }
    }
    return group;
  }

  // src/generate/templates/radius.ts
  var TOKEN_WIDTH2 = 360;
  var VALUE_WIDTH2 = 80;
  var PREVIEW = 32;
  var ROW_GAP2 = 8;
  async function createHeader2() {
    const header = createAutoFrame("Header", "HORIZONTAL");
    header.itemSpacing = 16;
    header.paddingLeft = 16;
    header.paddingRight = 16;
    lockWidthHugHeight(header, INNER_WIDTH);
    header.appendChild(await createText({ name: "Label", characters: "Token", size: 12, color: COLORS.faint, width: TOKEN_WIDTH2 }));
    header.appendChild(await createText({ name: "Label", characters: "px", size: 12, color: COLORS.faint, width: VALUE_WIDTH2 }));
    header.appendChild(await createText({ name: "Label", characters: "Example", size: 12, color: COLORS.faint }));
    return header;
  }
  function bindRadius(node, variable) {
    if (variable) tryBind(node, "cornerRadius", variable);
  }
  async function createRadiusExample(value, variable) {
    const example = createAutoFrame("Example", "HORIZONTAL");
    example.itemSpacing = 8;
    example.counterAxisAlignItems = "CENTER";
    const radius = Math.max(0, value ?? 0);
    const full = radius >= 999 || radius >= PREVIEW / 2;
    if (full) {
      const circle = createRect("Shape", PREVIEW, PREVIEW, COLORS.radius);
      circle.cornerRadius = PREVIEW / 2;
      bindRadius(circle, variable);
      example.appendChild(circle);
      const pill = createRect("Shape", 56, PREVIEW, COLORS.radius);
      pill.cornerRadius = PREVIEW / 2;
      bindRadius(pill, variable);
      example.appendChild(pill);
      return example;
    }
    const square = createRect("Shape", PREVIEW, PREVIEW, COLORS.radius);
    square.cornerRadius = radius;
    bindRadius(square, variable);
    example.appendChild(square);
    return example;
  }
  async function createRadiusRow(context, info, modeId, modeName, showMode) {
    const variable = context.variables.get(info.id);
    const collection = context.collections.get(info.collectionId);
    const value = info.valuesByMode[modeId]?.number;
    const row = createAutoFrame("Row", "HORIZONTAL");
    row.itemSpacing = 16;
    row.counterAxisAlignItems = "CENTER";
    row.paddingTop = 14;
    row.paddingBottom = 14;
    row.paddingLeft = 16;
    row.paddingRight = 16;
    row.cornerRadius = 8;
    row.fills = [{ type: "SOLID", color: { r: COLORS.row.r, g: COLORS.row.g, b: COLORS.row.b } }];
    lockWidthHugHeight(row, INNER_WIDTH);
    if (collection) applyMode(row, collection, modeId);
    row.appendChild(
      await createText({
        name: "Token",
        characters: showMode ? `${info.name}  \xB7  ${modeName}` : info.name,
        font: FONTS.medium,
        size: 13,
        width: TOKEN_WIDTH2
      })
    );
    row.appendChild(
      await createText({
        name: "Value",
        characters: value === void 0 ? "\u2014" : formatNumber(value),
        size: 13,
        color: COLORS.muted,
        width: VALUE_WIDTH2
      })
    );
    row.appendChild(await createRadiusExample(value, variable));
    return row;
  }
  async function createRadiusGroup(context, variables, collectionInfo) {
    const group = createAutoFrame("Radius", "VERTICAL");
    group.itemSpacing = ROW_GAP2;
    lockWidthHugHeight(group, INNER_WIDTH);
    group.appendChild(await createHeader2());
    const modes = selectedModes(context, collectionInfo);
    const sortModeId = modes[0]?.id ?? collectionInfo.defaultModeId;
    const sorted = [...variables].sort((left, right) => compareTokenValues(left, right, sortModeId));
    for (const variable of sorted) {
      for (const mode of modes) {
        group.appendChild(await createRadiusRow(context, variable, mode.id, mode.name, modes.length > 1));
      }
    }
    return group;
  }

  // src/generate/chrome.ts
  function applyCardChrome(frame, fill = COLORS.surface) {
    setFill(frame, fill);
    frame.strokes = [{ type: "SOLID", color: { r: COLORS.line.r, g: COLORS.line.g, b: COLORS.line.b } }];
    frame.strokeWeight = 1;
    frame.strokeAlign = "INSIDE";
    frame.cornerRadius = 8;
  }
  function createRow(name, width) {
    const row = createAutoFrame(name, "HORIZONTAL");
    row.itemSpacing = 16;
    row.counterAxisAlignItems = "CENTER";
    row.paddingTop = 12;
    row.paddingBottom = 12;
    row.paddingLeft = 12;
    row.paddingRight = 16;
    applyCardChrome(row, COLORS.row);
    lockWidthHugHeight(row, width);
    return row;
  }

  // src/generate/templates/fontsize.ts
  var REM_WIDTH = 64;
  var ALIAS_WIDTH = 132;
  var PX_WIDTH = 48;
  async function createFontSizeCard(context, info, collectionInfo, width) {
    const variable = context.variables.get(info.id);
    const collection = context.collections.get(info.collectionId);
    const modes = selectedModes(context, collectionInfo);
    const mode = modes[0];
    const value = mode ? info.valuesByMode[mode.id] : void 0;
    const size = Math.max(10, value?.number ?? 16);
    const card = createAutoFrame("Card", "VERTICAL");
    card.itemSpacing = 16;
    card.paddingTop = 20;
    card.paddingBottom = 16;
    card.paddingLeft = 20;
    card.paddingRight = 20;
    applyCardChrome(card);
    lockWidthHugHeight(card, width);
    if (collection && mode) applyMode(card, collection, mode.id);
    const specimen = figma.createText();
    const font = await loadFont(FONTS.regular);
    specimen.fontName = font;
    specimen.fontSize = size;
    specimen.characters = "Aa";
    specimen.fills = [{ type: "SOLID", color: { r: COLORS.accent.r, g: COLORS.accent.g, b: COLORS.accent.b } }];
    specimen.textAutoResize = "WIDTH_AND_HEIGHT";
    if (variable) {
      try {
        specimen.setBoundVariable("fontSize", variable);
      } catch {
      }
    }
    specimen.name = "Specimen";
    specimen.autoRename = false;
    card.appendChild(specimen);
    const meta = createAutoFrame("Meta", "HORIZONTAL");
    meta.itemSpacing = 16;
    meta.counterAxisAlignItems = "CENTER";
    lockWidthHugHeight(meta, width - 40);
    const name = await createText({
      name: "Name",
      characters: info.name,
      font: FONTS.medium,
      size: 12,
      width: 120
    });
    meta.appendChild(name);
    grow(name);
    meta.appendChild(
      await createText({
        name: "Value",
        characters: value?.number === void 0 ? "\u2014" : formatRem(value.number),
        size: 12,
        color: COLORS.accent,
        width: REM_WIDTH
      })
    );
    meta.appendChild(
      await createText({
        name: "Alias",
        characters: value?.aliasName ? formatAlias(value.aliasName) : value?.number === void 0 ? "\u2014" : formatRem(value.number),
        font: FONTS.medium,
        size: 12,
        width: ALIAS_WIDTH
      })
    );
    meta.appendChild(
      await createText({
        name: "Label",
        characters: value?.number === void 0 ? "\u2014" : formatPx(value.number),
        size: 12,
        color: COLORS.faint,
        width: PX_WIDTH
      })
    );
    card.appendChild(meta);
    stretch(meta);
    if (modes.length > 1) {
      for (const extra of modes.slice(1)) {
        const extraValue = info.valuesByMode[extra.id];
        const line = await createText({
          name: "Value",
          characters: `${extra.name}: ${extraValue?.number === void 0 ? "\u2014" : `${formatRem(extraValue.number)} \xB7 ${formatPx(extraValue.number)}`}`,
          size: 11,
          color: COLORS.muted,
          width: width - 40
        });
        card.appendChild(line);
        stretch(line);
      }
    }
    return card;
  }
  async function createFontSizeGroup(context, variables, collectionInfo) {
    const cardWidth = Math.floor((INNER_WIDTH - CARD_GAP) / 2);
    const group = createAutoFrame("Font sizes", "HORIZONTAL");
    group.itemSpacing = CARD_GAP;
    group.layoutWrap = "WRAP";
    group.counterAxisSpacing = CARD_GAP;
    lockWidthHugHeight(group, INNER_WIDTH);
    const sorted = [...variables].sort((left, right) => {
      const leftValue = left.valuesByMode[collectionInfo.defaultModeId]?.number ?? 0;
      const rightValue = right.valuesByMode[collectionInfo.defaultModeId]?.number ?? 0;
      return leftValue - rightValue;
    });
    for (const variable of sorted) {
      group.appendChild(await createFontSizeCard(context, variable, collectionInfo, cardWidth));
    }
    return group;
  }

  // src/generate/templates/other.ts
  function opacityAmount(value) {
    if (value === void 0) return 1;
    return value > 1 ? Math.min(1, value / 100) : Math.max(0, value);
  }
  async function createOpacityRow(context, info, collectionInfo) {
    const variable = context.variables.get(info.id);
    const collection = context.collections.get(info.collectionId);
    const modes = selectedModes(context, collectionInfo);
    const stack = createAutoFrame("Stack", "VERTICAL");
    stack.itemSpacing = ITEM_GAP;
    for (const mode of modes) {
      const value = info.valuesByMode[mode.id];
      const row = createRow("Row", INNER_WIDTH);
      if (collection) applyMode(row, collection, mode.id);
      const chip = createRect("Example", 72, 28, COLORS.accent);
      chip.cornerRadius = 6;
      chip.opacity = opacityAmount(value?.number);
      if (variable) tryBind(chip, "opacity", variable);
      row.appendChild(chip);
      row.appendChild(
        await createText({
          name: "Value",
          characters: value?.display ?? "Unresolved",
          font: FONTS.medium,
          size: 12,
          color: COLORS.accent,
          width: 88
        })
      );
      const name = await createText({
        name: "Token",
        characters: modes.length > 1 ? `${info.name}  \xB7  ${mode.name}` : info.name,
        font: FONTS.medium,
        size: 12,
        width: 280
      });
      row.appendChild(name);
      grow(name);
      if (value?.aliasName) {
        row.appendChild(
          await createText({
            name: "Alias",
            characters: formatAlias(value.aliasName),
            size: 12,
            color: COLORS.muted
          })
        );
      }
      stack.appendChild(row);
      stretch(row);
    }
    return stack;
  }
  async function createValueCard(context, info, collectionInfo, kind) {
    const collection = context.collections.get(info.collectionId);
    const variable = context.variables.get(info.id);
    const card = createAutoFrame("Card", "VERTICAL");
    card.itemSpacing = 10;
    card.paddingTop = 16;
    card.paddingBottom = 16;
    card.paddingLeft = 16;
    card.paddingRight = 16;
    applyCardChrome(card);
    lockWidthHugHeight(card, 320);
    const modes = selectedModes(context, collectionInfo);
    card.appendChild(
      await createText({
        name: "Name",
        characters: info.name,
        font: FONTS.medium,
        size: 12,
        width: 288
      })
    );
    for (const mode of modes) {
      const value = info.valuesByMode[mode.id];
      const block = createAutoFrame("Mode", "VERTICAL");
      block.itemSpacing = 6;
      if (collection) applyMode(block, collection, mode.id);
      if (modes.length > 1) {
        block.appendChild(
          await createText({
            name: "Label",
            characters: mode.name,
            font: FONTS.medium,
            size: 11,
            color: COLORS.muted
          })
        );
      }
      if (kind === "boolean") {
        const pill = createAutoFrame("Boolean", "HORIZONTAL");
        pill.paddingLeft = 10;
        pill.paddingRight = 10;
        pill.paddingTop = 6;
        pill.paddingBottom = 6;
        pill.cornerRadius = 999;
        setFill(pill, value?.boolean ? COLORS.accent : COLORS.track);
        pill.appendChild(
          await createText({
            name: "Value",
            characters: value?.boolean ? "True" : "False",
            font: FONTS.medium,
            size: 12,
            color: value?.boolean ? COLORS.surface : COLORS.ink
          })
        );
        block.appendChild(pill);
      } else if (kind === "string" && value?.string) {
        const sample = await createText({
          name: "Specimen",
          characters: value.string,
          size: 16,
          width: 288
        });
        if (info.scopes.includes("FONT_FAMILY")) {
          const font = await loadFont({ family: value.string, style: "Regular" });
          sample.fontName = font;
        }
        if (variable && modes.length === 1) {
          try {
            sample.setBoundVariable("characters", variable);
          } catch {
          }
        }
        sample.name = "Specimen";
        sample.autoRename = false;
        block.appendChild(sample);
      } else {
        block.appendChild(
          await createText({
            name: "Value",
            characters: value?.number !== void 0 ? formatNumber(value.number) : value?.display ?? "Unresolved",
            font: FONTS.medium,
            size: kind === "typography-number" || kind === "number" ? 20 : 14
          })
        );
      }
      if (value?.aliasName) {
        block.appendChild(
          await createText({
            name: "Alias",
            characters: formatAlias(value.aliasName),
            size: 11,
            color: COLORS.faint
          })
        );
      }
      if (info.description && modes.length === 1) {
        block.appendChild(
          await createText({
            name: "Description",
            characters: info.description,
            size: 11,
            color: COLORS.faint,
            width: 288
          })
        );
      }
      card.appendChild(block);
    }
    return card;
  }
  async function createFloatRow(context, info, collectionInfo) {
    const collection = context.collections.get(info.collectionId);
    const modes = selectedModes(context, collectionInfo);
    const stack = createAutoFrame("Stack", "VERTICAL");
    stack.itemSpacing = 6;
    for (const mode of modes) {
      const value = info.valuesByMode[mode.id];
      const row = createRow("Row", INNER_WIDTH);
      if (collection) applyMode(row, collection, mode.id);
      const name = await createText({
        name: "Token",
        characters: modes.length > 1 ? `${info.name}  \xB7  ${mode.name}` : info.name,
        font: FONTS.medium,
        size: 12,
        width: 360
      });
      row.appendChild(name);
      grow(name);
      row.appendChild(
        await createText({
          name: "Value",
          characters: value?.number !== void 0 ? formatNumber(value.number) : value?.display ?? "Unresolved",
          font: FONTS.medium,
          size: 13,
          color: COLORS.accent,
          width: 88
        })
      );
      if (value?.aliasName) {
        row.appendChild(
          await createText({
            name: "Alias",
            characters: formatAlias(value.aliasName),
            size: 12,
            color: COLORS.muted
          })
        );
      }
      stack.appendChild(row);
      stretch(row);
    }
    return stack;
  }
  async function createFloatGroup(context, variables, collectionInfo) {
    const group = createAutoFrame("Floats", "VERTICAL");
    group.itemSpacing = 8;
    for (const variable of variables) {
      const row = await createFloatRow(context, variable, collectionInfo);
      group.appendChild(row);
      stretch(row);
    }
    return group;
  }
  async function createCardGrid(cards, name) {
    const group = createAutoFrame(name, "HORIZONTAL");
    group.itemSpacing = ITEM_GAP;
    group.layoutWrap = "WRAP";
    group.counterAxisSpacing = ITEM_GAP;
    lockWidthHugHeight(group, INNER_WIDTH);
    for (const card of cards) group.appendChild(card);
    return group;
  }
  async function createOpacityGroup(context, variables, collectionInfo) {
    const group = createAutoFrame("Opacity", "VERTICAL");
    group.itemSpacing = ITEM_GAP;
    for (const variable of variables) {
      group.appendChild(await createOpacityRow(context, variable, collectionInfo));
    }
    return group;
  }

  // src/generate/templates/swatches.ts
  var SWATCH_WIDTH = 128;
  var SWATCH_HEIGHT = 128;
  var SWATCH_GAP = 8;
  var COPY_WIDTH2 = 240;
  var DESCRIPTION_PLACEHOLDER = "Add a description for this color.";
  var CHECKER_PNG = new Uint8Array([
    137,
    80,
    78,
    71,
    13,
    10,
    26,
    10,
    0,
    0,
    0,
    13,
    73,
    72,
    68,
    82,
    0,
    0,
    0,
    16,
    0,
    0,
    0,
    16,
    8,
    6,
    0,
    0,
    0,
    31,
    243,
    255,
    97,
    0,
    0,
    0,
    32,
    73,
    68,
    65,
    84,
    120,
    218,
    99,
    248,
    79,
    0,
    48,
    48,
    48,
    72,
    225,
    197,
    163,
    6,
    12,
    11,
    3,
    8,
    41,
    32,
    194,
    130,
    81,
    3,
    134,
    190,
    1,
    0,
    134,
    202,
    11,
    31,
    5,
    130,
    167,
    217,
    0,
    0,
    0,
    0,
    73,
    69,
    78,
    68,
    174,
    66,
    96,
    130
  ]);
  var checkerHash = null;
  function checkerImageHash() {
    if (!checkerHash) checkerHash = figma.createImage(CHECKER_PNG).hash;
    return checkerHash;
  }
  function checkerPaint() {
    return {
      type: "IMAGE",
      imageHash: checkerImageHash(),
      scaleMode: "TILE",
      scalingFactor: 1
    };
  }
  function isAlphaColor(color) {
    return color.a < 1;
  }
  function shadeSort(a, b) {
    return compareLabels(leafName(a.name), leafName(b.name));
  }
  function familyKey(name) {
    return name.replace(/[\s_-]*dark$/i, "").replace(/dark$/i, "").trim().toLowerCase();
  }
  function isDarkName(name) {
    return /dark$/i.test(name.trim());
  }
  function lightModeId(collection) {
    const light = collection.modes.find((mode) => /light/i.test(mode.name));
    if (light) return light.id;
    const notDark = collection.modes.find((mode) => !/dark/i.test(mode.name));
    return notDark?.id ?? collection.defaultModeId;
  }
  function hasLightSibling(nodes, node) {
    return nodes.some(
      (entry) => entry.path !== node.path && isScaleFamily(entry) && familyKey(entry.name) === familyKey(node.name) && !isDarkName(entry.name)
    );
  }
  function displayTitle(name) {
    const trimmed = name.trim();
    if (!trimmed) return trimmed;
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }
  function colorLeaves(node) {
    return collectTreeItems(node).filter((item) => item.resolvedType === "COLOR").sort(shadeSort);
  }
  function directColors(node) {
    return node.items.filter((item) => item.resolvedType === "COLOR").sort(shadeSort);
  }
  function looksLikeScale(variables) {
    if (variables.length < 4) return false;
    const shades = variables.filter((variable) => isShadeLabel(leafName(variable.name)));
    return shades.length >= Math.ceil(variables.length * 0.6);
  }
  function isScaleFamily(node) {
    return looksLikeScale(directColors(node));
  }
  function familyColors(node) {
    const direct = directColors(node);
    return direct.length > 0 ? direct : colorLeaves(node);
  }
  function modeHex(info, modeId) {
    const value = info.valuesByMode[modeId];
    if (value?.color) return formatHex(value.color);
    return value?.display ?? "";
  }
  async function createCopy(title) {
    const copy = createAutoFrame("Copy", "VERTICAL");
    copy.itemSpacing = 6;
    copy.resize(COPY_WIDTH2, 1);
    copy.counterAxisSizingMode = "FIXED";
    copy.primaryAxisSizingMode = "AUTO";
    copy.appendChild(
      await createText({
        name: "Name",
        characters: title,
        font: FONTS.semibold,
        size: 16,
        width: COPY_WIDTH2
      })
    );
    copy.appendChild(
      await createText({
        name: "Description",
        characters: DESCRIPTION_PLACEHOLDER,
        size: 12,
        color: COLORS.muted,
        lineHeight: 18,
        width: COPY_WIDTH2
      })
    );
    return copy;
  }
  async function createSwatchCard(context, info, modeId, label) {
    const variable = context.variables.get(info.id);
    const collection = context.collections.get(info.collectionId);
    const color = info.valuesByMode[modeId]?.color ?? { r: 0.85, g: 0.85, b: 0.85, a: 1 };
    const card = createAutoFrame("Card", "VERTICAL");
    card.itemSpacing = 8;
    const swatch = figma.createFrame();
    swatch.name = "Swatch";
    swatch.resize(SWATCH_WIDTH, SWATCH_HEIGHT);
    swatch.cornerRadius = 6;
    swatch.clipsContent = true;
    swatch.strokes = [{ type: "SOLID", color: { r: 0, g: 0, b: 0 }, opacity: 0.08 }];
    swatch.strokeWeight = 1;
    swatch.strokeAlign = "INSIDE";
    if (collection) applyMode(swatch, collection, modeId);
    if (isAlphaColor(color)) {
      const colorPaint = variable ? figma.variables.setBoundVariableForPaint(
        { type: "SOLID", color: { r: color.r, g: color.g, b: color.b }, opacity: color.a },
        "color",
        variable
      ) : { type: "SOLID", color: { r: color.r, g: color.g, b: color.b }, opacity: color.a };
      swatch.fills = [checkerPaint(), colorPaint];
    } else if (variable) {
      bindFill(swatch, variable, color);
    } else {
      setFill(swatch, color);
    }
    card.appendChild(swatch);
    card.appendChild(
      await createText({
        name: "Label",
        characters: label,
        font: FONTS.medium,
        size: 12
      })
    );
    card.appendChild(
      await createText({
        name: "Value",
        characters: modeHex(info, modeId),
        size: 11,
        color: COLORS.faint
      })
    );
    return card;
  }
  async function createEmptyCard(label) {
    const card = createAutoFrame("Card", "VERTICAL");
    card.itemSpacing = 8;
    const swatch = figma.createFrame();
    swatch.name = "Swatch";
    swatch.resize(SWATCH_WIDTH, SWATCH_HEIGHT);
    swatch.cornerRadius = 6;
    swatch.fills = [];
    swatch.strokes = [{ type: "SOLID", color: { r: 0, g: 0, b: 0 }, opacity: 0.06 }];
    swatch.strokeWeight = 1;
    swatch.strokeAlign = "INSIDE";
    card.appendChild(swatch);
    card.appendChild(
      await createText({
        name: "Label",
        characters: label,
        font: FONTS.medium,
        size: 12,
        color: COLORS.faint
      })
    );
    return card;
  }
  async function placeScaleRow(layout, context, title, variables, steps, modeId) {
    const byStep = new Map(variables.map((variable) => [leafName(variable.name), variable]));
    const copy = layout.place(await createCopy(title));
    let x = layout.pad + COPY_WIDTH2 + 32;
    const y = copy.y;
    for (const step of steps) {
      const variable = byStep.get(step);
      const card = variable ? await createSwatchCard(context, variable, modeId, step) : await createEmptyCard(step);
      const placed = layout.placeAt(card, x, y);
      x = placed.x + placed.width + SWATCH_GAP;
    }
    layout.nextRow(28);
  }
  async function placeLooseSwatches(layout, context, title, variables, collection) {
    const modeId = lightModeId(collection);
    const copy = layout.place(await createCopy(displayTitle(title)));
    const cards = [];
    for (const variable of variables) {
      cards.push(await createSwatchCard(context, variable, modeId, leafName(variable.name)));
    }
    const startX = layout.pad + COPY_WIDTH2 + 32;
    let x = startX;
    let y = copy.y;
    let rowHeight = copy.height;
    const right = layout.pad + Math.max(layout.contentWidth, COPY_WIDTH2 + 32 + SWATCH_WIDTH);
    for (const card of cards) {
      if (x > startX && x + card.width > right) {
        y += rowHeight + 16;
        x = startX;
        rowHeight = 0;
      }
      const placed = layout.placeAt(card, x, y);
      x = placed.x + placed.width + SWATCH_GAP;
      rowHeight = Math.max(rowHeight, placed.height);
    }
    layout.nextRow(28);
  }
  async function placeFamilyBlock(layout, context, title, variables, modeId) {
    const steps = [...new Set(variables.map((variable) => leafName(variable.name)))].sort(compareLabels);
    await placeScaleRow(layout, context, displayTitle(title), variables, steps, modeId);
  }
  function collectFamilies(node, families, leftovers) {
    const consumed = /* @__PURE__ */ new Set();
    for (const child of node.children) {
      if (!isScaleFamily(child)) continue;
      if (isDarkName(child.name) && hasLightSibling(node.children, child)) {
        consumed.add(child.path);
        continue;
      }
      families.push({ title: isDarkName(child.name) ? familyKey(child.name) || child.name : child.name, nodes: [child] });
      consumed.add(child.path);
    }
    if (node.items.length > 0) {
      const items = node.items.filter((item) => item.resolvedType === "COLOR").sort(shadeSort);
      if (looksLikeScale(items)) {
        families.push({
          title: node.name || "Colors",
          nodes: [{ name: node.name, path: node.path, children: [], items }]
        });
      } else {
        leftovers.push(...items);
      }
    }
    for (const child of node.children) {
      if (consumed.has(child.path)) continue;
      collectFamilies(child, families, leftovers);
    }
  }
  async function placeSwatchSheet(layout, context, variables, collection) {
    const tree = buildTree(variables.filter((variable) => variable.resolvedType === "COLOR"));
    const modeId = lightModeId(collection);
    const families = [];
    const leftovers = [];
    collectFamilies(tree, families, leftovers);
    families.sort((left, right) => compareLabels(left.title, right.title));
    for (const family of families) {
      const leaves = family.nodes.flatMap((node) => familyColors(node));
      if (leaves.length === 0) continue;
      await placeFamilyBlock(layout, context, family.title, leaves, modeId);
      layout.nextRow(8);
    }
    if (leftovers.length > 0) {
      await placeLooseSwatches(layout, context, families.length > 0 ? "Other colors" : collection.name, leftovers, collection);
    }
  }

  // src/generate/document.ts
  async function createSectionHeader(title, subtitle) {
    const header = createAutoFrame("Header", "VERTICAL");
    header.itemSpacing = 6;
    header.appendChild(
      await createText({
        name: "Title",
        characters: title,
        font: FONTS.semibold,
        size: 22
      })
    );
    if (subtitle) {
      header.appendChild(
        await createText({
          name: "Subtitle",
          characters: subtitle,
          size: 13,
          color: COLORS.muted,
          width: INNER_WIDTH
        })
      );
    }
    return header;
  }
  async function createGroupHeader(title, depth) {
    return createText({
      name: "Title",
      characters: title,
      font: FONTS.medium,
      size: depth <= 1 ? 14 : 12,
      color: depth <= 1 ? COLORS.ink : COLORS.muted
    });
  }
  async function createTypeLabel(title) {
    return createText({
      name: "Label",
      characters: title,
      font: FONTS.medium,
      size: 11,
      color: COLORS.faint
    });
  }
  async function placeLabeled(layout, title, group, wrap) {
    const nodes = takeChildren(group);
    layout.place(await createTypeLabel(title));
    layout.nextRow(8);
    if (wrap) layout.placeWrap(nodes, 8, 8);
    else layout.placeStack(nodes, 8);
    group.remove();
  }
  async function renderVariableItems(layout, context, items, collection) {
    const buckets = /* @__PURE__ */ new Map();
    for (const item of items) {
      const kind = visualizationFor(context, item.id, item.inferredKind);
      const list = buckets.get(kind) ?? [];
      list.push(item);
      buckets.set(kind, list);
    }
    const colors = buckets.get("color");
    if (colors?.length) {
      await placeLabeled(layout, "Colors", await createColorGroup(context, colors, collection), true);
    }
    const radii = buckets.get("radius");
    if (radii?.length) {
      await placeLabeled(layout, "Radius", await createRadiusGroup(context, radii, collection), false);
    }
    const spacing = buckets.get("spacing");
    if (spacing?.length) {
      await placeLabeled(layout, "Spacing", await createSpacingGroup(context, spacing, collection), false);
    }
    const fontSizes = buckets.get("font-size");
    if (fontSizes?.length) {
      await placeLabeled(layout, "Font size", await createFontSizeGroup(context, fontSizes, collection), true);
    }
    const opacities = buckets.get("opacity");
    if (opacities?.length) {
      await placeLabeled(layout, "Opacity", await createOpacityGroup(context, opacities, collection), false);
    }
    const floats = [...buckets.get("typography-number") ?? [], ...buckets.get("number") ?? []];
    if (floats.length) {
      await placeLabeled(layout, "Floats", await createFloatGroup(context, floats, collection), false);
    }
    for (const kind of ["string", "boolean", "text"]) {
      const group = buckets.get(kind);
      if (!group?.length) continue;
      const cards = [];
      for (const item of group) {
        cards.push(await createValueCard(context, item, collection, kind === "text" ? "string" : kind));
      }
      await placeLabeled(
        layout,
        kind === "boolean" ? "Booleans" : kind === "string" ? "Strings" : "Values",
        await createCardGrid(cards, "Cards"),
        true
      );
    }
  }
  async function renderVariableTree(layout, context, node, collection, depth) {
    if (node.name) {
      layout.place(await createGroupHeader(node.name, depth));
      layout.nextRow(depth === 0 ? GROUP_GAP : 16);
    }
    if (node.items.length > 0) {
      await renderVariableItems(layout, context, node.items, collection);
    }
    for (const child of node.children) {
      await renderVariableTree(layout, context, child, collection, depth + 1);
    }
  }
  function takePresetColors(context, variables) {
    const presets = enabledPresets(context.request.presets);
    const text = [];
    const backgrounds = [];
    const borders = [];
    const consumed = /* @__PURE__ */ new Set();
    const interactive = presets.has("interactive") ? groupInteractivePresets(variables.filter((variable) => variable.resolvedType === "COLOR")) : [];
    for (const item of interactive) {
      consumed.add(item.base.id);
      for (const state of item.states) consumed.add(state.variable.id);
    }
    for (const variable of variables) {
      if (variable.resolvedType !== "COLOR") continue;
      const kind = classifyColorPreset(variable);
      if (!kind || !presets.has(kind)) continue;
      if (kind === "text") text.push(variable);
      if (kind === "background") backgrounds.push(variable);
      if (kind === "border") borders.push(variable);
      consumed.add(variable.id);
    }
    text.sort((left, right) => compareLabels(left.name, right.name));
    borders.sort((left, right) => compareLabels(left.name, right.name));
    return { text, backgrounds, borders, interactive, consumed };
  }
  async function placePresetCards(layout, title, cards) {
    if (cards.length === 0) return;
    layout.place(await createTypeLabel(title));
    layout.nextRow(8);
    layout.placeStack(cards, 12);
  }
  async function renderCollectionPresets(layout, context, variables, collection) {
    const groups = takePresetColors(context, variables);
    if (groups.consumed.size === 0) return groups.consumed;
    const textCards = [];
    for (const variable of groups.text) {
      textCards.push(await createTextPresetCard(context, variable, collection));
    }
    await placePresetCards(layout, "Text", textCards);
    const backgroundCards = [];
    for (const item of groupBackgroundPresets(groups.backgrounds)) {
      backgroundCards.push(await createBackgroundPresetCard(context, item, collection));
    }
    await placePresetCards(layout, "Backgrounds", backgroundCards);
    const borderCards = [];
    for (const variable of groups.borders) {
      borderCards.push(await createBorderPresetCard(context, variable, collection));
    }
    await placePresetCards(layout, "Borders", borderCards);
    const interactiveCards = [];
    for (const item of groups.interactive) {
      interactiveCards.push(await createBackgroundPresetCard(context, item, collection));
    }
    await placePresetCards(layout, "Interactive", interactiveCards);
    return groups.consumed;
  }
  async function renderStyleTree(layout, context, node) {
    if (node.name) {
      layout.place(await createGroupHeader(node.name, 1));
      layout.nextRow(16);
    }
    const used = /* @__PURE__ */ new Set();
    for (const style of node.items) {
      if (used.has(style.id)) continue;
      const strong = node.items.find(
        (entry) => entry.id !== style.id && isStrongStyle(entry.name) && styleVariantKey(entry.name) === styleVariantKey(style.name)
      );
      const pair = strong && !isStrongStyle(style.name) ? [style, strong] : [style];
      for (const entry of pair) used.add(entry.id);
      layout.place(await createTypographyRow(context, pair));
      layout.nextRow(32);
    }
    for (const child of node.children) {
      await renderStyleTree(layout, context, child);
    }
  }
  async function buildDocumentation(root, context, onProgress) {
    await loadChromeFonts();
    const swatchMode = (context.request.outputMode ?? "documentation") === "swatches";
    const pad = swatchMode ? 48 : PAGE_PADDING;
    root.name = swatchMode ? "Color Swatches" : "Design System Documentation";
    setFill(root, swatchMode ? COLORS.surface : COLORS.canvas);
    const layout = new SectionLayout(root, pad, swatchMode ? 2400 : INNER_WIDTH);
    const selectedVariables = context.catalog.variables.filter(
      (variable) => context.request.variableIds.includes(variable.id)
    );
    const selectedStyles = context.catalog.textStyles.filter(
      (style) => context.request.textStyleIds.includes(style.id)
    );
    if (!swatchMode) {
      const header = createAutoFrame("Header", "VERTICAL");
      header.itemSpacing = 6;
      header.appendChild(
        await createText({
          name: "Title",
          characters: "Design System",
          font: FONTS.bold,
          size: 32
        })
      );
      header.appendChild(
        await createText({
          name: "Subtitle",
          characters: context.catalog.fileName,
          size: 14,
          color: COLORS.muted
        })
      );
      header.appendChild(
        await createText({
          name: "Meta",
          characters: `${selectedVariables.length} variables  \xB7  ${selectedStyles.length} text styles`,
          size: 12,
          color: COLORS.faint
        })
      );
      layout.place(header);
      layout.nextRow(SECTION_GAP);
    }
    const selectedCollections = context.catalog.collections.filter(
      (collection) => selectedVariables.some((variable) => variable.collectionId === collection.id)
    );
    for (const [index, collection] of selectedCollections.entries()) {
      const variables = selectedVariables.filter((variable) => variable.collectionId === collection.id);
      if (variables.length === 0) continue;
      onProgress(
        swatchMode ? `Building ${collection.name} swatches \xB7 ${index + 1}/${selectedCollections.length}` : `Documenting ${collection.name} \xB7 ${index + 1}/${selectedCollections.length}`
      );
      if (!swatchMode || selectedCollections.length > 1) {
        layout.place(
          await createSectionHeader(
            collection.name,
            !swatchMode && collection.modes.length > 1 ? `Modes: ${collection.modes.filter(
              (mode) => (context.request.modeIdsByCollection[collection.id] ?? collection.modes.map((entry) => entry.id)).includes(
                mode.id
              )
            ).map((mode) => mode.name).join(", ")}` : void 0
          )
        );
        layout.nextRow(swatchMode ? 28 : GROUP_GAP);
      }
      if (swatchMode) {
        await placeSwatchSheet(layout, context, variables, collection);
      } else {
        const consumed = await renderCollectionPresets(layout, context, variables, collection);
        const remaining = variables.filter((variable) => !consumed.has(variable.id));
        if (remaining.length > 0) {
          if (consumed.size > 0) layout.nextRow(GROUP_GAP);
          await renderVariableTree(layout, context, buildTree(remaining), collection, 0);
        }
      }
      layout.nextRow(swatchMode ? 40 : SECTION_GAP);
    }
    if (!swatchMode && selectedStyles.length > 0) {
      onProgress(`Documenting text styles \xB7 ${selectedStyles.length}`);
      layout.place(await createSectionHeader("Typography"));
      layout.nextRow(GROUP_GAP);
      await renderStyleTree(layout, context, buildTree(selectedStyles));
    }
    if (!swatchMode) {
      layout.maxX = Math.max(layout.maxX, pad + CONTENT_WIDTH);
    }
    layout.finish();
  }

  // src/generate/props.ts
  var TABLE_WIDTH = 760;
  var PROP_WIDTH = 168;
  var TYPE_WIDTH = 400;
  var DEFAULT_WIDTH = 192;
  function splitValues(value) {
    const parts = value.split(" | ").map((part) => part.trim()).filter((part) => part.length > 0);
    return parts.length > 0 ? parts : ["\u2014"];
  }
  function setGridStroke(node, edges) {
    node.strokes = [solidPaint(COLORS.line)];
    node.strokeTopWeight = 0;
    node.strokeLeftWeight = 0;
    node.strokeRightWeight = edges.right ? 1 : 0;
    node.strokeBottomWeight = edges.bottom ? 1 : 0;
  }
  async function createBadge(label) {
    const badge = createAutoFrame("Badge", "HORIZONTAL");
    badge.paddingLeft = 8;
    badge.paddingRight = 8;
    badge.paddingTop = 3;
    badge.paddingBottom = 3;
    badge.cornerRadius = 6;
    badge.counterAxisAlignItems = "CENTER";
    setFill(badge, COLORS.track);
    badge.appendChild(
      await createText({
        name: "Label",
        characters: label,
        size: 12,
        color: COLORS.muted
      })
    );
    return badge;
  }
  async function createSeparator() {
    return createText({
      name: "Sep",
      characters: "|",
      size: 12,
      color: COLORS.muted
    });
  }
  async function createValueGroup(values, width) {
    const group = createAutoFrame("Values", "HORIZONTAL");
    group.itemSpacing = 6;
    group.counterAxisSpacing = 6;
    group.counterAxisAlignItems = "CENTER";
    lockWidthHugHeight(group, width);
    group.layoutWrap = "WRAP";
    for (const [index, value] of values.entries()) {
      if (index === 0) {
        group.appendChild(await createBadge(value));
        continue;
      }
      const pair = createAutoFrame("Pair", "HORIZONTAL");
      pair.itemSpacing = 6;
      pair.counterAxisAlignItems = "CENTER";
      pair.appendChild(await createSeparator());
      pair.appendChild(await createBadge(value));
      group.appendChild(pair);
    }
    lockWidthHugHeight(group, width);
    group.layoutWrap = "WRAP";
    return group;
  }
  async function createCell(options) {
    const cell = createAutoFrame(options.name, "VERTICAL");
    cell.paddingTop = 10;
    cell.paddingBottom = 10;
    cell.paddingLeft = 12;
    cell.paddingRight = 12;
    cell.primaryAxisAlignItems = "CENTER";
    lockWidthHugHeight(cell, options.width);
    if (options.header) setFill(cell, COLORS.row);
    setGridStroke(cell, { right: !options.lastCol, bottom: !options.lastRow });
    cell.appendChild(options.content);
    return cell;
  }
  function fillRowHeight(row) {
    const cells = row.children.filter((child) => child.type === "FRAME");
    let height = 1;
    for (const cell of cells) {
      height = Math.max(height, cell.height);
    }
    for (const cell of cells) {
      const width = cell.width;
      cell.layoutAlign = "INHERIT";
      cell.resize(width, height);
      cell.counterAxisSizingMode = "FIXED";
      cell.primaryAxisSizingMode = "FIXED";
    }
  }
  async function createHeader3() {
    const header = createAutoFrame("Header", "HORIZONTAL");
    lockWidthHugHeight(header, TABLE_WIDTH);
    const labels = [
      { name: "Prop", width: PROP_WIDTH, lastCol: false },
      { name: "Type", width: TYPE_WIDTH, lastCol: false },
      { name: "Default", width: DEFAULT_WIDTH, lastCol: true }
    ];
    for (const label of labels) {
      const cell = await createCell({
        name: "Cell",
        width: label.width,
        header: true,
        lastCol: label.lastCol,
        lastRow: false,
        content: await createText({
          name: "Label",
          characters: label.name,
          size: 12,
          color: COLORS.faint
        })
      });
      header.appendChild(cell);
    }
    fillRowHeight(header);
    return header;
  }
  async function createRow2(prop, lastRow) {
    const row = createAutoFrame("Row", "HORIZONTAL");
    lockWidthHugHeight(row, TABLE_WIDTH);
    const cells = [
      await createCell({
        name: "Cell",
        width: PROP_WIDTH,
        lastCol: false,
        lastRow,
        content: await createText({
          name: "Prop",
          characters: prop.name,
          font: FONTS.medium,
          size: 13,
          width: PROP_WIDTH - 24
        })
      }),
      await createCell({
        name: "Cell",
        width: TYPE_WIDTH,
        lastCol: false,
        lastRow,
        content: await createValueGroup(splitValues(prop.type), TYPE_WIDTH - 24)
      }),
      await createCell({
        name: "Cell",
        width: DEFAULT_WIDTH,
        lastCol: true,
        lastRow,
        content: await createValueGroup(splitValues(prop.defaultValue), DEFAULT_WIDTH - 24)
      })
    ];
    for (const cell of cells) {
      row.appendChild(cell);
    }
    fillRowHeight(row);
    return row;
  }
  async function createComponentTable(component) {
    const block = createAutoFrame("Component", "VERTICAL");
    block.itemSpacing = 12;
    block.appendChild(
      await createText({
        name: "Title",
        characters: component.name,
        font: FONTS.semibold,
        size: 18
      })
    );
    const table = createAutoFrame("Table", "VERTICAL");
    table.cornerRadius = 12;
    table.clipsContent = true;
    setFill(table, COLORS.surface);
    table.strokes = [solidPaint(COLORS.line)];
    table.strokeWeight = 1;
    lockWidthHugHeight(table, TABLE_WIDTH);
    table.appendChild(await createHeader3());
    if (component.props.length === 0) {
      const empty = createAutoFrame("Row", "HORIZONTAL");
      empty.paddingTop = 12;
      empty.paddingBottom = 12;
      empty.paddingLeft = 12;
      empty.paddingRight = 12;
      lockWidthHugHeight(empty, TABLE_WIDTH);
      empty.appendChild(
        await createText({
          name: "Empty",
          characters: "No component properties",
          size: 13,
          color: COLORS.muted
        })
      );
      table.appendChild(empty);
    } else {
      for (const [index, prop] of component.props.entries()) {
        table.appendChild(await createRow2(prop, index === component.props.length - 1));
      }
    }
    block.appendChild(table);
    return block;
  }
  async function buildPropsDocumentation(root, components) {
    await loadChromeFonts();
    root.name = "Component Props";
    setFill(root, COLORS.canvas);
    const layout = new SectionLayout(root, PAGE_PADDING, TABLE_WIDTH);
    layout.place(
      await createText({
        name: "Title",
        characters: "Component props",
        font: FONTS.bold,
        size: 32
      })
    );
    layout.nextRow(24);
    for (const component of components) {
      layout.place(await createComponentTable(component));
      layout.nextRow(32);
    }
    layout.finish();
  }

  // src/generate/refresh.ts
  function stampRoot(root) {
    root.setPluginData(PLUGIN_DATA_KEY, ROOT_MARKER);
  }
  function placeNewRoot(root) {
    const siblings = figma.currentPage.children.filter((node) => node.id !== root.id);
    if (siblings.length === 0) {
      root.x = 0;
      root.y = 0;
      return;
    }
    const maxX = Math.max(...siblings.map((node) => node.x + node.width));
    const minY = Math.min(...siblings.map((node) => node.y));
    root.x = maxX + 80;
    root.y = minY;
  }

  // src/main.ts
  figma.showUI(__html__, {
    themeColors: true,
    width: 380,
    height: 680,
    title: "Design System Documentation"
  });
  async function loadLiveMaps(catalog) {
    const collections = /* @__PURE__ */ new Map();
    const variables = /* @__PURE__ */ new Map();
    const styles = /* @__PURE__ */ new Map();
    for (const collection of catalog.collections) {
      const live = await figma.variables.getVariableCollectionByIdAsync(collection.id);
      if (live) collections.set(collection.id, live);
    }
    for (const variable of catalog.variables) {
      const live = await figma.variables.getVariableByIdAsync(variable.id);
      if (live) variables.set(variable.id, live);
    }
    for (const style of catalog.textStyles) {
      const live = await figma.getStyleByIdAsync(style.id);
      if (live && live.type === "TEXT") styles.set(style.id, live);
    }
    return { collections, variables, styles };
  }
  async function sendCatalog() {
    const catalog = await collectCatalog();
    figma.ui.postMessage({ type: "catalog", catalog });
  }
  async function sendComponentSelection() {
    const components = await collectSelectedComponents();
    figma.ui.postMessage({ type: "component-selection", components });
  }
  async function finishRoot(root, message) {
    stampRoot(root);
    const parent = root.parent;
    if (parent && parent.type === "PAGE" && parent.id !== figma.currentPage.id) {
      await figma.setCurrentPageAsync(parent);
    }
    figma.currentPage.selection = [root];
    figma.viewport.scrollAndZoomIntoView([root]);
    figma.notify(message);
    figma.ui.postMessage({ type: "done", refreshed: false });
  }
  async function generateProps() {
    const components = await collectSelectedComponents();
    if (components.length === 0) {
      const message = "Select a component to create a props table.";
      figma.notify(message, { error: true });
      figma.ui.postMessage({ type: "error", message });
      return;
    }
    figma.ui.postMessage({
      type: "progress",
      message: `Reading ${components.length === 1 ? components[0].name : `${components.length} components`}`
    });
    const root = figma.createSection();
    figma.currentPage.appendChild(root);
    placeNewRoot(root);
    try {
      await buildPropsDocumentation(root, components);
    } catch (error) {
      root.remove();
      throw error;
    }
    await finishRoot(root, "Props table generated");
  }
  async function generate(payload) {
    if (payload.outputMode === "props") {
      await generateProps();
      return;
    }
    if (payload.variableIds.length === 0 && payload.textStyleIds.length === 0) {
      const message = payload.outputMode === "swatches" ? "Select at least one color." : "Select at least one variable or text style.";
      figma.notify(message, { error: true });
      figma.ui.postMessage({ type: "error", message });
      return;
    }
    const total = payload.variableIds.length + payload.textStyleIds.length;
    figma.ui.postMessage({
      type: "progress",
      message: `Collecting tokens \xB7 ${total} selected`
    });
    const catalog = await collectCatalog();
    const live = await loadLiveMaps(catalog);
    const context = {
      request: payload,
      catalog,
      ...live
    };
    const root = figma.createSection();
    figma.currentPage.appendChild(root);
    placeNewRoot(root);
    try {
      await buildDocumentation(root, context, (message) => {
        figma.ui.postMessage({ type: "progress", message });
      });
    } catch (error) {
      root.remove();
      throw error;
    }
    await finishRoot(root, payload.outputMode === "swatches" ? "Swatches generated" : "Documentation generated");
    await sendCatalog();
    await sendComponentSelection();
  }
  figma.on("selectionchange", () => {
    void sendComponentSelection();
  });
  figma.ui.onmessage = async (message) => {
    try {
      if (message.type === "ui-ready") {
        await sendCatalog();
        await sendComponentSelection();
        return;
      }
      if (message.type === "generate") {
        await generate(message.payload);
        return;
      }
      if (message.type === "cancel") {
        figma.closePlugin();
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : "Something went wrong.";
      figma.ui.postMessage({ type: "error", message: text });
      figma.notify(text, { error: true });
    }
  };
})();
