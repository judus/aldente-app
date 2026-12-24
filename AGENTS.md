# AlDente Web

Follow the general coding guide. Commit local milestones on main. Do not publish.
Run npm ci and npm run check at the root. For host changes also run npm run check:php with the pinned Studio build installed in the PHP workbench.
The editor owns interaction and structural composition transforms. The DOM-free graph module owns document validation and graph rules. Studio owns history, persistence, execution controls and the shell. Never persist React Flow objects. Keep controls independent of sockets.
The North Atlantic example is a separate consumer. Keep its renderer and backend out of the connected Studio build. Maintain the public @maduser/aldente exports and a single lockfile.
