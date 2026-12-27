# Design System Documentation

Figma plugin that generates canvas documentation from local variables and text styles.

## Stack

- Runtime: Figma plugin sandbox + iframe UI (no Node engines pin)
- Language: TypeScript 5.9, target ES2020, strict, `noEmit`
- Bundler: esbuild 0.28, IIFE
- Lint: ESLint 9 + typescript-eslint + `@figma/eslint-plugin-figma-plugins`
- Types: `@figma/plugin-typings`
- Plugin API: `manifest.json` api `1.0.0`, `documentAccess: dynamic-page`, editor `figma`, network `none`
- UI window: 380×680, `themeColors: true` (`src/main.ts`)

## Directories

- `src/main.ts` — plugin entry: show UI, load catalog, generate, notify, zoom to result
- `src/data/` — collect local tokens, resolve values, tree/sort, infer float kinds
- `src/generate/` — canvas layout, bind variables, templates, place a new root
- `src/generate/templates/` — `color`, `presets`, `swatches`, `spacing`, `radius`, `fontsize`, `typography`, `other`, `meta`
- `src/ui/` — panel HTML/CSS/TS
- `src/shared/types.ts` — catalog, generate request, UI/plugin messages
- Root `code.js` and `ui.html` — built artifacts Figma loads; do not edit by hand

## Commands

```bash
npm install
npm run build       # bundle src/main.ts → code.js and inline UI → ui.html
npm run watch       # rebuild on change
npm run typecheck   # tsc plugin + UI configs
npm run lint        # eslint .
npm run lint:fix
```

No test script. After a build or watch rebuild, reload the plugin in Figma Desktop (`manifest.json`).

## Start here

- UI change: `src/ui/ui.html`, `src/ui/ui.css`, `src/ui/ui.ts`
- Token list / inference: `src/data/collect.ts`, `src/data/infer.ts`, `src/data/hierarchy.ts`
- Canvas output: `src/generate/document.ts` then the matching template
- Shared contracts: `src/shared/types.ts`
- Message flow: UI posts `ui-ready` / `generate` / `cancel`; plugin posts `catalog` / `component-selection` / `progress` / `error` / `done`

## Architecture

- Catalog is local only: local collections, local variables, local text styles. Skip remote library tokens.
- Three output modes: `documentation` (full spec sheet), `swatches` (128×128 scale cards with placeholder descriptions), and `props` (grid Prop / Type / Default table from the current canvas component selection). Props Type lists every available value as soft grey badges separated by `|`, such as variant options, `True | False`, or preferred instance-swap names. Default uses the same badge style. Swatches render the light mode only. Documentation and Swatches keep their own selection, including collection modes. Alpha swatches sit on a 10% checker image fill.
- Ambiguous floats (`inferredKind: 'ambiguous'`) use one radio group in the UI. The choice applies to every selected unknown float. Number is selected by default.
- Documentation presets (`text`, `background`, `border`, `interactive`) are optional radio cards with a lo-fi preview. Only one preset can be selected. Matching color tokens render rounded light/dark cards that hug their content; background tokens with `-hover` / `-secondary` siblings use the stacked state preview. Interactive groups selected color tokens by parent path, labels the card with that group path, and stacks every selected sibling, including `default`, using the token leaf names. The stacked swatches fill the preview.
- Collection mode pills sit under the collection row, hug their labels, wrap within the tree width, and align to the right.
- Generate always creates a new stamped root section (`src/generate/refresh.ts`) and leaves earlier documentation in place. Repeating cards and rows are sibling `Item` frames inside that section so Figma can select matching layers. New roots are placed to the right of existing page content.
- Success/failure uses `figma.notify()` (`error: true` on failure). After generate, `figma.viewport.scrollAndZoomIntoView()`.
- Sort token labels with `compareLabels` in `src/data/hierarchy.ts`. Do not rely on `localeCompare({ numeric: true })` in the Figma sandbox.
- Swatch families are detected from a node’s direct items, not all descendants.

## UI conventions

- Match sibling plugins in `../`: 12px padding, 8px gap, secondary surfaces, brand `#0c8ce9`, custom 16px checkboxes.
- Use Figma theme CSS variables already in `src/ui/ui.css`.
- Tree: collapsed by default; expand toggle; arrows / Space / Enter / Tab.
- Mode pills sit on the collection row and use the filled selected state.
- Prefer native Figma feedback over custom toasts.

## Conventions and gotchas

- Two TypeScript projects: `tsconfig.json` is the plugin sandbox (`src/**/*.ts` except `src/ui`); `tsconfig.ui.json` is the iframe (`src/ui` + `src/shared`, DOM libs).
- `npm run typecheck` must pass both configs. UI code cannot use Figma plugin APIs; plugin code cannot use DOM APIs.
- `esbuild.mjs` inlines `src/ui/ui.css` and bundled `src/ui/ui.ts` into `src/ui/ui.html` placeholders, then writes root `ui.html`.
- Watch rebuilds `code.js` continuously, but rebuilds UI only when `src/ui/` or `src/shared/` change. `src/ui/ui.ts` also imports `src/data/hierarchy.ts`, so hierarchy edits need a UI rebuild too.
- `.gitignore` ignores root `/code.js` and `/ui.html` only. `src/ui/ui.html` is source and must be committed. Built files must exist locally for Figma to run the plugin.
- ESLint ignores `code.js`, `ui.html`, `eslint.config.js`, and `esbuild.mjs`. Unused vars prefixed with `_` are allowed.
- Plugin has no network access. Keep generation fully local.
- After UI work: `npm run typecheck && npm run lint && npm run build`. Canvas output can only be verified in Figma Desktop.
