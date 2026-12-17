import net from 'net'
import http from 'http'
import https from 'https'
import tls from 'tls'
import type { ExitNode, ProxyConfig } from '../shared/types'

export type BridgeStats = {
  connections: number
  activeTunnels: number
  bytesIn: number
  bytesOut: number
  blocked: number
}

export type BridgeStatus = {
  active: boolean
  host: string
  port: number
  upstream: ProxyConfig | null
  upstreamLabel: string | null
  stats: BridgeStats
  requireUpstream: boolean
  // VPN / exit node info
  exitNodes: ExitNode[]
  currentExitNode: ExitNode | null
}

type ParsedTarget = {
  host: string
  port: number
  isConnect: boolean
}

// Per-connection relay binder. Each connection gets its own closure, so two
// simultaneous tunnels can never bind into each other's socket bookkeeping.
// toRemote: bytes that must go to the remote side (e.g. a request body the client already sent).
// toClient: bytes the remote side already sent that must go back to the local client (e.g. data that
// arrived in the same packet as the proxy's CONNECT/SOCKS reply). The two must never be mixed up.
type BindRemote = (remote: net.Socket, toRemote: Buffer | null, toClient?: Buffer | null) => void

const HEAD_END = Buffer.from('\r\n\r\n')

function stripBrackets(host: string): string {
  return host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host
}

function formatAuthority(host: string, port: number, omitDefaultPort = false): string {
  const bare = stripBrackets(host)
  const formattedHost = bare.includes(':') ? `[${bare}]` : bare
  if (omitDefaultPort && (port === 80 || port === 443)) return formattedHost
  return `${formattedHost}:${port}`
}

function ipv6ToBuffer(input: string): Buffer {
  let addr = stripBrackets(input).toLowerCase()
  if (addr.includes('.')) {
    const separator = addr.lastIndexOf(':')
    const octets = addr.slice(separator + 1).split('.').map(Number)
    if (octets.length !== 4 || octets.some(value => !Number.isInteger(value) || value < 0 || value > 255)) throw new Error('Invalid IPv6 address')
    addr = `${addr.slice(0, separator + 1)}${((octets[0] << 8) | octets[1]).toString(16)}:${((octets[2] << 8) | octets[3]).toString(16)}`
  }
  const halves = addr.split('::')
  if (halves.length > 2) throw new Error('Invalid IPv6 address')
  const left = halves[0] ? halves[0].split(':') : []
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const parts = halves.length === 2 ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left
  if (parts.length !== 8) throw new Error('Invalid IPv6 address')
  const buffer = Buffer.alloc(16)
  parts.forEach((part, index) => {
    if (!/^[0-9a-f]{1,4}$/.test(part)) throw new Error('Invalid IPv6 address')
    buffer.writeUInt16BE(parseInt(part, 16), index * 2)
  })
  return buffer
}

export class ProxyBridge {
  private server: net.Server | null = null
  private host: string
  private port: number
  private basePort: number
  private isActive = false
  private upstream: ProxyConfig | null = null
  private activeSockets = new Set<net.Socket>()
  private connections = 0
  private bytesIn = 0
  private bytesOut = 0
  private blocked = 0
  private activeTunnelCount = 0
  // When true, a connection that arrives while no upstream proxy is set is refused instead of
  // silently leaving from this computer's own IP.
  private requireUpstream = false
  // VPN / exit node support
  private exitNodePool: Map<string, ExitNode> = new Map()
  private currentExitNodeId: string | null = null
  // Track source origins for stats
  private sourceStats: Map<string, { total: number; healthy: number }> = new Map()
  // Track source origins for stats
  private sourceStats: Map<string, { total: number; healthy: number }> = new Map()

  constructor(port: number = 8899, host: string = '127.0.0.1') {
    this.host = host
    this.port = port
    this.basePort = port
  }

  setUpstream(upstream: ProxyConfig | null) {
    this.upstream = upstream ? { ...upstream } : null
  }

  setRequireUpstream(required: boolean) {
    this.requireUpstream = required
  }

  // ---- Exit node management (VPN-style multi-exit bridge) ----
  addExitNode(node: ExitNode) {
    this.exitNodePool.set(node.id, { ...node, isHealthy: true })
    // Editing the selected node must refresh the upstream endpoint as well.
    if (this.currentExitNodeId === node.id) this.setCurrentExitNode(node.id)
  }

