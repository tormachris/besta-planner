import { useLayoutEffect, useRef } from 'react'

// Pointer events can arrive faster than a tablet can paint. Each sample is
// relative to the original grab, so only the newest update needs to run.
export function useDragFrame() {
  const frame = useRef(0)
  const latest = useRef<(() => void) | null>(null)
  function cancel() {
    if (frame.current) cancelAnimationFrame(frame.current)
    frame.current = 0
    latest.current = null
  }
  function flush() {
    const update = latest.current
    cancel()
    update?.()
  }
  function queue(update: () => void) {
    latest.current = update
    if (!frame.current) frame.current = requestAnimationFrame(flush)
  }
  useLayoutEffect(() => cancel, [])
  return {queue,flush,cancel}
}
