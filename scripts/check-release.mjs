import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { assertCompatibleVersion, isStableTag } from './versions.mjs'
const { apiVersion } = JSON.parse(readFileSync(new URL('../api-source.json', import.meta.url), 'utf8'))
const tag = process.env.GITHUB_REF_NAME
assert.equal(process.env.GITHUB_REF_TYPE, 'tag', 'Publish only a version tag')
assert.ok(isStableTag(tag), 'Tag must be a stable vX.Y.Z version')
assertCompatibleVersion(tag.slice(1), apiVersion)
assert.equal(process.env.GITHUB_REPOSITORY, 'notyralabs/notyra-plugin-api', 'Publish from the canonical repository')
assert.equal(process.env.GITHUB_EVENT_NAME, 'release', 'Publish only a GitHub Release')
const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
assert.equal(event.action, 'published', 'Publish only a published release')
assert.equal(event.release?.draft, false, 'Release must not be a draft')
assert.equal(event.release?.prerelease, false, 'Release must be stable')
assert.equal(event.release?.tag_name, tag, 'Release tag must match the workflow tag')
execFileSync('git', ['merge-base', '--is-ancestor', 'HEAD', 'origin/main'], { stdio: 'pipe' })
// The workflow publishes this version.
console.log(tag.slice(1))
