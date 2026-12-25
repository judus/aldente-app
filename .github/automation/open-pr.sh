#!/usr/bin/env bash
set -euo pipefail
[[ "$GITHUB_REF" == refs/heads/main ]]
# Do not replace an open proposal or reopen a deliberately closed one.
existing=$(gh pr list --repo "$GITHUB_REPOSITORY" --head "$BRANCH" --base main --state all --json url --jq '.[0].url // empty')
if [[ -n "$existing" ]]; then
  echo "$existing"
  exit 0
fi
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git commit -m "$TITLE"
git_auth() {
  git -c credential.helper= -c 'credential.helper=!gh auth git-credential' "$@"
}
head=$(git_auth ls-remote origin "refs/heads/$BRANCH" | cut -f1)
if [[ -z "$head" ]]; then
  git_auth push origin "HEAD:refs/heads/$BRANCH"
else
  # A previous attempt may have pushed the branch before the PR API failed.
  git_auth fetch origin "refs/heads/$BRANCH"
  git diff --exit-code HEAD FETCH_HEAD
fi
if [[ "$BRANCH" == release/* ]]; then
  message="Merging this version change starts publication. Review the version, approve the check run if prompted, and merge only after it passes."
else
  message="The consumer and its matching Studio dependency are updated together. Review the lockfiles, approve the check run if prompted, and wait for it to pass before merging."
fi
gh pr create --repo "$GITHUB_REPOSITORY" --head "$BRANCH" --base main --title "$TITLE" --body "$message"
