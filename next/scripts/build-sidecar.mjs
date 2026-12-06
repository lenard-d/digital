// Builds the Java core (Digital.jar with the sidecar) and copies it with the examples into resources/.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, rmSync } from 'node:fs'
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
console.log('sidecar and examples copied to', res)
