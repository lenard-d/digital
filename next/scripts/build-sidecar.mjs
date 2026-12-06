// Builds the Java core (Digital.jar with the sidecar) and copies it with the examples into resources/.
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

const repo = resolve(import.meta.dirname, '../..')
const res = resolve(import.meta.dirname, '../resources')
execFileSync('mvn', ['-q', '-B', '-Pno-git-rev', '-Dgit.commit.id.describe=digital-next', '-Djacoco.skip=true', '-DskipTests', 'package'], {
  cwd: repo,
  stdio: 'inherit',
})
rmSync(join(res, 'sidecar'), { recursive: true, force: true })
mkdirSync(join(res, 'sidecar'), { recursive: true })
cpSync(join(repo, 'target', 'Digital.jar'), join(res, 'sidecar', 'Digital.jar'))
rmSync(join(res, 'examples'), { recursive: true, force: true })
cpSync(join(repo, 'src', 'main', 'dig'), join(res, 'examples'), { recursive: true })
// The PDF manual comes from the upstream test DocuTest (mvn test writes target/docu).
rmSync(join(res, 'docu'), { recursive: true, force: true })
mkdirSync(join(res, 'docu'), { recursive: true })
const docu = join(repo, 'target', 'docu')
if (existsSync(docu)) {
  for (const f of readdirSync(docu)) if (f.endsWith('.pdf')) cpSync(join(docu, f), join(res, 'docu', f))
} else console.warn('no target/docu: run "mvn test" first to include the PDF manual')
console.log('sidecar and examples copied to', res)