  removeExitNode(id: string) {
    this.exitNodePool.delete(id)
    if (this.currentExitNodeId === id) {
      this.currentExitNodeId = null
      this.upstream = null
    }
  }

  getExitNodes(): ExitNode[] {
    return [...this.exitNodePool.values()]
  }

  setCurrentExitNode(id: string | null) {
    const node = id ? this.exitNodePool.get(id) : null
    if (node) {
      this.currentExitNodeId = id
      this.upstream = {
        enabled: true,
        protocol: node.protocol,
        host: node.host,
        port: node.port,
        username: node.username ?? '',
        password: node.password ?? ''
      }
    } else {
      this.currentExitNodeId = null
      this.upstream = null
    }
  }

  getCurrentExitNode(): ExitNode | null {
    return this.currentExitNodeId ? this.exitNodePool.get(this.currentExitNodeId) ?? null : null
  }

  async testExitNode(id: string): Promise<{ ok: boolean; latencyMs: number | null; ip: string | null }> {
    const node = this.exitNodePool.get(id)
    if (!node) return { ok: false, latencyMs: null, ip: null }
    const start = Date.now()
    try {
      const proxy: ProxyConfig = {
        enabled: true,
        protocol: node.protocol,
        host: node.host,
        port: node.port,
        username: node.username ?? '',
        password: node.password ?? ''
      }
      const ip = node.protocol === 'socks5'
        ? await this.fetchThroughSocks5(proxy, 'icanhazip.com', 80)
        : await this.fetchThroughProxy(proxy)
      const latencyMs = Date.now() - start
      const isHealthy = ip !== null
      const existing = this.exitNodePool.get(id)
      if (existing) {
        existing.latencyMs = latencyMs
        existing.lastChecked = Date.now()
        existing.isHealthy = isHealthy
        existing.ip = ip ?? undefined
        this.exitNodePool.set(id, existing)
      }
      return { ok: isHealthy, latencyMs, ip }
    } catch {
      const existing = this.exitNodePool.get(id)
      if (existing) {
        existing.latencyMs = undefined
        existing.lastChecked = Date.now()
        existing.isHealthy = false
        existing.ip = undefined
        this.exitNodePool.set(id, existing)
      }
      return { ok: false, latencyMs: null, ip: null }
    }
  }

  async healthCheckAll(): Promise<{ id: string; ok: boolean; latencyMs: number | null; ip: string | null }[]> {
    const results: { id: string; ok: boolean; latencyMs: number | null; ip: string | null }[] = []
    for (const [id] of this.exitNodePool) {
      const result = await this.testExitNode(id)
      results.push({ id, ok: result.ok, latencyMs: result.latencyMs, ip: result.ip })
    }
    return results
  }

  start() {
    return new Promise<void>((resolve, reject) => {
      if (this.isActive && this.server) { resolve(); return }
      const startAttempt = (offset: number) => {
        this.port = this.basePort + offset
        const server = net.createServer(socket => this.handleConnection(socket))
        server.on('error', err => {
          const code = (err as NodeJS.ErrnoException).code
          if (code === 'EADDRINUSE' && offset < 99) {
            console.warn(`[ProxyBridge] ${this.host}:${this.port} is in use — trying ${this.basePort + offset + 1}`)
            startAttempt(offset + 1)
            return
          }
          console.error('[ProxyBridge] Server error:', err)
          this.stop()
          reject(err)
        })
        server.listen(this.port, this.host, () => {
          this.server = server
          this.isActive = true
          console.log(`[ProxyBridge] Started on ${this.host}:${this.port}`)
          resolve()
        })
      }
      startAttempt(0)
    })
  }

