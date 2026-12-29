import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseManifest, printManifest } from '../manifest.js'
import { assertCompatibleVersion, assertDependenciesInSync } from '../scripts/versions.mjs'
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
test('standalone manifest validator works with the installed semver dependency', () => {
  const parsed = parseManifest(JSON.stringify({ name: 'test-theme', version: '1.0.0', notyra: { displayName: 'Test', type: 'theme', notyraVersion: '^3.1.7', theme: 'theme.json' } }))
  assert.ok(parsed.ok)
  assert.deepEqual(parseManifest(printManifest(parsed.value)), parsed)
  assert.equal(parseManifest('{').ok, false)
})
test('runtime entry explains that the host provides the API', async () => {
  await assert.rejects(import('../index.js'), /provided by Notyra/)
})
test('public exports and source version point at the independent package', () => {
  const source = JSON.parse(readFileSync(new URL('../api-source.json', import.meta.url), 'utf8'))
  assert.equal(pkg.name, '@notyra/plugin-api')
  assertCompatibleVersion(pkg.version, source.apiVersion)
  assert.equal(pkg.publishConfig.access, 'public')
  assert.equal(pkg.repository.url, 'git+https://github.com/notyralabs/notyra-plugin-api.git')
  for (const entry of Object.values(pkg.exports)) {
    assert.ok(readFileSync(new URL(`../${entry.types}`, import.meta.url)).length)
    assert.ok(readFileSync(new URL(`../${entry.import}`, import.meta.url)).length)
  }
})
test('package version may only be a patch release of the exported API version', () => {
  assertCompatibleVersion('3.1.7', '3.1.7')
  assertCompatibleVersion('3.1.10', '3.1.9')
  for (const version of ['3.1.6', '3.2.0', '4.1.7', '3.1.8-beta.1', '3.1'])
    assert.throws(() => assertCompatibleVersion(version, '3.1.7'), version)
})
test('dependencies may move ahead of the app but not behind it or to another major', () => {
  const check = (actual, exported) => () => assertDependenciesInSync(actual, exported, 'dependencies')
  check({ semver: '7.8.6' }, { semver: '7.8.5' })()
  check({ react: '^19.4.0' }, { react: '^19.3.1' })()
  assert.throws(check({ semver: '7.8.5' }, { semver: '7.8.6' }), /the app uses 7\.8\.6/)
  assert.throws(check({ react: '^20.0.0' }, { react: '^19.3.1' }), /the app uses/)
  assert.throws(check({}, { react: '^19.3.1' }))
  assert.throws(check({ react: '^19.3.1', extra: '1.0.0' }, { react: '^19.3.1' }))
})
test('declared types compile in a clean NodeNext consumer', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('../node_modules/typescript/bin/tsc', import.meta.url)), '-p', fileURLToPath(new URL('./tsconfig.json', import.meta.url))], { stdio: 'inherit' })
})
