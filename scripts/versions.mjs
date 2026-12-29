import assert from 'node:assert/strict'
import semver from 'semver'

const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
export const isStableTag = tag => tag.startsWith('v') && stable.test(tag.slice(1))

// The app owns major.minor. This package may be ahead of it by patch releases only.
export function assertCompatibleVersion(version, apiVersion) {
  assert.match(version, stable, `Version must be stable X.Y.Z: ${version}`)
  assert.ok(
    semver.major(version) === semver.major(apiVersion) &&
      semver.minor(version) === semver.minor(apiVersion) &&
      semver.gte(version, apiVersion),
    `Version ${version} must be a patch release of Plugin API ${apiVersion}`
  )
}

// Renovate may move a dependency ahead of the app's export, but never behind it or to another major.
export function assertDependenciesInSync(actual = {}, exported = {}, label) {
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(exported).sort(), `Sync ${label} from api-source.json`)
  for (const [name, range] of Object.entries(exported)) {
    const min = semver.minVersion(actual[name])
    const exportedMin = semver.minVersion(range)
    assert.ok(
      min.major === exportedMin.major && semver.gte(min, exportedMin),
      `Sync ${label} from api-source.json: ${name} is ${actual[name]}, the app uses ${range}`
    )
  }
}
