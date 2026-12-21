import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { sampleProject } from '../src/model'
import { readSharedProject, shareLink } from '../src/sharedProject'

const base = 'https://example.com/planner/'

describe('shared designs', () => {
  it('shares an independent copy of the complete design in the URL fragment', async () => {
    const project = sampleProject()
    project.room.protrusions = [{ id: 'column', wallId: 'A', offsetMm: 0, widthMm: 400, depthMm: 500 }]
    project.room.areas = [{
      id: 'kitchen', name: 'Főzőfülke 🍳', shape: 'rectangle', snap: true, color: '#bada55',
      points: [{ x: 100, y: 200 }, { x: 900, y: 200 }, { x: 900, y: 600 }, { x: 100, y: 600 }],
    }]
    project.display.showAreas = false
    const url = new URL(await shareLink(project, base + '?source=abc#plan=old'))
    expect(url.href.split('#')[0]).toBe(base)
    expect(url.hash).toMatch(/^#plan=[\w-]+$/)
    const snapshot = await readSharedProject(url.hash)
    expect(snapshot).toEqual(project)
    project.room.areas[0].name = 'Másik név'
    expect(await readSharedProject(url.hash)).toEqual(snapshot)
  })

  it('rejects broken, unrelated and non-project links', async () => {
    const { hash } = new URL(await shareLink(sampleProject(), base))
    for (const invalid of ['', '#plan=', '#plan=!', '#plan=abc', '#other=' + hash.slice(6),
      hash.slice(0, -6), hash + '&plan=123', '#plan=' + gzipSync('{}').toString('base64url')]) {
      expect(await readSharedProject(invalid)).toBeNull()
    }
  })

  it('applies the same validation as importing a project file', async () => {
    const project = sampleProject()
    project.objects[0].wallId = 'missing'
    const { hash } = new URL(await shareLink(project, base))
    expect(await readSharedProject(hash)).toBeNull()
  })

  it('stops oversized compressed input before parsing the project', async () => {
    const json = JSON.stringify(sampleProject()) + ' '.repeat(9 * 1024 * 1024)
    expect(await readSharedProject('#plan=' + gzipSync(json).toString('base64url'))).toBeNull()
  })
})
