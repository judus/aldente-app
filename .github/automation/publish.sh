#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
[[ "$GITHUB_EVENT_NAME" == push && "$GITHUB_REF" == refs/heads/main ]]
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$(git rev-parse HEAD)" == "$GITHUB_SHA" ]]
tag="v$VERSION"
git_auth() {
  git -c credential.helper= -c 'credential.helper=!gh auth git-credential' "$@"
}
# Refuse stale main runs and never move an existing release tag.
[[ "$(gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/main" --jq .object.sha)" == "$GITHUB_SHA" ]]
# Require a merged release proposal from this repository, including on retries.
proposal=$(gh api "repos/$GITHUB_REPOSITORY/commits/$GITHUB_SHA/pulls" --jq '.[] | select(.merged_at and .base.ref == "main") | [.head.repo.full_name, .head.ref, .merge_commit_sha] | join(" ")')
[[ "$proposal" == "$GITHUB_REPOSITORY release/$tag $GITHUB_SHA" ]]
remote=$(git_auth ls-remote --tags origin "refs/tags/$tag")
if [[ -n "$remote" ]]; then
  git_auth fetch origin "refs/tags/$tag"
  [[ "$(git rev-parse 'FETCH_HEAD^{commit}')" == "$GITHUB_SHA" ]]
fi
files=()
if [[ "$GITHUB_REPOSITORY" != judus/aldente-php ]]; then
  files=("$RUNNER_TEMP/package/"*.tgz)
  [[ ${#files[@]} == 1 && -f "${files[0]}" ]]
  [[ "$(sha256sum "${files[0]}" | cut -d' ' -f1)" == "$ARCHIVE_SHA" ]]
fi
state=$(node "$here/registry.mjs" probe "${files[@]}")
if [[ -z "$remote" ]]; then
  [[ "$state" == missing ]]
  git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' tag -a "$tag" -m "Release $tag" "$GITHUB_SHA"
  git_auth push origin "refs/tags/$tag"
fi
if [[ "$state" == missing ]]; then
  if [[ ${#files[@]} -gt 0 ]]; then
    npm publish "${files[0]}" --ignore-scripts --access public --provenance
  fi
  node "$here/registry.mjs" verify "${files[@]}"
fi
if gh release view "$tag" --repo "$GITHUB_REPOSITORY" --json url --jq .url; then
  exit 0
fi
gh release create "$tag" --repo "$GITHUB_REPOSITORY" --verify-tag --generate-notes
