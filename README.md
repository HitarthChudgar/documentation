# Design System Documentation

A Figma plugin that turns the local variables and text styles in your file into canvas documentation.

Documentation is the full sheet: colors, spacing, radius, type, and the rest, with values bound back to the tokens they came from. Swatches is a compact color-scale sheet. Props builds a grid Prop, Type, Default table from the component you have selected. Type and Default use soft grey badges, and Type lists every available value separated by `|`. You can search, filter, and pick collections, groups, modes, or single tokens, then generate.

The built plugin files are already here, so you can import it as-is.

## Use it

1. In Figma, open **Plugins → Development → Import plugin from manifest…**
2. Choose `manifest.json` in this folder.
3. Run **Design System Documentation**.
4. Pick **Documentation**, **Swatches**, or **Props**. For Props, select a component on the canvas, then click **Generate**.

The plugin makes a section on the current page and zooms to it. Each generate adds a new section and leaves earlier ones in place. Repeating cards and rows sit as sibling frames so you can select matching layers and edit them together. Documentation and Swatches keep separate selections. Collections start collapsed. If a float’s purpose cannot be inferred, the plugin asks how to show every unknown float at once, with Number selected by default. Documentation can also pick one Text, Background, Border, or Interactive preset, which draws rounded light and dark preview cards for matching color tokens. Interactive groups selected colors by their token path and stacks every selected sibling, including default.

Only local collections, local variables, and local text styles show up in the list.

## Develop

```bash
npm install
npm run build
```

Reload the plugin in Figma after a build.

```bash
npm run watch
npm run typecheck
npm run lint
```

`watch` rebuilds as you edit.

## Source

Tokens come from the local variables and text styles in the open file.
