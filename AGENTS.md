# AlDente App

Follow the general coding guide. Commit local milestones on main. Do not publish.
Run npm ci and npm run check at the root. For host changes also run npm run check:php with the pinned Studio build installed in the PHP workbench.
The editor owns interaction and structural composition transforms. The DOM-free graph module owns document validation and graph rules. Studio owns history, persistence, execution controls and the shell. Never persist React Flow objects. Keep controls independent of sockets.
Keep execution, custom nodes and examples in the runtime and its consumers. Maintain the public @maduser/aldente-app exports and a single lockfile.
