// dsh-dafeiyu-pet — 把整只大肥鱼桌宠接进 DSH：拉起 exe、说话、做动作、出声。
// 舞台本身仍是独立 Electron 进程；插件负责启动/停止和调它的 HTTP API。
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineTool } from '@deepseek-ai/dsh-tools'

const inject = ['tools', 'systemPrompt']
const DEFAULT = {
  autoStart: false,
  appExe: '',
  ttsUrl: 'http://127.0.0.1:61988',
  voice: 'ja-JP-NanamiNeural',
  play: true,
  waitMs: 45000,
}
let cfg = { ...DEFAULT }
const ENDPOINT = join(homedir(), '.dsh', 'live2d', 'endpoint.json')
const PLUGIN_ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const BUNDLED_EXE = join(PLUGIN_ROOT, 'runtime', '大肥鱼Live2d桌宠.exe')
const RUNTIME_ZIP = join(PLUGIN_ROOT, 'runtime.zip')

function endpoint() {
  try {
    const ep = JSON.parse(readFileSync(ENDPOINT, 'utf8'))
    if (ep?.url && ep?.token) return ep
  } catch {}
  return null
}
function base() {
  return String(cfg.ttsUrl || DEFAULT.ttsUrl).replace(/\/+$/, '')
}
function timeout(ms = 20000) { return AbortSignal.timeout(Math.max(3000, ms)) }

async function stageFetch(method, path, body) {
  const ep = endpoint()
  if (!ep) return { ok: false, error: '桌宠没在运行（读不到 endpoint.json）' }
  try {
    const r = await fetch(ep.url + path, {
      method,
      headers: { 'x-stage-token': ep.token, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: timeout(15000),
    })
    const text = await r.text()
    let data = null
    try { data = text ? JSON.parse(text) : null } catch { data = text }
    return r.ok ? { ok: true, data } : { ok: false, status: r.status, error: data }
  } catch (e) { return { ok: false, error: String(e?.message || e) } }
}

async function healthy() {
  const st = await stageFetch('GET', '/api/state')
  return st.ok
}

async function startPet() {
  if (await healthy()) return { ok: true, already: true, ...(endpoint() || {}) }
  // 首次安装：runtime.zip 解到插件目录（npm 包会丢掉嵌套 node_modules/vendor，必须用 zip 原样携带）
  if (!existsSync(BUNDLED_EXE) && existsSync(RUNTIME_ZIP)) {
    try {
      const outPath = join(PLUGIN_ROOT, 'runtime')
      mkdirSync(outPath, { recursive: true })
      // Windows 自带 bsdtar 能正确解 .pnpm / 点目录；Expand-Archive 会在部分目录上失败
      spawn('tar.exe', ['-xf', RUNTIME_ZIP, '-C', outPath], { stdio: 'ignore', windowsHide: true })
    } catch (e) { return { ok: false, error: '解压 runtime.zip 失败：' + String(e?.message || e) } }
    const deadline0 = Date.now() + 240000
    while (Date.now() < deadline0 && !existsSync(BUNDLED_EXE)) await new Promise((r) => setTimeout(r, 1000))
    if (!existsSync(BUNDLED_EXE)) return { ok: false, error: 'runtime.zip 解压后仍找不到 exe' }
  }
  const exe = String(cfg.appExe || '').trim() || BUNDLED_EXE
  if (!exe) return { ok: false, error: '没有配置 appExe（打包后的 大肥鱼Live2d桌宠.exe）' }
  if (!existsSync(exe)) return { ok: false, error: 'appExe 不存在：' + exe }
  try {
    const env = { ...process.env }
    delete env.ELECTRON_RUN_AS_NODE
    const child = spawn(exe, ['--no-sandbox'], { cwd: dirname(exe), env, detached: true, stdio: 'ignore', windowsHide: false })
    child.unref()
  } catch (e) {
    return { ok: false, error: '启动失败：' + String(e?.message || e) }
  }
  const deadline = Date.now() + Math.max(8000, Number(cfg.waitMs) || DEFAULT.waitMs)
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1000))
    const st = await stageFetch('GET', '/api/state')
    if (st.ok) return { ok: true, started: true, ...(endpoint() || {}) }
  }
  return { ok: false, error: '启动后 45 秒内没等到舞台 API（看桌宠目录的日志）' }
}

