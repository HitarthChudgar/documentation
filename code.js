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
    if (color.a <= 0) return "transparent";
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
      a: "a" in value ? value.a : 1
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
      fontFamily: style.fontName.family,
      fontStyle: style.fontName.style,
      fontSize: style.fontSize,
      lineHeight: formatLineHeight(style.lineHeight),
      letterSpacing: formatLetterSpacing(style.letterSpacing),
      textCase: extras.find((value) => value.toLowerCase().includes("case") || value.includes("caps")) ?? "Original",
      textDecoration: formatTextDecoration(style.textDecoration) ?? "None"
    };
  }
  async function collectCatalog(hasExistingDocs) {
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
      textStyles: styles.map(collectTextStyle),
      hasExistingDocs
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

  // src/generate/constants.ts
  var PLUGIN_DATA_KEY = "ds-docs";
  var ROOT_MARKER = "root";
  var ROOT_ID_KEY = "ds-docs-root-id";
  var CONTENT_WIDTH = 1200;
  var PAGE_PADDING = 56;
  var INNER_WIDTH = CONTENT_WIDTH - PAGE_PADDING * 2;
  var SECTION_GAP = 48;
  var GROUP_GAP = 24;
  var ITEM_GAP = 12;
  var ROW_GAP = 12;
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
    checker: { r: 0.91, g: 0.918, b: 0.918, a: 1 }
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
    if (options.name) text.name = options.name;
    if (options.width) {
      text.textAutoResize = "HEIGHT";
      text.resize(options.width, text.height);
    } else {
      text.textAutoResize = "WIDTH_AND_HEIGHT";
    }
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
  function createStack(name, width, gap) {
    const stack = createAutoFrame(name, "VERTICAL");
    stack.itemSpacing = gap;
    lockWidthHugHeight(stack, width);
    return stack;
  }

  // src/generate/templates/color.ts
  var SWATCH_WIDTH = 128;
  var SWATCH_HEIGHT = 40;
  var HEX_WIDTH = 108;
  var NAME_WIDTH = 260;
  function colorOf(info, modeId) {
    return info.valuesByMode[modeId]?.color ?? { r: 0.85, g: 0.85, b: 0.85, a: 1 };
  }
  async function createBoundSwatch(context, info, collectionInfo, modeId, width, height, radius = 6) {
    const variable = context.variables.get(info.id);
    const collection = context.collections.get(info.collectionId);
    const color = colorOf(info, modeId);
    const frame = figma.createFrame();
    frame.name = "Swatch";
    frame.resize(width, height);
    frame.cornerRadius = radius;
    frame.clipsContent = true;
    setFill(frame, COLORS.checker);
    frame.strokes = [{ type: "SOLID", color: { r: COLORS.line.r, g: COLORS.line.g, b: COLORS.line.b } }];
    frame.strokeWeight = 1;
    frame.strokeAlign = "INSIDE";
    if (collection) applyMode(frame, collection, modeId);
    const fill = createRect("Fill", width, height, color);
    if (variable) bindFill(fill, variable, color);
    frame.appendChild(fill);
    return frame;
  }
  function looksLikePalette(variables) {
    if (variables.length < 4) return false;
    const shades = variables.filter((variable) => isShadeLabel(leafName(variable.name)));
    return shades.length >= Math.ceil(variables.length * 0.6);
  }
  function shadeSort(a, b) {
    return compareLabels(leafName(a.name), leafName(b.name));
  }
  async function createPaletteCell(context, info, collectionInfo, width) {
    const modes = selectedModes(context, collectionInfo);
    const mode = modes[0];
    const cell = createStack(info.name, width, 6);
    const swatch = await createBoundSwatch(
      context,
      info,
      collectionInfo,
      mode?.id ?? collectionInfo.defaultModeId,
      width,
      56,
      4
    );
    cell.appendChild(swatch);
    stretch(swatch);
    const value = mode ? info.valuesByMode[mode.id] : void 0;
    const name = await createText({
      characters: leafName(info.name),
      font: FONTS.medium,
      size: 10,
      width
    });
    cell.appendChild(name);
    stretch(name);
    const hex = await createText({
      characters: value?.color ? formatHex(value.color) : "Unresolved",
      size: 10,
      color: COLORS.muted,
      width
    });
    cell.appendChild(hex);
    stretch(hex);
    if (value?.aliasName) {
      const alias = await createText({
        characters: formatAlias(value.aliasName),
        size: 9,
        color: COLORS.faint,
        width
      });
      cell.appendChild(alias);
      stretch(alias);
    }
    return cell;
  }
  async function createPaletteGroup(context, variables, collectionInfo) {
    const sorted = [...variables].sort(shadeSort);
    const columns = Math.min(sorted.length, 10);
    const gap = 8;
    const cellWidth = Math.floor((INNER_WIDTH - gap * (columns - 1)) / columns);
    const group = createAutoFrame("Palette", "HORIZONTAL");
    group.itemSpacing = gap;
    group.layoutWrap = "WRAP";
    group.counterAxisSpacing = 16;
    lockWidthHugHeight(group, INNER_WIDTH);
    for (const variable of sorted) {
      group.appendChild(await createPaletteCell(context, variable, collectionInfo, cellWidth));
    }
    return group;
  }
  async function createSemanticColorRow(context, info, collectionInfo) {
    const modes = selectedModes(context, collectionInfo);
    const row = createRow(info.name, INNER_WIDTH);
    const primary = modes[0];
    const value = primary ? info.valuesByMode[primary.id] : void 0;
    if (modes.length <= 1) {
      row.appendChild(
        await createBoundSwatch(
          context,
          info,
          collectionInfo,
          primary?.id ?? collectionInfo.defaultModeId,
          SWATCH_WIDTH,
          SWATCH_HEIGHT,
          6
        )
      );
    } else {
      const swatches = createAutoFrame("Modes", "HORIZONTAL");
      swatches.itemSpacing = 8;
      swatches.counterAxisAlignItems = "CENTER";
      for (const mode of modes) {
        const column = createAutoFrame(mode.name, "VERTICAL");
        column.itemSpacing = 4;
        column.counterAxisAlignItems = "CENTER";
        column.appendChild(await createBoundSwatch(context, info, collectionInfo, mode.id, 72, 36, 6));
        column.appendChild(
          await createText({
            characters: mode.name,
            size: 10,
            color: COLORS.faint
          })
        );
        swatches.appendChild(column);
      }
      row.appendChild(swatches);
    }
    row.appendChild(
      await createText({
        characters: value?.color ? formatHex(value.color) : "Unresolved",
        font: FONTS.medium,
        size: 12,
        color: COLORS.accent,
        width: HEX_WIDTH
      })
    );
    const name = await createText({
      characters: info.name,
      font: FONTS.medium,
      size: 12,
      width: NAME_WIDTH
    });
    row.appendChild(name);
    const alias = await createText({
      characters: value?.aliasName ? formatAlias(value.aliasName) : "",
      size: 12,
      color: COLORS.muted,
      width: 280
    });
    row.appendChild(alias);
    grow(alias);
    return row;
  }
  async function createColorGroup(context, variables, collectionInfo) {
    if (looksLikePalette(variables) && selectedModes(context, collectionInfo).length <= 1) {
      return createPaletteGroup(context, variables, collectionInfo);
    }
    const group = createStack("Color tokens", INNER_WIDTH, ROW_GAP);
    for (const variable of variables) {
      const row = await createSemanticColorRow(context, variable, collectionInfo);
      group.appendChild(row);
      stretch(row);
    }
    return group;
  }
  async function createPaletteColumns(context, columns, collectionInfo) {
    const wrap = createAutoFrame("Palettes", "HORIZONTAL");
    wrap.itemSpacing = 16;
    wrap.layoutWrap = "WRAP";
    wrap.counterAxisSpacing = 24;
    lockWidthHugHeight(wrap, INNER_WIDTH);
    const columnWidth = 80;
    for (const column of columns) {
      const frame = createStack(column.title, columnWidth, 8);
      const title = await createText({
        characters: column.title,
        font: FONTS.medium,
        size: 12,
        color: COLORS.muted,
        width: columnWidth
      });
      frame.appendChild(title);
      stretch(title);
      const sorted = [...column.variables].sort(shadeSort);
      for (const variable of sorted) {
        const cell = await createPaletteCell(context, variable, collectionInfo, columnWidth);
        frame.appendChild(cell);
        stretch(cell);
      }
      wrap.appendChild(frame);
    }
    return wrap;
  }
  function paletteTitle(name) {
    const parts = splitName(name);
    return parts[parts.length - 1] ?? name;
  }
  function isPaletteFamily(variables) {
    return looksLikePalette(variables);
  }

  // src/generate/templates/typography.ts
  function specimenCopy(style) {
    const name = style.name.toLowerCase();
    if (/(display|hero|headline)/.test(name)) return "Design systems, documented";
    if (/(title|heading|h[1-6])/.test(name)) return "Section heading";
    if (/(caption|label|overline|eyebrow|meta)/.test(name)) return "Supporting label";
    if (/(code|mono)/.test(name)) return "token.name = value";
    if (style.fontSize >= 28) return "Design systems, documented";
    if (style.fontSize >= 20) return "Section heading";
    if (style.fontSize <= 12) return "Supporting label for dense interface text";
    return "The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs.";
  }
  async function createTypographySpecimen(context, info) {
    const style = context.styles.get(info.id);
    const card = createAutoFrame(info.name, "VERTICAL");
    card.itemSpacing = 16;
    card.paddingTop = 24;
    card.paddingBottom = 20;
    card.paddingLeft = 24;
    card.paddingRight = 24;
    applyCardChrome(card);
    lockWidthHugHeight(card, INNER_WIDTH);
    const specimen = figma.createText();
    specimen.name = "Specimen";
    const font = await loadFont({ family: info.fontFamily, style: info.fontStyle });
    specimen.fontName = font;
    specimen.characters = specimenCopy(info);
    specimen.textAutoResize = "HEIGHT";
    specimen.resize(INNER_WIDTH - 48, specimen.height);
    specimen.fills = [{ type: "SOLID", color: { r: COLORS.ink.r, g: COLORS.ink.g, b: COLORS.ink.b } }];
    if (style && font.family === info.fontFamily) {
      await specimen.setTextStyleIdAsync(style.id);
      specimen.characters = specimenCopy(info);
    }
    card.appendChild(specimen);
    stretch(specimen);
    const details = [
      info.name,
      `${info.fontFamily} ${info.fontStyle}`,
      `${info.fontSize}px`,
      `Line height ${info.lineHeight}`,
      `Letter spacing ${info.letterSpacing}`
    ];
    if (info.textCase !== "Original") details.push(info.textCase);
    if (info.textDecoration !== "None") details.push(info.textDecoration);
    if (!style || font.family !== info.fontFamily) {
      details.push("Font unavailable; specimen uses a fallback");
    }
    const meta = createAutoFrame("Meta", "VERTICAL");
    meta.itemSpacing = 4;
    lockWidthHugHeight(meta, INNER_WIDTH - 48);
    const styleName = await createText({
      name: "Style name",
      characters: leafName(info.name),
      font: FONTS.medium,
      size: 13,
      width: INNER_WIDTH - 48
    });
    meta.appendChild(styleName);
    stretch(styleName);
    const detailText = await createText({
      name: "Details",
      characters: details.join("   \xB7   "),
      size: 12,
      color: COLORS.muted,
      width: INNER_WIDTH - 48
    });
    meta.appendChild(detailText);
    stretch(detailText);
    card.appendChild(meta);
    stretch(meta);
    return card;
  }

  // src/generate/templates/spacing.ts
  var MAX_BAR = 480;
  var NAME_WIDTH2 = 220;
  var REM_WIDTH = 72;
  var PX_WIDTH = 64;
  var ROW_GAP2 = 8;
  function barWidth(value, maxValue) {
    if (value === void 0 || Number.isNaN(value)) return 2;
    const absolute = Math.abs(value);
    if (maxValue <= MAX_BAR) return Math.max(2, absolute);
    return Math.max(2, Math.round(absolute / maxValue * MAX_BAR));
  }
  function spacingMax(variables, collectionInfo, context) {
    const modes = selectedModes(context, collectionInfo);
    let max = 0;
    for (const variable of variables) {
      for (const mode of modes) {
        const value = variable.valuesByMode[mode.id]?.number;
        if (value !== void 0) max = Math.max(max, Math.abs(value));
      }
    }
    return max;
  }
  async function createSpacingRow(context, info, collectionInfo, maxValue) {
    const variable = context.variables.get(info.id);
    const collection = context.collections.get(info.collectionId);
    const modes = selectedModes(context, collectionInfo);
    const row = createStack(info.name, INNER_WIDTH, 6);
    for (const mode of modes) {
      const value = info.valuesByMode[mode.id];
      const line = createAutoFrame(mode.name, "HORIZONTAL");
      line.itemSpacing = 16;
      line.counterAxisAlignItems = "CENTER";
      if (collection) applyMode(line, collection, mode.id);
      line.appendChild(
        await createText({
          characters: modes.length > 1 ? `${info.name}  \xB7  ${mode.name}` : info.name,
          size: 12,
          color: COLORS.muted,
          width: NAME_WIDTH2
        })
      );
      const numeric = value?.number;
      line.appendChild(
        await createText({
          characters: numeric === void 0 ? "\u2014" : formatRem(numeric),
          size: 12,
          color: COLORS.ink,
          width: REM_WIDTH
        })
      );
      line.appendChild(
        await createText({
          characters: numeric === void 0 ? "\u2014" : formatPx(numeric),
          size: 12,
          color: COLORS.faint,
          width: PX_WIDTH
        })
      );
      const bar = createRect("Bar", barWidth(numeric, maxValue), 10, COLORS.accent);
      bar.cornerRadius = 2;
      if (variable && numeric !== void 0 && maxValue <= MAX_BAR && numeric > 0) {
        tryBind(bar, "width", variable);
      }
      line.appendChild(bar);
      if (value?.aliasName) {
        line.appendChild(
          await createText({
            characters: formatAlias(value.aliasName),
            size: 11,
            color: COLORS.faint
          })
        );
      }
      row.appendChild(line);
      stretch(line);
    }
    return row;
  }
  async function createSpacingGroup(context, variables, collectionInfo) {
    const stack = createStack("Spacing tokens", INNER_WIDTH, ROW_GAP2);
    const sorted = [...variables].sort((left, right) => {
      const leftValue = left.valuesByMode[collectionInfo.defaultModeId]?.number ?? 0;
      const rightValue = right.valuesByMode[collectionInfo.defaultModeId]?.number ?? 0;
      return leftValue - rightValue;
    });
    const maxValue = spacingMax(sorted, collectionInfo, context);
    for (const variable of sorted) {
      const row = await createSpacingRow(context, variable, collectionInfo, maxValue);
      stack.appendChild(row);
      stretch(row);
    }
    return stack;
  }

  // src/generate/templates/radius.ts
  var PREVIEW = 40;
  var VALUE_WIDTH = 88;
  function radiusLabel(value) {
    if (value === void 0) return "\u2014";
    if (value >= 999) return formatPx(value);
    return formatRem(value);
  }
  async function createRadiusRow(context, info, collectionInfo) {
    const variable = context.variables.get(info.id);
    const collection = context.collections.get(info.collectionId);
    const modes = selectedModes(context, collectionInfo);
    const stack = createStack(info.name, INNER_WIDTH, ROW_GAP);
    for (const mode of modes) {
      const value = info.valuesByMode[mode.id];
      const row = createRow(`${info.name} ${mode.name}`, INNER_WIDTH);
      if (collection) applyMode(row, collection, mode.id);
      const shape = createRect("Radius", PREVIEW, PREVIEW, COLORS.accent);
      const radius = Math.max(0, value?.number ?? 0);
      shape.cornerRadius = radius;
      if (variable) tryBind(shape, "cornerRadius", variable);
      row.appendChild(shape);
      row.appendChild(
        await createText({
          characters: radiusLabel(value?.number),
          font: FONTS.medium,
          size: 12,
          color: COLORS.accent,
          width: VALUE_WIDTH
        })
      );
      const name = await createText({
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
  async function createRadiusGroup(context, variables, collectionInfo) {
    const group = createStack("Radius tokens", INNER_WIDTH, ROW_GAP);
    const sorted = [...variables].sort((left, right) => {
      const leftValue = left.valuesByMode[collectionInfo.defaultModeId]?.number ?? 0;
      const rightValue = right.valuesByMode[collectionInfo.defaultModeId]?.number ?? 0;
      return leftValue - rightValue;
    });
    for (const variable of sorted) {
      const row = await createRadiusRow(context, variable, collectionInfo);
      group.appendChild(row);
      stretch(row);
    }
    return group;
  }

  // src/generate/templates/fontsize.ts
  var REM_WIDTH2 = 64;
  var ALIAS_WIDTH = 132;
  var PX_WIDTH2 = 48;
  async function createFontSizeCard(context, info, collectionInfo, width) {
    const variable = context.variables.get(info.id);
    const collection = context.collections.get(info.collectionId);
    const modes = selectedModes(context, collectionInfo);
    const mode = modes[0];
    const value = mode ? info.valuesByMode[mode.id] : void 0;
    const size = Math.max(10, value?.number ?? 16);
    const card = createAutoFrame(info.name, "VERTICAL");
    card.itemSpacing = 16;
    card.paddingTop = 20;
    card.paddingBottom = 16;
    card.paddingLeft = 20;
    card.paddingRight = 20;
    applyCardChrome(card);
    lockWidthHugHeight(card, width);
    if (collection && mode) applyMode(card, collection, mode.id);
    const specimen = figma.createText();
    specimen.name = "Aa";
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
    card.appendChild(specimen);
    const meta = createAutoFrame("Meta", "HORIZONTAL");
    meta.itemSpacing = 16;
    meta.counterAxisAlignItems = "CENTER";
    lockWidthHugHeight(meta, width - 40);
    const name = await createText({
      characters: info.name,
      font: FONTS.medium,
      size: 12,
      width: 120
    });
    meta.appendChild(name);
    grow(name);
    meta.appendChild(
      await createText({
        characters: value?.number === void 0 ? "\u2014" : formatRem(value.number),
        size: 12,
        color: COLORS.accent,
        width: REM_WIDTH2
      })
    );
    meta.appendChild(
      await createText({
        characters: value?.aliasName ? formatAlias(value.aliasName) : value?.number === void 0 ? "\u2014" : formatRem(value.number),
        font: FONTS.medium,
        size: 12,
        width: ALIAS_WIDTH
      })
    );
    meta.appendChild(
      await createText({
        characters: value?.number === void 0 ? "\u2014" : formatPx(value.number),
        size: 12,
        color: COLORS.faint,
        width: PX_WIDTH2
      })
    );
    card.appendChild(meta);
    stretch(meta);
    if (modes.length > 1) {
      for (const extra of modes.slice(1)) {
        const extraValue = info.valuesByMode[extra.id];
        const line = await createText({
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
    const stack = createAutoFrame(info.name, "VERTICAL");
    stack.itemSpacing = ITEM_GAP;
    for (const mode of modes) {
      const value = info.valuesByMode[mode.id];
      const row = createRow(`${info.name} ${mode.name}`, INNER_WIDTH);
      if (collection) applyMode(row, collection, mode.id);
      const chip = createRect("Opacity", 72, 28, COLORS.accent);
      chip.cornerRadius = 6;
      chip.opacity = opacityAmount(value?.number);
      if (variable) tryBind(chip, "opacity", variable);
      row.appendChild(chip);
      row.appendChild(
        await createText({
          characters: value?.display ?? "Unresolved",
          font: FONTS.medium,
          size: 12,
          color: COLORS.accent,
          width: 88
        })
      );
      const name = await createText({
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
    const card = createAutoFrame(info.name, "VERTICAL");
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
        characters: info.name,
        font: FONTS.medium,
        size: 12,
        width: 288
      })
    );
    for (const mode of modes) {
      const value = info.valuesByMode[mode.id];
      const block = createAutoFrame(mode.name, "VERTICAL");
      block.itemSpacing = 6;
      if (collection) applyMode(block, collection, mode.id);
      if (modes.length > 1) {
        block.appendChild(
          await createText({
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
            characters: value?.boolean ? "True" : "False",
            font: FONTS.medium,
            size: 12,
            color: value?.boolean ? COLORS.surface : COLORS.ink
          })
        );
        block.appendChild(pill);
      } else if (kind === "string" && value?.string) {
        const sample = await createText({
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
        block.appendChild(sample);
      } else {
        block.appendChild(
          await createText({
            characters: value?.number !== void 0 ? formatNumber(value.number) : value?.display ?? "Unresolved",
            font: FONTS.medium,
            size: kind === "typography-number" || kind === "number" ? 20 : 14
          })
        );
      }
      if (value?.aliasName) {
        block.appendChild(
          await createText({
            characters: formatAlias(value.aliasName),
            size: 11,
            color: COLORS.faint
          })
        );
      }
      if (info.description && modes.length === 1) {
        block.appendChild(
          await createText({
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
    const stack = createAutoFrame(info.name, "VERTICAL");
    stack.itemSpacing = 6;
    for (const mode of modes) {
      const value = info.valuesByMode[mode.id];
      const row = createRow(`${info.name} ${mode.name}`, INNER_WIDTH);
      if (collection) applyMode(row, collection, mode.id);
      const name = await createText({
        characters: modes.length > 1 ? `${info.name}  \xB7  ${mode.name}` : info.name,
        font: FONTS.medium,
        size: 12,
        width: 360
      });
      row.appendChild(name);
      grow(name);
      row.appendChild(
        await createText({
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
    const group = createAutoFrame("Float tokens", "VERTICAL");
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
    const group = createAutoFrame("Opacity tokens", "VERTICAL");
    group.itemSpacing = ITEM_GAP;
    for (const variable of variables) {
      group.appendChild(await createOpacityRow(context, variable, collectionInfo));
    }
    return group;
  }

  // src/generate/templates/swatches.ts
  var SWATCH_WIDTH2 = 160;
  var SWATCH_HEIGHT2 = 156;
  var SWATCH_GAP = 8;
  var COPY_WIDTH = 240;
  var DESCRIPTION_PLACEHOLDER = "Add a description for this color.";
  function shadeSort2(a, b) {
    return compareLabels(leafName(a.name), leafName(b.name));
  }
  function familyKey(name) {
    return name.replace(/[\s_-]*dark$/i, "").replace(/dark$/i, "").trim().toLowerCase();
  }
  function isDarkName(name) {
    return /dark$/i.test(name.trim());
  }
  function displayTitle(name) {
    const trimmed = name.trim();
    if (!trimmed) return trimmed;
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }
  function colorLeaves(node) {
    return collectTreeItems(node).filter((item) => item.resolvedType === "COLOR").sort(shadeSort2);
  }
  function directColors(node) {
    return node.items.filter((item) => item.resolvedType === "COLOR").sort(shadeSort2);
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
    copy.resize(COPY_WIDTH, 1);
    copy.counterAxisSizingMode = "FIXED";
    copy.primaryAxisSizingMode = "AUTO";
    copy.appendChild(
      await createText({
        characters: title,
        font: FONTS.semibold,
        size: 16,
        width: COPY_WIDTH
      })
    );
    copy.appendChild(
      await createText({
        name: "Description",
        characters: DESCRIPTION_PLACEHOLDER,
        size: 12,
        color: COLORS.muted,
        lineHeight: 18,
        width: COPY_WIDTH
      })
    );
    return copy;
  }
  async function createSwatchCard(context, info, modeId, label) {
    const variable = context.variables.get(info.id);
    const collection = context.collections.get(info.collectionId);
    const color = info.valuesByMode[modeId]?.color ?? { r: 0.85, g: 0.85, b: 0.85, a: 1 };
    const card = createAutoFrame(info.name, "VERTICAL");
    card.itemSpacing = 8;
    const swatch = figma.createFrame();
    swatch.name = "Swatch";
    swatch.resize(SWATCH_WIDTH2, SWATCH_HEIGHT2);
    swatch.cornerRadius = 6;
    swatch.clipsContent = true;
    swatch.strokes = [{ type: "SOLID", color: { r: 0, g: 0, b: 0 }, opacity: 0.08 }];
    swatch.strokeWeight = 1;
    swatch.strokeAlign = "INSIDE";
    setFill(swatch, color);
    if (collection) applyMode(swatch, collection, modeId);
    if (variable) bindFill(swatch, variable, color);
    card.appendChild(swatch);
    card.appendChild(
      await createText({
        characters: label,
        font: FONTS.medium,
        size: 12
      })
    );
    card.appendChild(
      await createText({
        characters: modeHex(info, modeId),
        size: 11,
        color: COLORS.faint
      })
    );
    return card;
  }
  async function createEmptyCard(label) {
    const card = createAutoFrame("Empty", "VERTICAL");
    card.itemSpacing = 8;
    const swatch = figma.createFrame();
    swatch.name = "Swatch";
    swatch.resize(SWATCH_WIDTH2, SWATCH_HEIGHT2);
    swatch.cornerRadius = 6;
    swatch.fills = [];
    swatch.strokes = [{ type: "SOLID", color: { r: 0, g: 0, b: 0 }, opacity: 0.06 }];
    swatch.strokeWeight = 1;
    swatch.strokeAlign = "INSIDE";
    card.appendChild(swatch);
    card.appendChild(
      await createText({
        characters: label,
        font: FONTS.medium,
        size: 12,
        color: COLORS.faint
      })
    );
    return card;
  }
  async function createScaleRow(context, title, variables, steps, modeId) {
    const byStep = new Map(variables.map((variable) => [leafName(variable.name), variable]));
    const row = createAutoFrame(title, "HORIZONTAL");
    row.itemSpacing = 32;
    row.counterAxisAlignItems = "MIN";
    row.appendChild(await createCopy(title));
    const swatches = createAutoFrame("Swatches", "HORIZONTAL");
    swatches.itemSpacing = SWATCH_GAP;
    for (const step of steps) {
      const variable = byStep.get(step);
      swatches.appendChild(
        variable ? await createSwatchCard(context, variable, modeId, step) : await createEmptyCard(step)
      );
    }
    row.appendChild(swatches);
    return row;
  }
  async function createLooseSwatches(context, title, variables, collection) {
    const modes = selectedModes(context, collection);
    const family = createAutoFrame(title, "VERTICAL");
    family.itemSpacing = 28;
    for (const mode of modes) {
      const rowTitle2 = modes.length > 1 ? `${displayTitle(title)} (${mode.name.toLowerCase()} mode)` : displayTitle(title);
      const row = createAutoFrame(rowTitle2, "HORIZONTAL");
      row.itemSpacing = 32;
      row.counterAxisAlignItems = "MIN";
      row.appendChild(await createCopy(rowTitle2));
      const swatches = createAutoFrame("Swatches", "HORIZONTAL");
      swatches.itemSpacing = SWATCH_GAP;
      swatches.layoutWrap = "WRAP";
      swatches.counterAxisSpacing = 16;
      for (const variable of variables) {
        swatches.appendChild(await createSwatchCard(context, variable, mode.id, leafName(variable.name)));
      }
      row.appendChild(swatches);
      family.appendChild(row);
    }
    return family;
  }
  function rowTitle(familyTitle, rowLabel, familyNodeCount, modeCount) {
    const family = displayTitle(familyTitle);
    if (familyNodeCount > 1) {
      return isDarkName(rowLabel) ? `${family} (dark mode)` : `${family} (light mode)`;
    }
    if (modeCount > 1) return `${family} (${rowLabel.toLowerCase()} mode)`;
    return family;
  }
  async function createFamilyBlock(context, title, rows, familyNodeCount, modeCount) {
    const family = createAutoFrame(title, "VERTICAL");
    family.itemSpacing = 28;
    const steps = [...new Set(rows.flatMap((row) => row.variables.map((variable) => leafName(variable.name))))].sort(
      compareLabels
    );
    for (const row of rows) {
      family.appendChild(
        await createScaleRow(
          context,
          rowTitle(title, row.label, familyNodeCount, modeCount),
          row.variables,
          steps,
          row.modeId
        )
      );
    }
    return family;
  }
  function pairFamilies(nodes) {
    const families = [];
    const used = /* @__PURE__ */ new Set();
    for (const child of nodes) {
      if (used.has(child.path) || !isScaleFamily(child)) continue;
      const darkSibling = nodes.find(
        (entry) => entry.path !== child.path && isScaleFamily(entry) && familyKey(entry.name) === familyKey(child.name) && isDarkName(entry.name)
      );
      if (!isDarkName(child.name) && darkSibling) {
        families.push({ title: familyKey(child.name) || child.name, nodes: [child, darkSibling] });
        used.add(child.path);
        used.add(darkSibling.path);
        continue;
      }
      if (isDarkName(child.name) && nodes.some((entry) => familyKey(entry.name) === familyKey(child.name) && !isDarkName(entry.name))) {
        continue;
      }
      families.push({ title: child.name, nodes: [child] });
      used.add(child.path);
    }
    return families;
  }
  function collectFamilies(node, families, leftovers) {
    const paired = pairFamilies(node.children);
    const consumed = new Set(paired.flatMap((family) => family.nodes.map((entry) => entry.path)));
    families.push(...paired);
    if (node.items.length > 0) {
      const items = node.items.filter((item) => item.resolvedType === "COLOR").sort(shadeSort2);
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
  async function createSwatchSheet(context, variables, collection) {
    const sheet = createAutoFrame(`${collection.name} swatches`, "VERTICAL");
    sheet.itemSpacing = 36;
    const tree = buildTree(variables.filter((variable) => variable.resolvedType === "COLOR"));
    const modes = selectedModes(context, collection);
    const families = [];
    const leftovers = [];
    collectFamilies(tree, families, leftovers);
    families.sort((left, right) => compareLabels(left.title, right.title));
    for (const family of families) {
      const rows = [];
      for (const node of family.nodes) {
        const leaves = familyColors(node);
        if (leaves.length === 0) continue;
        if (family.nodes.length === 1 && modes.length > 1) {
          for (const mode of modes) {
            rows.push({
              label: mode.name,
              variables: leaves,
              collection,
              modeId: mode.id
            });
          }
        } else {
          rows.push({
            label: displayTitle(node.name || family.title),
            variables: leaves,
            collection,
            modeId: modes[0]?.id ?? collection.defaultModeId
          });
        }
      }
      if (rows.length === 0) continue;
      sheet.appendChild(await createFamilyBlock(context, family.title, rows, family.nodes.length, modes.length));
    }
    if (leftovers.length > 0) {
      sheet.appendChild(await createLooseSwatches(context, families.length > 0 ? "Other colors" : collection.name, leftovers, collection));
    }
    return sheet;
  }

  // src/generate/document.ts
  async function createSectionHeader(title, subtitle) {
    const header = createAutoFrame(title, "VERTICAL");
    header.itemSpacing = 6;
    header.appendChild(
      await createText({
        characters: title,
        font: FONTS.semibold,
        size: 22
      })
    );
    if (subtitle) {
      header.appendChild(
        await createText({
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
      characters: title,
      font: FONTS.medium,
      size: depth <= 1 ? 14 : 12,
      color: depth <= 1 ? COLORS.ink : COLORS.muted
    });
  }
  async function createTypeLabel(title) {
    return createText({
      characters: title,
      font: FONTS.medium,
      size: 11,
      color: COLORS.faint
    });
  }
  function colorItems(node) {
    return collectTreeItems(node).filter((item) => item.resolvedType === "COLOR");
  }
  function isColorOnly(node) {
    const items = collectTreeItems(node);
    return items.length > 0 && items.every((item) => item.resolvedType === "COLOR");
  }
  async function renderVariableItems(context, items, collection) {
    const buckets = /* @__PURE__ */ new Map();
    for (const item of items) {
      const kind = visualizationFor(context, item.id, item.inferredKind);
      const list = buckets.get(kind) ?? [];
      list.push(item);
      buckets.set(kind, list);
    }
    const nodes = [];
    async function addLabeled(title, node) {
      const wrap = createAutoFrame(title, "VERTICAL");
      wrap.itemSpacing = 8;
      lockWidthHugHeight(wrap, INNER_WIDTH);
      const label = await createTypeLabel(title);
      wrap.appendChild(label);
      stretch(label);
      wrap.appendChild(node);
      stretch(node);
      nodes.push(wrap);
    }
    const colors = buckets.get("color");
    if (colors?.length) await addLabeled("Colors", await createColorGroup(context, colors, collection));
    const radii = buckets.get("radius");
    if (radii?.length) await addLabeled("Radius", await createRadiusGroup(context, radii, collection));
    const spacing = buckets.get("spacing");
    if (spacing?.length) await addLabeled("Spacing", await createSpacingGroup(context, spacing, collection));
    const fontSizes = buckets.get("font-size");
    if (fontSizes?.length) await addLabeled("Font size", await createFontSizeGroup(context, fontSizes, collection));
    const opacities = buckets.get("opacity");
    if (opacities?.length) await addLabeled("Opacity", await createOpacityGroup(context, opacities, collection));
    const floats = [...buckets.get("typography-number") ?? [], ...buckets.get("number") ?? []];
    if (floats.length) await addLabeled("Floats", await createFloatGroup(context, floats, collection));
    for (const kind of ["string", "boolean", "text"]) {
      const group = buckets.get(kind);
      if (!group?.length) continue;
      const cards = [];
      for (const item of group) {
        cards.push(await createValueCard(context, item, collection, kind === "text" ? "string" : kind));
      }
      await addLabeled(kind === "boolean" ? "Booleans" : kind === "string" ? "Strings" : "Values", await createCardGrid(cards, `${kind} tokens`));
    }
    return nodes;
  }
  async function renderVariableTree(context, node, collection, depth) {
    const frame = createAutoFrame(node.path || collection.name, "VERTICAL");
    frame.itemSpacing = depth === 0 ? GROUP_GAP : 16;
    lockWidthHugHeight(frame, INNER_WIDTH);
    if (node.name) {
      const header = await createGroupHeader(node.name, depth);
      frame.appendChild(header);
      stretch(header);
    }
    const paletteChildren = node.children.filter(
      (child) => isColorOnly(child) && isPaletteFamily(colorItems(child))
    );
    const usePaletteColumns = paletteChildren.length >= 2;
    if (usePaletteColumns) {
      const palettes = await createPaletteColumns(
        context,
        paletteChildren.map((child) => ({
          title: paletteTitle(child.path || child.name),
          variables: colorItems(child)
        })),
        collection
      );
      frame.appendChild(palettes);
      stretch(palettes);
    }
    if (node.items.length > 0) {
      const rendered = await renderVariableItems(context, node.items, collection);
      for (const child of rendered) {
        frame.appendChild(child);
        stretch(child);
      }
    }
    for (const child of node.children) {
      if (usePaletteColumns && paletteChildren.includes(child)) continue;
      const subtree = await renderVariableTree(context, child, collection, depth + 1);
      frame.appendChild(subtree);
      stretch(subtree);
    }
    return frame;
  }
  async function renderStyleTree(context, node) {
    const frame = createAutoFrame(node.path || "Text styles", "VERTICAL");
    frame.itemSpacing = 16;
    lockWidthHugHeight(frame, INNER_WIDTH);
    if (node.name) {
      const header = await createGroupHeader(node.name, 1);
      frame.appendChild(header);
      stretch(header);
    }
    for (const style of node.items) {
      const specimen = await createTypographySpecimen(context, style);
      frame.appendChild(specimen);
      stretch(specimen);
    }
    for (const child of node.children) {
      const subtree = await renderStyleTree(context, child);
      frame.appendChild(subtree);
      stretch(subtree);
    }
    return frame;
  }
  async function buildDocumentation(root, context, onProgress) {
    await loadChromeFonts();
    const swatchMode = (context.request.outputMode ?? "documentation") === "swatches";
    root.name = swatchMode ? "Color Swatches" : "Design System Documentation";
    root.layoutMode = "VERTICAL";
    root.paddingTop = swatchMode ? 48 : PAGE_PADDING;
    root.paddingBottom = swatchMode ? 48 : PAGE_PADDING;
    root.paddingLeft = swatchMode ? 48 : PAGE_PADDING;
    root.paddingRight = swatchMode ? 48 : PAGE_PADDING;
    root.itemSpacing = swatchMode ? 40 : SECTION_GAP;
    root.clipsContent = false;
    setFill(root, swatchMode ? COLORS.surface : COLORS.canvas);
    if (swatchMode) {
      root.primaryAxisSizingMode = "AUTO";
      root.counterAxisSizingMode = "AUTO";
    } else {
      lockWidthHugHeight(root, CONTENT_WIDTH);
    }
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
          characters: "Design System",
          font: FONTS.bold,
          size: 32
        })
      );
      header.appendChild(
        await createText({
          characters: context.catalog.fileName,
          size: 14,
          color: COLORS.muted
        })
      );
      header.appendChild(
        await createText({
          characters: `${selectedVariables.length} variables  \xB7  ${selectedStyles.length} text styles`,
          size: 12,
          color: COLORS.faint
        })
      );
      root.appendChild(header);
      stretch(header);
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
      const section = createAutoFrame(collection.name, "VERTICAL");
      section.itemSpacing = swatchMode ? 28 : GROUP_GAP;
      if (!swatchMode) lockWidthHugHeight(section, INNER_WIDTH);
      if (!swatchMode || selectedCollections.length > 1) {
        section.appendChild(
          await createSectionHeader(
            collection.name,
            !swatchMode && collection.modes.length > 1 ? `Modes: ${collection.modes.filter(
              (mode) => (context.request.modeIdsByCollection[collection.id] ?? collection.modes.map((entry) => entry.id)).includes(
                mode.id
              )
            ).map((mode) => mode.name).join(", ")}` : void 0
          )
        );
      }
      const tree = swatchMode ? await createSwatchSheet(context, variables, collection) : await renderVariableTree(context, buildTree(variables), collection, 0);
      section.appendChild(tree);
      if (!swatchMode) stretch(tree);
      root.appendChild(section);
      if (!swatchMode) stretch(section);
    }
    if (!swatchMode && selectedStyles.length > 0) {
      onProgress(`Documenting text styles \xB7 ${selectedStyles.length}`);
      const section = createAutoFrame("Text styles", "VERTICAL");
      section.itemSpacing = GROUP_GAP;
      lockWidthHugHeight(section, INNER_WIDTH);
      section.appendChild(await createSectionHeader("Typography"));
      const tree = await renderStyleTree(context, buildTree(selectedStyles));
      section.appendChild(tree);
      stretch(tree);
      root.appendChild(section);
      stretch(section);
    }
  }

  // src/generate/refresh.ts
  async function findExistingRoot() {
    const storedId = figma.root.getPluginData(ROOT_ID_KEY);
    if (storedId) {
      const node = await figma.getNodeByIdAsync(storedId);
      if (node && node.type === "FRAME" && !node.removed) {
        return node;
      }
    }
    const match = figma.currentPage.findOne(
      (node) => node.type === "FRAME" && node.getPluginData(PLUGIN_DATA_KEY) === ROOT_MARKER
    );
    return match && match.type === "FRAME" ? match : null;
  }
  function stampRoot(root) {
    root.setPluginData(PLUGIN_DATA_KEY, ROOT_MARKER);
    figma.root.setPluginData(ROOT_ID_KEY, root.id);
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
  function clearChildren(node) {
    for (const child of [...node.children]) {
      child.remove();
    }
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
    const existing = await findExistingRoot();
    const catalog = await collectCatalog(Boolean(existing));
    figma.ui.postMessage({ type: "catalog", catalog });
  }
  async function generate(payload) {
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
    const existing = await findExistingRoot();
    const catalog = await collectCatalog(Boolean(existing));
    const live = await loadLiveMaps(catalog);
    const context = {
      request: payload,
      catalog,
      ...live
    };
    const refreshed = Boolean(existing);
    const root = existing ?? figma.createFrame();
    if (!existing) {
      figma.currentPage.appendChild(root);
      placeNewRoot(root);
    } else {
      clearChildren(root);
    }
    await buildDocumentation(root, context, (message) => {
      figma.ui.postMessage({ type: "progress", message });
    });
    stampRoot(root);
    const parent = root.parent;
    if (parent && parent.type === "PAGE" && parent.id !== figma.currentPage.id) {
      await figma.setCurrentPageAsync(parent);
    }
    figma.currentPage.selection = [root];
    figma.viewport.scrollAndZoomIntoView([root]);
    const swatches = payload.outputMode === "swatches";
    figma.notify(
      swatches ? refreshed ? "Swatches refreshed" : "Swatches generated" : refreshed ? "Documentation refreshed" : "Documentation generated"
    );
    figma.ui.postMessage({ type: "done", refreshed });
    await sendCatalog();
  }
  figma.ui.onmessage = async (message) => {
    try {
      if (message.type === "ui-ready") {
        await sendCatalog();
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
