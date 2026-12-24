# AlDente Web

One npm package, `@maduser/aldente`. Use the editor in React 19, execute workflows with the TypeScript runtime or mount connected Studio on a dedicated page.

| Entry point                                         | Responsibility                                                          |
| --------------------------------------------------- | ----------------------------------------------------------------------- |
| [editor](packages/editor/README.md)                 | Controlled React canvas, interaction, layout, ports and cables          |
| [graph](packages/graph/README.md)                   | DOM-free documents, validation, types and composition expansion         |
| [studio](packages/studio/README.md)                 | Workflow tabs, history, storage, execution and node UI                  |
| [runtime](packages/runtime/README.md)               | TypeScript execution, validation, loop scheduling and 30 built-in nodes |
| [CV Review](examples/cv-studio/README.md)           | YAML input, document styling and in-browser PDF generation              |
| [North Atlantic](examples/north-atlantic/README.md) | Private npm workspace for the poster example                            |

```ts
import { Editor } from "@maduser/aldente/editor";
import "@maduser/aldente/editor.css";
import { graphEngine } from "@maduser/aldente/graph";
```

## Browser-only demo

Run `npm ci` and `npm start` for local development. `npm run bundle:demo` builds a private distribution of the static example, including the editor, local workflow storage, a browser worker and sample workflows. The public site consumes that archive independently of Laravel.

## Connected Studio

Provide a dedicated page containing a single `#root` with `data-aldente="/aldente"` and a `meta[name=csrf-token]` containing the session token. The backend sets `data-source-editor` and `data-workflow-keys` on the root only when those capabilities are enabled. Server authorization remains mandatory.

```ts
import { mountStudio } from "@maduser/aldente/studio";
await mountStudio();
```

Use a modern browser bundler with CSS imports and module workers. The Laravel package already renders this page and serves the precompiled assets. See [Studio API v1](API.md).

## Develop and release

Use Node 24, npm and Chrome. Run `npm ci` and `npm run check` at the repository root. Start the local poster example with `npm start`. The browser suites use ports 3411 and 3412. Set `PW_CHANNEL=chromium` to use an installed Playwright Chromium.

`npm run build` writes the connected build into `packages/studio/dist/`. `npm pack` creates the npm archive with the three public modules and this build. Include the hidden `.vite/` manifest when transporting the build directory. The release metadata records the package version and API revision. No PHP checkout is required to build.

To verify both repositories together, install the matching assets via `composer studio` in the sibling aldente-php checkout. Install the workbench dependencies there, then run `npm run check:php` here. This runs an isolated database, worker and browser test on port 8021.
