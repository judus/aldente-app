# AlDente App

The editor owns interaction and structural composition transforms. The DOM-free
graph module owns document validation and graph rules. Studio owns history,
persistence, execution controls and the shell. Never persist React Flow objects.
Keep controls independent of sockets. Execution, custom nodes and examples belong
in runtimes and consumers. Maintain public exports and one npm lockfile.

Run `npm ci` and `npm run check` on Node 24. For host changes install the matching
Studio build in the PHP workbench and run `npm run check:php`. CI tests the packed
candidate against disposable PHP and TypeScript checkouts.

## Changes and releases

Branch from current `origin/main`, commit focused changes and open a PR into `main`.
Wait for the Release workflow's `check` job. Use GitHub SSH for workflow changes.
Merge or publish only with authorization. Ordinary merges run checks only.

When a release is requested, run **Actions → Release** on `main`. Select patch, minor
or major. Preview is on by default. Turn it off to open a version PR. Approve the
check run if prompted. Review the diff and wait for a green check. Merging that
PR publishes the version. Keep `main` clear until publication is verified.

Never move a tag or overwrite a published version. For a partial release, inspect
the registry and tag, then rerun the failed job on the same commit. Verify the
GitHub release and registry before updating consumers.

The [release workflow](.github/workflows/release.yml) publishes
`@maduser/aldente-app` through npm trusted publishing. Keep the workflow filename
and repository binding in sync. Never add a publish token.
[Shared automation](.github/automation) also serves the other four repositories.
After changing it, update their immutable action pins through reviewed PRs.