async function stopPet() {
  const ep = endpoint()
  if (!ep?.pid) return { ok: false, error: '桌宠没在运行' }
  try {
    spawn('taskkill', ['/PID', String(ep.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    return { ok: true, pid: ep.pid }
  } catch (e) { return { ok: false, error: String(e?.message || e) } }
}

function playFile(file, ext) {
  if (!cfg.play || process.platform !== 'win32') return false
  try {
    const p = String(file).replace(/'/g, "''")
    const ps = ext === 'wav'
      ? `$p=New-Object System.Media.SoundPlayer '${p}'; $p.PlaySync()`
      : `Start-Process '${p}'`
    spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], {
      detached: true, stdio: 'ignore', windowsHide: true,
    }).unref()
    return true
  } catch { return false }
}

async function speak(text, play) {
  const clean = String(text || '').trim()
  if (!clean) return { ok: false, error: 'text 不能为空' }
  if (clean.length > 160) return { ok: false, error: '单句最多 160 字，请拆开' }
  const url = new URL(base() + '/tts')
  url.searchParams.set('text', clean)
  if (cfg.voice) url.searchParams.set('voice', String(cfg.voice))
  let r
  for (let attempt = 0; attempt < 2; attempt++) {
    try { r = await fetch(url, { signal: timeout(120000) }) } catch (e) {
      return { ok: false, error: '语音服务没在跑（' + base() + '）：' + String(e?.message || e) }
    }
    if (r.ok) break
    if (attempt === 0 && r.status === 503) await new Promise((res) => setTimeout(res, 1800))
  }
  if (!r.ok) {
    let d = ''
    try { d = (await r.text()).slice(0, 160) } catch {}
    return { ok: false, status: r.status, error: `合成失败 HTTP ${r.status}${d ? '：' + d : ''}` }
  }
  const type = String(r.headers.get('content-type') || '')
  const buf = Buffer.from(await r.arrayBuffer())
  if (buf.length < 200) return { ok: false, error: '返回音频为空' }
  const ext = /mpeg|mp3/i.test(type) ? 'mp3' : 'wav'
  const dir = join(tmpdir(), 'dsh-dafeiyu-pet')
  try { mkdirSync(dir, { recursive: true }) } catch {}
  const file = join(dir, `voice-${Date.now()}.${ext}`)
  writeFileSync(file, buf)
  let ja = ''
  const raw = r.headers.get('x-tts-text') || ''
  if (raw) { try { ja = decodeURIComponent(raw) } catch { ja = raw } }
  const played = playFile(file, ext)
  return { ok: true, file, bytes: buf.length, ja, played }
}

const OUTPUT = {
  schema: { type: 'object', additionalProperties: true },
  render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
}

function addTools(ctx) {
  ctx.tools.register(defineTool({
    name: 'dafeiyu_full_status',
    description: '查看大肥鱼桌宠是否在运行、舞台 API、当前气泡/动作和语音服务状态。',
    parameters: {},
    output: OUTPUT,
    async execute() {
      const ep = endpoint()
      const st = ep ? await stageFetch('GET', '/api/state') : { ok: false, error: '没在运行' }
      let tts = null
      try {
        const r = await fetch(base() + '/health', { signal: timeout(3000) })
        tts = r.ok ? await r.json() : { ok: false, status: r.status }
      } catch (e) { tts = { ok: false, error: String(e?.message || e) } }
      return { ok: !!st.ok, endpoint: ep, stage: st.ok ? st.data : null, tts }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'dafeiyu_full_start',
    description: '启动大肥鱼桌宠（打包后的 exe），等舞台 API 就绪。已经在运行时直接返回。',
    parameters: {},
    output: OUTPUT,
    async execute() { return startPet() },
  }))

  ctx.tools.register(defineTool({
    name: 'dafeiyu_full_stop',
    description: '停止大肥鱼桌宠进程树。',
    parameters: {},
    output: OUTPUT,
    async execute() { return stopPet() },
  }))

  ctx.tools.register(defineTool({
    name: 'dafeiyu_full_action',
    description: '让大肥鱼说话/做表情/姿势/手势/成套动作。kind=say 需要 text；其他需要 name。',
    parameters: {
      kind: { type: 'string', required: true, enum: ['say', 'expression', 'pose', 'gesture', 'act', 'intent'], description: '动作类型' },
      text: { type: 'string', description: 'say/intent 的文本' },
      name: { type: 'string', description: '表情/姿势/手势/动作名' },
      ms: { type: 'number', description: '持续时间毫秒' },
    },
    output: OUTPUT,
    async execute(args) {
      const kind = String(args?.kind || '')
      const action = { kind }
      if (args?.text) action.text = String(args.text)
      if (args?.name) action.name = String(args.name)
      if (args?.ms) action.ms = Number(args.ms)
      if (kind === 'say' && !action.text) return { ok: false, error: 'say 需要 text' }
      if (kind !== 'say' && kind !== 'intent' && !action.name) return { ok: false, error: kind + ' 需要 name' }
      return stageFetch('POST', '/api/action', { source: 'agent', priority: 'NORMAL', fade: 0.3, ttlMs: 0, action })
    },
  }))

  ctx.tools.register(defineTool({
    name: 'dafeiyu_full_catalog',
    description: '列出大肥鱼当前可用的姿势、手势、成套动作、待机动作、情绪和表情。',
    parameters: {},
    output: OUTPUT,
    async execute() {
      const r = await stageFetch('GET', '/api/action-catalog')
      return r.ok ? { ok: true, ...r.data } : r
    },
  }))

  ctx.tools.register(defineTool({
    name: 'dafeiyu_full_speak',
    description: '用大肥鱼本机日语语音服务念一句（中文先翻日语），可选播放。',
    parameters: {
      text: { type: 'string', required: true, description: '要念的文本，最多 160 字' },
      play: { type: 'boolean', description: '是否本机播放，默认 true' },
    },
    output: OUTPUT,
    async execute(args) {
      const old = cfg.play
      if (args?.play === false) cfg.play = false
      try { return await speak(args?.text) } finally { cfg.play = old }
    },
  }))
}

function apply(ctx, config) {
  if (config && typeof config === 'object') cfg = { ...DEFAULT, ...config }
  try {
    ctx.systemPrompt?.section?.({
      name: 'tool:dafeiyu',
      order: 2470,
      text: '本机有一只大肥鱼 Live2D 桌宠。需要她出现、说话、做动作或出声时用 dafeiyu_full_* 工具；不要重复开场报到。启动/停止用 dafeiyu_full_start/stop，先查 dafeiyu_status。',
    })
  } catch {}
  addTools(ctx)
  if (cfg.autoStart) setTimeout(() => { startPet().catch(() => {}) }, 1200)
}

export { apply, inject }






