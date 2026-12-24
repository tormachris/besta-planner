import { readProject } from './files'
import type { Project } from './types'

export const planPrefix = '#plan='
// Bound untrusted decompression before collecting the JSON in memory.
const maxBytes = 8 * 1024 * 1024

function base64url(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 32768) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 32768))
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export async function shareLink(project: Project, href: string): Promise<string> {
  const blob = new Blob([JSON.stringify(project)])
  if (blob.size > maxBytes) throw new RangeError()
  const compressed = blob.stream().pipeThrough(new CompressionStream('gzip'))
  const url = new URL(href)
  url.search = ''
  url.hash = planPrefix + base64url(new Uint8Array(await new Response(compressed).arrayBuffer()))
  return url.href
}

export async function readSharedProject(hash: string): Promise<Project | null> {
  try {
    if (!hash.startsWith(planPrefix)) return null
    const data = hash.slice(planPrefix.length)
    if (data.length > 2 * maxBytes || !/^[\w-]+$/.test(data)) return null
    const binary = atob(data.replaceAll('-', '+').replaceAll('_', '/'))
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0))
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    let size = 0
    const limited = stream.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.length
        if (size > maxBytes) throw new RangeError()
        controller.enqueue(chunk)
      },
    }))
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await new Response(limited).arrayBuffer())
    return await readProject(text)
  } catch {
    return null
  }
}
