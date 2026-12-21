// Installs the built packages like a user and starts them once (CI "Start test").
// Each start must load the window and the Java core, and must find version 9.9.9 on a local
// test feed: Windows and the AppImage download it ("install ready"), macOS and the .deb
// only offer it ("notify available").
//
// Usage: node scripts/start-test.mjs <folder with the packages> [--background]
// --background keeps the app off screen (for local runs; it never takes the focus).
import { execFileSync, spawn } from 'node:child_process'
import { chmodSync, createReadStream, existsSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const dir = resolve(process.argv[2] ?? 'dist')
const background = process.argv.includes('--background')
const files = readdirSync(dir)
const find = (re) => {
  const f = files.find((n) => re.test(n))
  if (!f) throw new Error(`no file matching ${re} in ${dir}`)
  return join(dir, f)
}

// Test feed: the real update files with a higher version; the packages themselves are served as they are.
const NEW_VERSION = '9.9.9'
const server = createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname.slice(1))
  const path = join(dir, name)
  if (!files.includes(name) || !statSync(path).isFile()) {
    res.writeHead(404).end()
    return
  }
  if (name.endsWith('.yml')) {
    res.end(readFileSync(path, 'utf8').replace(/^version: .*$/m, `version: ${NEW_VERSION}`))
    return
  }
  res.writeHead(200, { 'content-length': statSync(path).size })
  createReadStream(path).pipe(res)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const feed = `http://127.0.0.1:${server.address().port}`

/** Starts the app once and checks its report. */
async function start(label, command, args, expectUpdate) {
  const out = join(mkdtempSync(join(tmpdir(), 'dn-start-')), 'result.txt')
  const env = { ...process.env, DN_SMOKE_TEST: '1', DN_SMOKE_OUT: out, DN_UPDATE_URL: feed }
  if (background) env.DN_BACKGROUND = '1'
  else delete env.DN_BACKGROUND
  const code = await new Promise((r) => {
    const p = spawn(command, args, { env, stdio: 'inherit' })
    p.on('exit', r)
    p.on('error', (e) => {
      console.error(e)
      r(-1)
    })
  })
  const result = existsSync(out) ? readFileSync(out, 'utf8') : ''
  const ok = result.includes('DN_SMOKE_OK') && result.includes(`DN_SMOKE_UPDATE ${expectUpdate} ${NEW_VERSION}`)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label} (exit ${code})\n${result.trim()}`)
  return ok
}

const results = []
if (process.platform === 'darwin') {
  const target = mkdtempSync(join(tmpdir(), 'dn-mac-'))
  execFileSync('ditto', ['-x', '-k', find(/-mac\.zip$/), target])
  results.push(await start('macOS zip', join(target, 'Digital Next.app/Contents/MacOS/Digital Next'), [], 'notify available'))
} else if (process.platform === 'win32') {
  // The one-click installer installs for the current user; /S skips its progress window.
  execFileSync(find(/^DigitalNext-Setup-.*\.exe$/), ['/S'], { stdio: 'inherit' })
  const exe = join(process.env.LOCALAPPDATA, 'Programs', 'digital-next', 'Digital Next.exe')
  results.push(await start('Windows installer', exe, [], 'install ready'))
} else {
  const appImage = find(/\.AppImage$/)
  chmodSync(appImage, 0o755)
  results.push(await start('Linux AppImage', 'xvfb-run', ['-a', appImage], 'install ready'))
  execFileSync('sudo', ['apt-get', 'install', '-y', find(/\.deb$/)], { stdio: 'inherit' })
  results.push(await start('Linux .deb', 'xvfb-run', ['-a', 'digital-next'], 'notify available'))
}
server.close()
process.exit(results.every(Boolean) ? 0 : 1)
