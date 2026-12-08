import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { app } from 'electron'
import { createInterface } from 'node:readline'

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void }

export type SidecarError = Error & { detail?: string }

/**
 * Runs the Java core as a child process. Talks JSON lines over stdin and stdout.
 * Requests are answered in order; events (simulation frames) arrive at any time.
 */
export class Sidecar {
  private proc: ChildProcessWithoutNullStreams | null = null
  private nextId = 1
  private readonly pending = new Map<number, Pending>()
  private stderrTail: string[] = []

  constructor(private readonly onEvent: (name: string, params: unknown) => void) {}

  start(): void {
    const { java, jar } = locate()
    const args = [
      '-Djava.awt.headless=true',
      '-Dfile.encoding=UTF-8',
      '-Dapple.awt.UIElement=true',
      '-XX:+UseSerialGC',
      '-Xshare:auto',
      '-cp',
      jar,
      'de.neemann.digital.next.Sidecar',
    ]
    const proc = spawn(java, args, { stdio: ['pipe', 'pipe', 'pipe'] })
    this.proc = proc
    const lines = createInterface({ input: proc.stdout })
    lines.on('line', (line) => this.receive(line))
    proc.stderr.on('data', (d: Buffer) => {
      const text = d.toString()
      if (!app.isPackaged) process.stderr.write(`[sidecar] ${text}`)
      this.stderrTail = [...this.stderrTail, text].slice(-20)
    })
    proc.on('exit', (code) => {
      const err: SidecarError = new Error(`The simulation core stopped (exit code ${code}).`)
      err.detail = this.stderrTail.join('')
      for (const p of this.pending.values()) p.reject(err)
      this.pending.clear()
      this.proc = null
      this.onEvent('sidecar.exit', { code, detail: err.detail })
    })
  }

  request<T = unknown>(method: string, params?: unknown): Promise<T> {
    if (!this.proc) this.start()
    const id = this.nextId++
    return new Promise<T>((resolvePromise, reject) => {
      this.pending.set(id, { resolve: resolvePromise as (v: unknown) => void, reject })
      this.proc!.stdin.write(JSON.stringify({ id, method, params: params ?? {} }) + '\n')
    })
  }

  stop(): void {
    this.proc?.stdin.end()
    this.proc?.kill()
    this.proc = null
  }

  private receive(line: string): void {
    let msg: { id?: number; result?: unknown; error?: { message: string; detail: string }; event?: string; params?: unknown }
    try {
      msg = JSON.parse(line)
    } catch {
      return
    }
    if (msg.event) {
      this.onEvent(msg.event, msg.params)
      return
    }
    if (msg.id === undefined) return
    const p = this.pending.get(msg.id)
    if (!p) return
    this.pending.delete(msg.id)
    if (msg.error) {
      const err: SidecarError = new Error(msg.error.message)
      err.detail = msg.error.detail
      p.reject(err)
    } else p.resolve(msg.result)
  }
}

/** Finds the Java runtime and the core jar. The packaged app ships both. */
function locate(): { java: string; jar: string } {
  const exe = process.platform === 'win32' ? 'java.exe' : 'java'
  if (app.isPackaged) {
    return {
      java: join(process.resourcesPath, 'runtime', 'bin', exe),
      jar: join(process.resourcesPath, 'sidecar', 'Digital.jar'),
    }
  }
  // Development: walk up from the app folder to the repository that contains target/Digital.jar.
  let repo = resolve(app.getAppPath())
  while (!existsSync(join(repo, 'target', 'Digital.jar')) && resolve(repo, '..') !== repo) repo = resolve(repo, '..')
  const localRuntime = join(app.getAppPath(), 'resources', 'runtime', 'bin', exe)
  let java = existsSync(localRuntime) ? localRuntime : exe
  if (java === exe && process.env.JAVA_HOME) java = join(process.env.JAVA_HOME, 'bin', exe)
  if (java === exe && process.platform === 'darwin') {
    try {
      java = join(execFileSync('/usr/libexec/java_home', ['-v', '25']).toString().trim(), 'bin', exe)
    } catch {
      // keep "java" from PATH
    }
  }
  return { java, jar: join(repo, 'target', 'Digital.jar') }
}
