/**
 * Share links: `#c=<base64url(deflate-raw(JSON))>`. The URL fragment never reaches the server.
 */
import { defaultState, mergeState, redact, type AppState } from './state.ts'

const PREFIX = '#c='

function toBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(b64)
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

async function pipe(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

/** Strip UI-only fields that shouldn't travel in a link. */
function forSharing(s: AppState, includeTargetData: boolean): AppState {
  const r = includeTargetData ? structuredClone(s) : redact(s)
  r.step = 'target'
  return r
}

export async function encodeShare(s: AppState, includeTargetData: boolean): Promise<string> {
  const json = JSON.stringify(forSharing(s, includeTargetData))
  const packed = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'))
  return PREFIX + toBase64Url(packed)
}

export async function decodeShare(hash: string): Promise<AppState | null> {
  if (!hash.startsWith(PREFIX)) return null
  try {
    const bytes = await pipe(
      fromBase64Url(hash.slice(PREFIX.length)),
      new DecompressionStream('deflate-raw'),
    )
    return mergeState(defaultState(), JSON.parse(new TextDecoder().decode(bytes)))
  } catch {
    return null
  }
}

export function hasShareHash(): boolean {
  return typeof location !== 'undefined' && location.hash.startsWith(PREFIX)
}
