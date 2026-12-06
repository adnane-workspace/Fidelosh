import { useEffect, useState } from 'react'
import { readResponse } from './api.js'

const empty = {}

export function useData(path, delay = 0, refresh = 0) {
  const [result, setResult] = useState(empty)

  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    const { signal } = controller
    let timer

    async function fetchData() {
      try {
        const data = await readResponse(await fetch('/api' + path, { signal }))
        if (!signal.aborted) setResult({ path, data })
      } catch (error) {
        if (!signal.aborted) setResult({ path, error: error.message })
      } finally {
        if (refresh && !signal.aborted) timer = setTimeout(fetchData, refresh)
      }
    }

    timer = setTimeout(fetchData, delay)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [path, delay, refresh])

  return path && path === result.path ? result : empty
}
