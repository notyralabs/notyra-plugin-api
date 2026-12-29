import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, sep, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync, spawnSync } from 'node:child_process'
const version = JSON.parse(readFileSync(new URL('../api-source.json', import.meta.url),'utf8')).apiVersion
function fixture(run) {
  const dir = mkdtempSync(resolve(tmpdir(),'notyra-api-release-'))
  const git = (...args) => execFileSync('git',args,{cwd:dir,stdio:'pipe'})
  try {
    git('init','-b','main')
    git('config','user.email','test@example.invalid'); git('config','user.name','Test')
    writeFileSync(resolve(dir,'file'),'main')
    git('add','file'); git('commit','-m','main')
    git('update-ref','refs/remotes/origin/main','HEAD')
    const event = {action:'published',release:{draft:false,prerelease:false,tag_name:`v${version}`}}
    const check = (changes={}) => {
      writeFileSync(resolve(dir,'event.json'),JSON.stringify(event))
      return spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/check-release.mjs',import.meta.url))],{cwd:dir,encoding:'utf8',env:{...process.env,GITHUB_REF_TYPE:'tag',GITHUB_REF_NAME:`v${version}`,GITHUB_REPOSITORY:'notyralabs/notyra-plugin-api',GITHUB_EVENT_NAME:'release',GITHUB_EVENT_PATH:resolve(dir,'event.json'),...changes}})
    }
    run({git,dir,event,check})
  } finally {
    if (!dir.startsWith(resolve(tmpdir())+sep)||!basename(dir).startsWith('notyra-api-release-')) throw new Error('Cleanup escaped test directory')
    rmSync(dir,{recursive:true,force:true})
  }
}
test('published stable release with matching version on main can publish',()=>fixture(({check})=>{
  const result=check(); assert.equal(result.status,0,result.stderr)
}))
test('tag pushes, wrong versions and unpublished or prerelease events cannot publish',()=>fixture(({check,event})=>{
  assert.notEqual(check({GITHUB_EVENT_NAME:'push'}).status,0)
  assert.notEqual(check({GITHUB_REF_NAME:'v0.0.0'}).status,0)
  event.release.draft=true; assert.notEqual(check().status,0)
  event.release.draft=false; event.release.prerelease=true; assert.notEqual(check().status,0)
}))
test('a release commit outside main cannot publish',()=>fixture(({git,dir,check})=>{
  git('checkout','-b','unmerged'); writeFileSync(resolve(dir,'file'),'feature')
  git('add','file'); git('commit','-m','unmerged')
  assert.notEqual(check().status,0)
}))
const patch = (base,by) => { const [major,minor,p]=base.split('.').map(Number); return `${major}.${minor}.${p+by}` }
test('a release tag may be a later patch than package.json',()=>fixture(({check,event})=>{
  const tag=`v${patch(version,3)}`; event.release.tag_name=tag
  const result=check({GITHUB_REF_NAME:tag}); assert.equal(result.status,0,result.stderr)
  assert.equal(result.stdout.trim(),tag.slice(1))
}))
function planFixture(run) {
  fixture(({git,dir})=>{
    const commit = name => { writeFileSync(resolve(dir,'file'),name); git('add','file'); git('commit','-m',name); return git('rev-parse','HEAD').toString().trim() }
    const plan = (sha,changes={}) => {
      const pull={user:{login:'renovate[bot]'},head:{repo:{full_name:'notyralabs/notyra-plugin-api'}},base:{ref:'main'},merged_at:'2026-01-01T00:00:00Z',merge_commit_sha:sha,...changes}
      writeFileSync(resolve(dir,'pulls.json'),JSON.stringify([pull]))
      return spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/plan-release.mjs',import.meta.url)),'pulls.json'],{cwd:dir,encoding:'utf8',env:{...process.env,GITHUB_SHA:sha,GITHUB_REPOSITORY:'notyralabs/notyra-plugin-api'}})
    }
    run({git,commit,plan})
  })
}
const planned = (result,expected) => { assert.equal(result.status,0,result.stderr); assert.equal(result.stdout.trim(),expected) }
test('a merged Renovate pull request is released as the next patch, and a retry keeps its version',()=>planFixture(({git,commit,plan})=>{
  git('tag',`v${version}`); git('tag',`v${patch(version,9)}`); git('tag',`v${patch(version,10)}`); git('tag','v99.0.0-beta.1')
  const sha=commit('update')
  planned(plan(sha),patch(version,11))
  git('tag',`v${patch(version,11)}`)
  planned(plan(sha),patch(version,11))
  commit('later'); git('tag',`v${patch(version,12)}`)
  planned(plan(sha),'')
}))
test('other pushes are not released',()=>planFixture(({git,commit,plan})=>{
  git('tag',`v${version}`)
  const sha=commit('update')
  planned(plan(sha,{user:{login:'someone'}}),'')
  planned(plan(sha,{head:{repo:{full_name:'fork/notyra-plugin-api'}}}),'')
  planned(plan(sha,{merged_at:null}),'')
  planned(plan(sha,{merge_commit_sha:'0'.repeat(40)}),'')
}))
test('a Renovate merge never releases an API version that has no release yet',()=>planFixture(({git,commit,plan})=>{
  git('tag','v0.0.1')
  planned(plan(commit('update')),'')
}))