  private handleConnection(socket: net.Socket) {
    this.connections += 1
    this.activeSockets.add(socket)

    const onSocketCleanup = () => { this.activeSockets.delete(socket) }
    socket.once('close', onSocketCleanup)
    socket.once('error', () => { onSocketCleanup(); socket.destroy() })

    // Buffer until the request head is complete so the first bytes are never
    // dropped, and so a CONNECT or a plain absolute-form HTTP request that
    // arrives split across multiple TCP packets is parsed correctly.
    let headBuf = Buffer.alloc(0)
    let headConsumed = 0

    const onData = (chunk: Buffer) => {
      this.bytesIn += chunk.length
      headBuf = Buffer.concat([headBuf, chunk])
      if (headConsumed > 0) return // head already parsed; relay handles the rest

      const endIdx = headBuf.indexOf(HEAD_END)
      if (endIdx === -1) {
        if (headBuf.length > 65536) { socket.destroy() } // guard against oversized/never-ending heads
        return
      }

      const head = headBuf.subarray(0, endIdx + 4).toString('utf8')
      const remainder = headBuf.subarray(endIdx + 4)
      headConsumed = headBuf.length
      headBuf = Buffer.alloc(0)

      const target = this.parseTarget(head)
      if (!target) {
        socket.end('HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n')
        return
      }

      const up = this.upstream
      if (!up && this.requireUpstream) {
        this.blocked += 1
        console.warn(`[ProxyBridge] Refused ${target.host}:${target.port}: no upstream proxy is set and "block when no upstream" is on.`)
        socket.end('HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n')
        return
      }
      if (up && (up.protocol === 'http' || up.protocol === 'https')) {
        this.handleHttpTunnel(socket, up, target, head, remainder, bindRemote)
      } else if (up && up.protocol === 'socks5') {
        this.handleSocks5Tunnel(socket, up, target, head, remainder, bindRemote)
      } else {
        this.handleDirect(socket, target, head, remainder, bindRemote)
      }

      // After the head is consumed, switch this socket into plain relay mode.
      // Bytes that arrive before the upstream socket is bound are buffered in
      // pendingRelay and flushed once bindRemote runs, so none are dropped.
      socket.removeListener('data', onData)
      socket.on('data', c => {
        this.bytesIn += c.length
        if (remote) {
          if (!remote.write(c)) socket.pause()
        } else {
          pendingRelay.push(c)
        }
      })
    }

    let remote: net.Socket | null = null
    let pendingRelay: Buffer[] = []
    const bindRemote = (r: net.Socket, toRemote: Buffer | null, toClient: Buffer | null = null) => {
      remote = r
      this.activeSockets.add(r)
      this.activeTunnelCount += 1
      let cleaned = false
      const cleanup = () => {
        if (cleaned) return
        cleaned = true
        this.activeTunnelCount = Math.max(0, this.activeTunnelCount - 1)
        this.activeSockets.delete(r)
        this.activeSockets.delete(socket)
        r.destroy()
        socket.destroy()
      }
      r.once('close', cleanup)
      socket.once('close', cleanup)
      r.on('error', () => cleanup())
      socket.on('error', () => cleanup())
      // Backpressure-aware relay in both directions.
      socket.resume()
      r.on('data', c => {
        this.bytesOut += c.length
        if (!socket.write(c)) r.pause()
      })
      socket.on('drain', () => r.resume())
      r.on('drain', () => socket.resume())
      // Flush bytes that were buffered while waiting for the upstream bind.
      if (toClient && toClient.length > 0) socket.write(toClient)
      let out: Buffer | null = toRemote && toRemote.length > 0 ? toRemote : null
      if (pendingRelay.length) {
        const buffered = Buffer.concat(pendingRelay)
        pendingRelay = []
        out = out ? Buffer.concat([out, buffered]) : buffered
      }
      if (out && out.length > 0) r.write(out)
    }

    // The handle* methods receive bindRemote and call it when the upstream
    // socket is established.
    socket.on('data', onData)
  }

  private connectUpstream(up: ProxyConfig, onConnect: () => void): net.Socket {
    const host = stripBrackets(up.host.trim())
    if (up.protocol === 'https') {
      return tls.connect({ port: up.port, host, servername: net.isIP(host) ? undefined : host }, onConnect)
    }
    return net.connect({ port: up.port, host }, onConnect)
  }

