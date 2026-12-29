// Decide the version to release for a push to main. Prints nothing when there is nothing to release.
// Usage: node scripts/plan-release.mjs <JSON of GET /repos/{repo}/commits/{sha}/pulls>
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import semver from 'semver'
import { assertCompatibleVersion, isStableTag } from './versions.mjs'
const { GITHUB_SHA: sha, GITHUB_REPOSITORY: repository } = process.env
const { apiVersion } = JSON.parse(readFileSync(new URL('../api-source.json', import.meta.url), 'utf8'))
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const skip = reason => {
  console.error(`::notice::No release: ${reason}`)
  process.exit(0)
}

const merged = JSON.parse(readFileSync(process.argv[2], 'utf8')).some(
  pull =>
    pull.user?.login === 'renovate[bot]' &&
    pull.head?.repo?.full_name === repository &&
    pull.base?.ref === 'main' &&
    pull.merged_at &&
    pull.merge_commit_sha === sha
)
if (!merged) skip('the push is not a merged Renovate pull request')

const [latest] = git('tag', '--list', 'v*').split('\n').filter(isStableTag).map(tag => tag.slice(1)).sort(semver.rcompare)
if (!latest) throw new Error('No stable vX.Y.Z tag found')
let version
if (git('rev-parse', `v${latest}^{commit}`) === sha) {
  version = latest // Retry of a run that already created the tag.
} else if (git('merge-base', sha, `v${latest}`) === sha) {
  skip(`the commit is already included in v${latest}`)
} else if (semver.gt(apiVersion, latest)) {
  skip(`Plugin API ${apiVersion} is not released yet; publish a GitHub Release for it first`)
} else {
  version = semver.inc(latest, 'patch')
}
assertCompatibleVersion(version, apiVersion)
console.log(version)
