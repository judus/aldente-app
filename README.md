# AlDente App

`@maduser/aldente-app` supplies the React 19 editor, the shared document model and Studio. Execution belongs to [aldente-ts](https://github.com/judus/aldente-ts) or [aldente-php](https://github.com/judus/aldente-php).

| Entry point                         | Responsibility                                                  |
| ----------------------------------- | --------------------------------------------------------------- |
| [editor](packages/editor/README.md) | Controlled React canvas, interaction, layout, ports and cables  |
| [graph](packages/graph/README.md)   | DOM-free documents, validation, types and composition expansion |
| [studio](packages/studio/README.md) | Workflow tabs, history, storage, execution and node UI          |

```ts
import { Editor } from "@maduser/aldente-app/editor";
import "@maduser/aldente-app/editor.css";
import { graphEngine } from "@maduser/aldente-app/graph";
```

## Browser host

Pass a [BrowserHost](packages/studio/src/host/BrowserHost.ts) to `mountStudio(host)` once on a page with a single `#root`. The host supplies its catalog, local node compiler, rendering extensions, sample documents and run sessions. Studio owns IndexedDB persistence and the UI. Bundle the Studio entry with Vite, ES2022 and ES module workers. Importing the graph and composition entry points alone requires no DOM.

## Connected Studio

Provide a dedicated page containing a single `#root` with `data-aldente="/aldente"` and a `meta[name=csrf-token]` containing the session token. The backend sets `data-source-editor` and `data-workflow-keys` on the root only when those capabilities are enabled. Server authorization remains mandatory.

```ts
import { mountStudio } from "@maduser/aldente-app/studio";
await mountStudio();
```

Use a modern browser bundler with CSS imports and module workers. The Laravel package already renders this page and serves the precompiled assets. See [Studio API v1](API.md).

## Develop and release

Use Node 24, npm and Chrome. Run `npm ci` and `npm run check` at the repository root. The editor browser suite uses port 3412. Set `PW_CHANNEL=chromium` to use an installed Playwright Chromium.

`npm run build` writes the connected build into `packages/studio/dist/`. `npm pack` creates the npm archive with the public modules and this build. Include the hidden `.vite/` manifest when transporting the build directory. The release metadata records the package version and API revision. No PHP checkout is required to build.

To verify both repositories together, install the matching assets via `composer studio` in the sibling aldente-php checkout. Install the workbench dependencies there, then run `npm run check:php` here. This runs an isolated database, worker and browser test on port 8021.

## License

[MIT](LICENSE) © 2026 Julien Duseyau
