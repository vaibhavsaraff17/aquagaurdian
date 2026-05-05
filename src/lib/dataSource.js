// Lightweight data-source abstraction to feed the app with either
// mock data (for local demo) or a real backend via HTTP polling.

/**
 * @typedef {Object} Reading
 * @property {number|string=} ts - timestamp (ms or ISO)
 * @property {number} ph
 * @property {number} turbidity
 * @property {number} tds
 * @property {number} temperature
 * @property {number} conductivity
 */

/**
 * Create a continuous data stream and call onData with latest reading.
 *
 * Options:
 * - mode: 'api' | 'mock'
 * - endpoint: full URL or relative path to poll for latest reading (JSON)
 * - intervalMs: polling interval (api) or tick (mock)
 * - onData: (reading: Reading) => void
 *
 * Returns cleanup function to stop the stream.
 */
export function createDataStream({ mode = 'api', endpoint = '/api/latest', intervalMs = 3000, onData }) {
  if (mode === 'api') {
    return createPollingStream({ endpoint, intervalMs, onData })
  }
  return createMockStream({ intervalMs, onData })
}

function createPollingStream({ endpoint, intervalMs, onData }) {
  let timerId = null
  const ctrl = new AbortController()

  const fetchOnce = async () => {
    try {
      const res = await fetch(endpoint, { signal: ctrl.signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const reading = normalizeReading(data)
      if (reading && typeof onData === 'function') onData(reading)
    } catch (err) {
      // Swallow transient errors; stream keeps trying
      // console.warn('Polling error:', err)
    }
  }

  // Prime then interval
  fetchOnce()
  timerId = setInterval(fetchOnce, intervalMs)

  return () => {
    if (timerId) clearInterval(timerId)
    ctrl.abort()
  }
}

function normalizeReading(payload) {
  const data = Array.isArray(payload) ? payload.at(-1) : (payload?.data ?? payload)
  if (!data || typeof data !== 'object') return null

  const toNumber = (value) => {
    const next = Number(value)
    return Number.isFinite(next) ? next : null
  }

  const reading = {
    ts: data.ts ?? data.timestamp ?? data.time ?? Date.now(),
    ph: toNumber(data.ph),
    turbidity: toNumber(data.turbidity) != null ? toNumber(data.turbidity) / 100 : null,
    tds: toNumber(data.tds),
    temperature: toNumber(data.temperature),
  }

  if (data.conductivity != null) {
    reading.conductivity = toNumber(data.conductivity)
  }

  return reading
}

function rnd(min, max, digits = 1) {
  const v = Math.random() * (max - min) + min
  return Number(v.toFixed(digits))
}

function createMockStream({ intervalMs, onData }) {
  const tick = () => {
    const reading = {
      ts: Date.now(),
      ph: rnd(6.5, 8.5, 1),
      turbidity: rnd(0.5, 4.5, 1),
      tds: Math.floor(Math.random() * 400 + 100),
      temperature: rnd(20, 25, 1),
      conductivity: Math.floor(Math.random() * 500 + 200),
    }
    onData && onData(reading)
  }

  const id = setInterval(tick, intervalMs)
  // fire once immediately so UI doesn't start empty
  tick()

  return () => clearInterval(id)
}