  private handleHttpTunnel(socket: net.Socket, up: ProxyConfig, target: ParsedTarget, head: string, remainder: Buffer, bind: BindRemote) {
    if (target.isConnect) {
      const authority = formatAuthority(target.host, target.port)
      const lines = [`CONNECT ${authority} HTTP/1.1`, `Host: ${authority}`]
      if (up.username) lines.push(`Proxy-Authorization: Basic ${Buffer.from(`${up.username}:${up.password}`).toString('base64')}`)
      lines.push('', '')
      const upstreamSocket = this.connectUpstream(up, () => {
        upstreamSocket.write(lines.join('\r\n'))
      })
      let respBuf = Buffer.alloc(0)
      const onData = (chunk: Buffer) => {
        respBuf = Buffer.concat([respBuf, chunk])
        const endIdx = respBuf.indexOf(HEAD_END)
        if (endIdx === -1) { if (respBuf.length > 65536) { socket.destroy(); upstreamSocket.destroy() } return }
        const responseHead = respBuf.subarray(0, endIdx + 4).toString('utf8')
        const rest = respBuf.subarray(endIdx + 4)
        upstreamSocket.removeListener('data', onData)
        if (!/^HTTP\/1\.[01] 2\d\d/.test(responseHead)) {
          socket.write('HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n')
          socket.destroy()
          upstreamSocket.destroy()
          return
        }
        // Rewrite 200 so the local client knows the tunnel is established.
        socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        // `rest` came from the upstream and goes to the client; `remainder` came from the client and goes upstream.
        bind(upstreamSocket, remainder.length ? remainder : null, rest)
      }
      upstreamSocket.on('data', onData)
      upstreamSocket.on('error', () => { socket.destroy(); upstreamSocket.destroy() })
      socket.on('close', () => upstreamSocket.destroy())
    } else {
      // Plain HTTP through an HTTP(S) proxy: forward the original head (absolute
      // form) plus any already-buffered body bytes.
      const upstreamSocket = this.connectUpstream(up, () => {
        // Extra headers must come AFTER the request line; putting them first makes the proxy reject the request (400).
        const lines = head.replace(/\r\n\r\n$/, '').split('\r\n')
        const headers = lines.slice(1).filter(line => !/^Proxy-Authorization:/i.test(line))
        const extra: string[] = []
        if (up.username) extra.push(`Proxy-Authorization: Basic ${Buffer.from(`${up.username}:${up.password}`).toString('base64')}`)
        if (!headers.some(line => /^Host:/i.test(line))) extra.push(`Host: ${formatAuthority(target.host, target.port, target.port === 80 || target.port === 443)}`)
        upstreamSocket.write([lines[0], ...extra, ...headers].join('\r\n') + '\r\n\r\n')
        bind(upstreamSocket, remainder.length ? remainder : null)
      })
      upstreamSocket.on('error', () => { socket.destroy(); upstreamSocket.destroy() })
    }
  }

  private handleSocks5Tunnel(socket: net.Socket, up: ProxyConfig, target: ParsedTarget, head: string, remainder: Buffer, bind: BindRemote) {
    const s = net.connect({ port: up.port, host: stripBrackets(up.host.trim()) })
    let stage: 'greeting' | 'auth' | 'request' | 'done' = 'greeting'
    let respBuf = Buffer.alloc(0)

    // Advertise no-auth, and username/password when credentials are present —
    // servers that mandate auth reject a no-auth-only offer with 0xFF.
    s.on('connect', () => s.write(Buffer.from(up.username ? [5, 2, 0, 2] : [5, 1, 0])))
    s.on('data', chunk => {
      if (stage === 'done') return
      respBuf = Buffer.concat([respBuf, chunk])
      try {
        if (stage === 'greeting' && respBuf.length >= 2) {
          if (respBuf[0] !== 5) throw new Error('bad version')
          if (respBuf[1] === 2) {
            const u = up.username ?? ''
            const p = up.password ?? ''
            s.write(Buffer.concat([Buffer.from([1, u.length]), Buffer.from(u), Buffer.from([p.length]), Buffer.from(p)]))
            respBuf = Buffer.alloc(0)
            stage = 'auth'
          } else if (respBuf[1] === 0) {
            this.socksSendRequest(s, target)
            respBuf = Buffer.alloc(0)
            stage = 'request'
          } else {
            throw new Error('no acceptable auth method')
          }
          return
        }
        if (stage === 'auth' && respBuf.length >= 2) {
          if (respBuf[1] !== 0) throw new Error('socks auth rejected')
          this.socksSendRequest(s, target)
          respBuf = Buffer.alloc(0)
          stage = 'request'
          return
        }
        if (stage === 'request') {
          // Reply layout: VER(1) REP(1) RSV(1) ATYP(1), then the bound address (4 bytes, 1+len bytes or 16 bytes), then 2 port bytes.
          if (respBuf.length < 5) return
          const atyp = respBuf[3]
          let total = -1
          if (atyp === 1) total = 4 + 4 + 2
          else if (atyp === 3) total = 4 + 1 + respBuf[4] + 2
          else if (atyp === 4) total = 4 + 16 + 2
          if (total < 0) throw new Error('bad address type in reply')
          if (respBuf.length < total) return
          if (respBuf[1] === 0) {
            // Bound address; request accepted.
            respBuf = respBuf.subarray(total)
            stage = 'done'
            // respBuf holds bytes the remote already sent (-> client); remainder holds bytes the client already sent (-> remote).
            if (target.isConnect) {
              socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
              bind(s, remainder.length ? remainder : null, respBuf.length ? respBuf : null)
            } else {
              // Plain HTTP through SOCKS: forward the original request head exactly as received (it already ends in a blank line).
              s.write(head)
              bind(s, remainder.length ? remainder : null, respBuf.length ? respBuf : null)
            }
          } else {
            throw new Error(`socks connect rejected (code ${respBuf[1]})`)
          }
          return
        }
      } catch (err) {
        console.error('[ProxyBridge] SOCKS5 handshake failed:', (err as Error).message)
        socket.destroy()
        s.destroy()
      }
    })
    s.on('error', () => { socket.destroy(); s.destroy() })
    socket.on('close', () => s.destroy())
  }

