// Creates the Java runtime that ships with the app.
//   node scripts/build-runtime.mjs            -> trimmed runtime for this machine (jlink)
//   node scripts/build-runtime.mjs linux-x64  -> Temurin JRE for Linux, downloaded from Adoptium
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, renameSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const target = process.argv[2] ?? 'host'
const out = resolve(import.meta.dirname, '../resources', target === 'host' ? 'runtime' : `runtime-${target}`)
// Modules found with: jdeps --print-module-deps target/Digital.jar, plus locale data for German and English.
const MODULES = ['java.base', 'java.desktop', 'java.prefs', 'java.sql', 'java.xml', 'java.logging', 'jdk.unsupported', 'jdk.localedata', 'jdk.charsets']

rmSync(out, { recursive: true, force: true })
if (target === 'host') {
  const javaHome = process.env.JAVA_HOME ?? execFileSync('/usr/libexec/java_home', ['-v', '25']).toString().trim()
  execFileSync(join(javaHome, 'bin', 'jlink'), [
    '--add-modules', MODULES.join(','),
    '--include-locales', 'de,en',
    '--strip-debug', '--no-man-pages', '--no-header-files', '--compress', 'zip-6',
    '--output', out,
  ], { stdio: 'inherit' })
} else {
  const [os, arch] = target.split('-')
  const url = `https://api.adoptium.net/v3/binary/latest/25/ga/${os}/${arch}/jre/hotspot/normal/eclipse`
  const tmp = resolve(import.meta.dirname, '../resources', `.download-${target}`)
  rmSync(tmp, { recursive: true, force: true })
  mkdirSync(tmp, { recursive: true })
  execFileSync('curl', ['-fsSL', '-o', join(tmp, 'jre.tar.gz'), url], { stdio: 'inherit' })
  execFileSync('tar', ['-xzf', join(tmp, 'jre.tar.gz'), '-C', tmp])
  const dir = readdirSync(tmp).find((d) => d.startsWith('jdk'))
  if (!dir) throw new Error('unexpected archive layout')
  renameSync(join(tmp, dir), out)
  rmSync(tmp, { recursive: true, force: true })
}
console.log('runtime ready:', out, existsSync(join(out, 'bin')) ? '' : '(missing bin!)')
