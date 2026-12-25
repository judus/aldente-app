#!/usr/bin/env bash
# Run from the root of the package under test. Siblings are disposable fixtures.
set -euo pipefail
export PW_CHANNEL=chromium
here=$(cd "$(dirname "$0")" && pwd)
repo=${GITHUB_REPOSITORY#judus/}

sibling() {
  git clone --quiet --depth 1 --branch "$2" "https://github.com/judus/$1.git" "../$1"
}

browser() {
  (cd "$1" && npx --no-install playwright install --with-deps chromium)
}

php_dependencies() {
  composer -d "$1" install --no-interaction --prefer-dist --no-progress
}

pack() {
  mkdir -p "$RUNNER_TEMP/package"
  npm pack --ignore-scripts --pack-destination "$RUNNER_TEMP/package" --silent
}

case "$repo" in
  aldente-app)
    npm ci --ignore-scripts
    browser .
    npm run check
    pack
    sibling aldente-php main
    php_dependencies ../aldente-php
    php_dependencies ../aldente-php/workbench
    # Exercise the actual packed Studio files. Only the disposable host opts
    # into the candidate version. The package identity and API must still match.
    mkdir "$RUNNER_TEMP/studio"
    tar xzf "$RUNNER_TEMP/package/"*.tgz -C "$RUNNER_TEMP/studio" --strip-components=4 package/packages/studio/dist
    node "$here/candidate.mjs" "$RUNNER_TEMP/studio/release.json" ../aldente-php/studio.lock.json
    php ../aldente-php/workbench/artisan aldente:studio "$RUNNER_TEMP/studio"
    npm run check:php
    sibling aldente-ts main
    (cd ../aldente-ts && npm ci --ignore-scripts && npm install --no-save --ignore-scripts "$RUNNER_TEMP/package/"*.tgz && npm run check)
    ;;
  aldente-ts)
    npm ci --ignore-scripts
    npm run check
    sibling aldente-php main
    php_dependencies ../aldente-php
    npm run check:php
    pack
    ;;
  aldente-php)
    php_dependencies .
    php_dependencies workbench
    composer check
    version=$(node "$here/version.mjs" studio)
    sibling aldente-app "v$version"
    (cd ../aldente-app && npm ci --ignore-scripts)
    browser ../aldente-app
    # Use the actual published assets and the matching tag's browser tests.
    npm install --prefix "$RUNNER_TEMP/studio" --ignore-scripts --no-save "@maduser/aldente-app@$version"
    php workbench/artisan aldente:studio "$RUNNER_TEMP/studio/node_modules/@maduser/aldente-app/packages/studio/dist"
    npm --prefix ../aldente-app run check:php
    ;;
  *) exit 1 ;;
esac
node "$here/version.mjs" check