  private socksSendRequest(s: net.Socket, target: ParsedTarget) {
    s.write(buildSocks5Request(target.host, target.port))
  }

  private handleDirect(socket: net.Socket, target: ParsedTarget, head: string, remainder: Buffer, bind: BindRemote) {
    const direct = net.connect({ port: target.port, host: target.host }, () => {
      if (target.isConnect) {
        socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
        bind(direct, remainder.length ? remainder : null)
      } else {
        // `head` already ends in a blank line; adding another would shift the start of any request body by two bytes.
        direct.write(head)
        bind(direct, remainder.length ? remainder : null)
      }
    })
    direct.on('error', () => { socket.destroy(); direct.destroy() })
    socket.on('close', () => direct.destroy())
  }

  private parseTarget(head: string): ParsedTarget | null {
    const lines = head.split('\r\n')
    const first = lines[0] ?? ''
    const connect = first.match(/^CONNECT\s+(\[[^\]]+\]|[^:\s]+):(\d+)\s+HTTP\/\d/i)
    if (connect) return { host: stripBrackets(connect[1]), port: Number(connect[2]), isConnect: true }

    const plain = first.match(/^(GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH)\s+(https?:\/\/(\[[^\]]+\]|[^:\/\s]+)(?::(\d+))?)/i)
    if (plain) {
      const isHttps = plain[2].toLowerCase().startsWith('https:')
      const port = plain[4] ? Number(plain[4]) : (isHttps ? 443 : 80)
      return { host: stripBrackets(plain[3]), port, isConnect: isHttps }
    }

    // Origin-form request: rely on the Host header.
    const origin = first.match(/^(GET|POST|PUT|DELETE|HEAD|OPTIONS|PATCH)\s+\S+/i)
    if (origin) {
      const hostLine = lines.find(l => /^Host:/i.test(l))
      const hostValue = hostLine?.replace(/^Host:\s*/i, '').trim()
      if (hostValue) {
        const bracketed = hostValue.match(/^\[([^\]]+)\](?::(\d+))?$/i)
        if (bracketed) return { host: bracketed[1], port: bracketed[2] ? Number(bracketed[2]) : 80, isConnect: false }
        const withPort = hostValue.match(/^([^:\s]+):(\d+)$/)
        if (withPort) return { host: withPort[1], port: Number(withPort[2]) || 80, isConnect: false }
        const hostOnly = hostValue.match(/^([^:\s]+)$/)
        if (hostOnly) return { host: hostOnly[1], port: 80, isConnect: false }
      }
    }
    return null
  }

  stop() {
    this.isActive = false
    const server = this.server
    this.server = null
    if (server) server.close()
    this.activeSockets.forEach(s => s.destroy())
    this.activeSockets.clear()
  }

  // ---- VPN Exit Node Management ----

  addExitNode(node: ExitNode) {
    this.exitNodePool.set(node.id, { ...node, isHealthy: true })
    // Editing the selected node must refresh the upstream endpoint as well.
    if (this.currentExitNodeId === node.id) this.setCurrentExitNode(node.id)
    // Track source stats
    const existing = this.sourceStats.get(node.source) ?? { total: 0, healthy: 0 }
    this.sourceStats.set(node.source, { total: existing.total + 1, healthy: existing.healthy + (node.isHealthy ? 1 : 0) })
  }

  removeExitNode(id: string) {
    const node = this.exitNodePool.get(id)
    if (node) {
      this.sourceStats.set(node.source, {
        total: Math.max(0, this.sourceStats.get(node.source)?.total - 1 ?? 0),
        healthy: Math.max(0, this.sourceStats.get(node.source)?.healthy - (node.isHealthy ? 1 : 0) ?? 0)
      })
    }
    this.exitNodePool.delete(id)
    if (this.currentExitNodeId === id) {
      this.currentExitNodeId = null
      this.upstream = null
    }
  }

  getExitNodes(): ExitNode[] {
    return [...this.exitNodePool.values()]
  }

  setCurrentExitNode(id: string | null) {
    const node = id ? this.exitNodePool.get(id) : null
    if (node) {
      this.currentExitNodeId = id
      this.upstream = {
        enabled: true,
        protocol: node.protocol,
        host: node.host,
        port: node.port,
        username: node.username ?? '',
        password: node.password ?? ''
      }
    } else {
      this.currentExitNodeId = null
      this.upstream = null
    }
  }

  getCurrentExitNode(): ExitNode | null {
    return this.currentExitNodeId ? this.exitNodePool.get(this.currentExitNodeId) ?? null : null
  }

  async testExitNode(id: string): Promise<{ ok: boolean; latencyMs: number | null; ip: string | null; message?: string }> {
    const node = this.exitNodePool.get(id)
    if (!node) return { ok: false, latencyMs: null, ip: null, message: 'Exit node not found.' }
    const start = Date.now()
    try {
      const proxy: ProxyConfig = {
        enabled: true,
        protocol: node.protocol,
        host: node.host,
        port: node.port,
        username: node.username ?? '',
        password: node.password ?? ''
      }
      let ip: string | null = null
      let success = false
      let message = ''
      // Test based on protocol
      if (node.protocol === 'socks5') {
        ip = await this.fetchThroughSocks5(proxy, 'icanhazip.com', 80)
        success = ip !== null
        message = success ? 'SOCKS5 tunnel OK' : 'SOCKS5 tunnel failed'
      } else {
        ip = await this.fetchThroughProxy(proxy)
        success = ip !== null
        message = success ? 'Connected through proxy' : 'Proxy unreachable'
      }
      const latencyMs = Date.now() - start
      const isHealthy = ip !== null
      // Update node health in pool
      const existing = this.exitNodePool.get(id)
      if (existing) {
        existing.latencyMs = latencyMs
        existing.lastChecked = Date.now()
        existing.isHealthy = isHealthy
        existing.ip = ip ?? undefined
        this.exitNodePool.set(id, existing)
        // Update source stats
        this.sourceStats.set(node.source, {
          total: this.sourceStats.get(node.source)?.total ?? 0,
          healthy: isHealthy ? (this.sourceStats.get(node.source)?.healthy ?? 0) + 1 : Math.max(0, (this.sourceStats.get(node.source)?.healthy ?? 0) - 1)
        })
      }
      return { ok: success, latencyMs, ip, message }
    } catch (err) {
      const existing = this.exitNodePool.get(id)
      if (existing) {
        existing.latencyMs = undefined
        existing.lastChecked = Date.now()
        existing.isHealthy = false
        existing.ip = undefined
        this.exitNodePool.set(id, existing)
        this.sourceStats.set(node.source, {
          total: this.sourceStats.get(node.source)?.total ?? 0,
          healthy: Math.max(0, (this.sourceStats.get(node.source)?.healthy ?? 0) - 1)
        })
      }
      const msg = err instanceof Error ? err.message : 'Unknown error'
      return { ok: false, latencyMs: null, ip: null, message: msg }
    }
  }

  async healthCheckAll(): Promise<{ id: string; ok: boolean; latencyMs: number | null; ip: string | null; message?: string }[]> {
    const results: Array<{ id: string; ok: boolean; latencyMs: number | null; ip: string | null; message?: string }> = []
    for (const [id] of this.exitNodePool) {
      const result = await this.testExitNode(id)
      results.push({ id, ok: result.ok, latencyMs: result.latencyMs, ip: result.ip, message: result.message })
    }
    return results
  }

  getSourceStats(): Map<string, { total: number; healthy: number }> {
    return new Map([...this.sourceStats])
  }

  // ---- End VPN Exit Node Management ----

  async testUpstream(): Promise<{ ok: boolean; message: string; latencyMs: number | null; exitIp: string | null }> {
    const current = this.getCurrentExitNode()
    const redact = (node: ExitNode): ExitNode => ({ ...node, username: '', password: '' })
    return {
      active: this.isActive,
      host: this.host,
      port: this.port,
      upstream: this.upstream ? { ...this.upstream, username: '', password: '' } : null,
      upstreamLabel: this.upstream ? `${this.upstream.protocol.toUpperCase()} · ${formatAuthority(this.upstream.host, this.upstream.port)}` : 'Direct',
      stats: {
        connections: this.connections,
        activeTunnels: this.activeTunnelCount,
        bytesIn: this.bytesIn,
        bytesOut: this.bytesOut,
        blocked: this.blocked
      },
      requireUpstream: this.requireUpstream,
      exitNodes: [...this.exitNodePool.values()].map(redact),
      currentExitNode: current ? redact(current) : null
    }
  }

  async testUpstream(): Promise<{ ok: boolean; message: string; latencyMs: number | null; exitIp: string | null }> {
    const start = Date.now()
    const up = this.upstream
    if (!up) {
      // Direct mode: just check outbound internet.
      const exitIp = await this.fetchDirect('icanhazip.com', 80)
      return { ok: exitIp !== null, message: exitIp ? `Direct mode. Exit IP: ${exitIp}` : 'Direct mode: could not reach icanhazip.com.', latencyMs: exitIp ? Date.now() - start : null, exitIp }
    }
    if (up.protocol === 'socks5') {
      const exitIp = await this.fetchThroughSocks5(up, 'icanhazip.com', 80)
      return { ok: exitIp !== null, message: exitIp ? `SOCKS5 tunnel OK. Exit IP: ${exitIp}` : 'SOCKS5 tunnel could not reach icanhazip.com.', latencyMs: exitIp ? Date.now() - start : null, exitIp }
    }
    // http/https proxy: GET with absolute-form URI through the proxy.
    const exitIp = await this.fetchThroughProxy(up)
    return { ok: exitIp !== null, message: exitIp ? `Connected. Exit IP: ${exitIp}` : `Proxy unreachable or refused the request.`, latencyMs: exitIp ? Date.now() - start : null, exitIp }
  }

  private fetchDirect(host: string, port: number): Promise<string | null> {
    return new Promise(resolve => {
      const req = http.request({ host, port, method: 'GET', path: '/', headers: { Host: host, 'User-Agent': 'open-web-qa/bridge-test', Connection: 'close' } }, res => {
        let body = ''
        res.on('data', c => { body += c })
        res.on('end', () => {
          const ip = body.trim()
          resolve(res.statusCode === 200 && net.isIP(ip) ? ip : null)
        })
      })
      req.on('error', () => resolve(null))
      req.setTimeout(8000, () => { req.destroy(); resolve(null) })
      req.end()
    })
  }

  private fetchThroughProxy(up: ProxyConfig): Promise<string | null> {
    return new Promise(resolve => {
      const host = stripBrackets(up.host.trim())
      const testHost = 'icanhazip.com'
      const headers: Record<string, string> = { Host: testHost, 'User-Agent': 'open-web-qa/bridge-test', Connection: 'close' }
      if (up.username) headers['Proxy-Authorization'] = `Basic ${Buffer.from(`${up.username}:${up.password}`).toString('base64')}`
      const options: https.RequestOptions = {
        host,
        port: up.port,
        method: 'GET',
        path: `http://${testHost}/`,
        headers,
        ...(up.protocol === 'https' ? { servername: net.isIP(host) ? undefined : host } : {})
      }
      const req = (up.protocol === 'https' ? https : http).request(options, res => {
        let body = ''
        res.on('data', c => { body += c })
        res.on('end', () => {
          const ip = body.trim()
          resolve(res.statusCode === 200 && net.isIP(ip) ? ip : null)
        })
      })
      req.on('error', () => resolve(null))
      req.setTimeout(8000, () => { req.destroy(); resolve(null) })
      req.end()
    })
  }

  private fetchThroughSocks5(up: ProxyConfig, host: string, port: number): Promise<string | null> {
    return new Promise(resolve => {
      const s = net.connect({ port: up.port, host: stripBrackets(up.host.trim()) }, () => {
        s.write(Buffer.from(up.username ? [5, 2, 0, 2] : [5, 1, 0]))
      })
      let stage: 'greeting' | 'auth' | 'request' | 'done' = 'greeting'
      let respBuf = Buffer.alloc(0)
      let raw = ''
      let finished = false
      const finish = (value: string | null) => {
        if (finished) return
        finished = true
        clearTimeout(timer)
        try { s.destroy() } catch { /* already closed */ }
        resolve(value)
      }
      const timer = setTimeout(() => finish(null), 10000)
      s.on('data', chunk => {
        if (finished) return
        if (stage === 'done') {
          raw += chunk.toString('utf8')
          if (raw.length > 65536) finish(null)
          return
        }
        respBuf = Buffer.concat([respBuf, chunk])
        try {
          if (stage === 'greeting' && respBuf.length >= 2) {
            if (respBuf[1] === 2 && up.username) {
              const u = up.username
              const p = up.password ?? ''
              s.write(Buffer.concat([Buffer.from([1, u.length]), Buffer.from(u), Buffer.from([p.length]), Buffer.from(p)]))
              respBuf = Buffer.alloc(0)
              stage = 'auth'
              return
            } else if (respBuf[1] === 0) {
              this.socksSendRequestTo(s, host, port)
              respBuf = Buffer.alloc(0)
              stage = 'request'
              return
            }
            throw new Error('no acceptable socks auth')
          }
          if (stage === 'auth' && respBuf.length >= 2) {
            if (respBuf[1] !== 0) throw new Error('socks auth rejected')
            this.socksSendRequestTo(s, host, port)
            respBuf = Buffer.alloc(0)
            stage = 'request'
            return
          }
          if (stage === 'request') {
            if (respBuf.length < 5) return
            const rep = respBuf[1]
            const atyp = respBuf[3]
            let total = -1
            if (atyp === 1) total = 4 + 4 + 2
            else if (atyp === 3) total = 4 + 1 + respBuf[4] + 2
            else if (atyp === 4) total = 4 + 16 + 2
            if (total < 0 || respBuf.length < total) return
            if (rep !== 0) throw new Error('socks connect rejected')
            const leftover = respBuf.subarray(total)
            respBuf = Buffer.alloc(0)
            stage = 'done'
            if (leftover.length) raw += leftover.toString('utf8')
            s.write(`GET / HTTP/1.1\r\nHost: ${host}\r\nUser-Agent: open-web-qa/bridge-test\r\nAccept: */*\r\nConnection: close\r\n\r\n`)
            return
          }
        } catch {
          finish(null)
        }
      })
      s.on('error', () => finish(null))
      s.on('close', () => {
        if (finished) return
        const headerEnd = raw.indexOf('\r\n\r\n')
        if (headerEnd === -1) return finish(null)
        const statusLine = raw.slice(0, raw.indexOf('\r\n'))
        if (!/^HTTP\/1\.[01] 200\b/.test(statusLine)) return finish(null)
        const ip = raw.slice(headerEnd + 4).trim()
        finish(net.isIP(ip) ? ip : null)
      })
    })
  }

  private socksSendRequestTo(s: net.Socket, host: string, port: number) {
    s.write(buildSocks5Request(host, port))
  }
}

function buildSocks5Request(host: string, port: number): Buffer {
  const hostname = stripBrackets(host.trim())
  const ipVersion = net.isIP(hostname)
  let addressType: number
  let hostBuf: Buffer
  if (ipVersion === 4) {
    addressType = 1
    hostBuf = Buffer.from(hostname.split('.').map(Number))
  } else if (ipVersion === 6) {
    addressType = 4
    hostBuf = ipv6ToBuffer(hostname)
  } else {
    const encoded = Buffer.from(hostname)
    if (encoded.length > 255) throw new Error('Hostname is too long for SOCKS5')
    addressType = 3
    hostBuf = Buffer.concat([Buffer.from([encoded.length]), encoded])
  }
  return Buffer.concat([
    Buffer.from([5, 1, 0, addressType]),
    hostBuf,
    Buffer.from([(port >> 8) & 0xff, port & 0xff])
  ])
}
