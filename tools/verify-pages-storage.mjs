// Run against the published target only. Historical AI databases must never be
// referenced by either the bootstrap or the expedition bundle.
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
const dir=process.argv[2]??'dist'
const scripts=readdirSync(dir,{recursive:true}).filter(p=>p.endsWith('.js'))
const bytes=scripts.map(p=>readFileSync(join(dir,p),'utf8')).join('\n')
for(const old of ['rogue-survivor-ai-lab:v1','roguelab-release-ai-lab:v1'])assert.ok(!bytes.includes(old),old)
assert.ok(bytes.includes('"roguelab-four-chapters-04-rooms-v1-preview"'),'preview identity missing')
assert.ok(!bytes.includes('"roguelab-four-chapters-04-rooms-v1"'),'release identity present')
assert.ok(bytes.includes('indexedDB'),'missing persistent storage')
console.log('Pages preview storage verified')
