// AI Analysis Service — calls Ollama (local LLM) for real water quality analysis
// Uses historical sensor data for trend-aware, context-rich analysis.

const DEFAULT_MODEL = 'llama3:8b'
// Use /ollama proxy path (Vite dev server forwards to localhost:11434)
// This avoids CORS issues when calling Ollama from the browser
const DEFAULT_OLLAMA_URL = '/ollama'

// WHO/standard safe ranges for each parameter
const SAFE_RANGES = {
  ph:          { min: 6.5, max: 8.5 },
  turbidity:   { min: 0,   max: 5 },
  tds:         { min: 0,   max: 500 },
  temperature: { min: 15,  max: 35 },
  conductivity:{ min: 200, max: 800 },
}

const IDEAL_RANGES = {
  ph:          { min: 6.8, max: 7.5 },
  turbidity:   { min: 0,   max: 1 },
  tds:         { min: 50,  max: 300 },
  temperature: { min: 15,  max: 25 },
}

/**
 * Evaluate each parameter against safe ranges.
 * Returns { param: { value, safe, status, deviation } }
 */
function evaluateParameters(reading) {
  const results = {}
  for (const [param, range] of Object.entries(SAFE_RANGES)) {
    const value = Number(reading[param])
    if (!Number.isFinite(value)) {
      results[param] = { value: null, safe: true, status: 'unknown', deviation: 0 }
      continue
    }
    const belowMin = value < range.min
    const aboveMax = value > range.max
    const safe = !belowMin && !aboveMax
    let deviation = 0
    if (belowMin) deviation = ((range.min - value) / range.min) * 100
    if (aboveMax) deviation = ((value - range.max) / range.max) * 100
    let status = 'normal'
    if (!safe && deviation > 15) status = 'critical'
    else if (!safe) status = 'warning'

    let isIdeal = safe
    let idealNote = ''
    if (safe && IDEAL_RANGES[param]) {
      const ideal = IDEAL_RANGES[param]
      if (value < ideal.min) {
        isIdeal = false
        idealNote = ` (safe, but below ideal minimum of ${ideal.min})`
      } else if (value > ideal.max) {
        isIdeal = false
        idealNote = ` (safe, but above ideal maximum of ${ideal.max})`
      } else {
        idealNote = ` (in ideal range)`
      }
    }

    results[param] = { value, safe, status, deviation: Math.round(deviation), isIdeal, idealNote }
  }
  return results
}

/**
 * Build the prompt for the LLM.
 */
function buildPrompt(latestReading, historyWindow, thresholdAlert, paramEval) {
  // Build parameter status summary for the LLM
  const paramLines = Object.entries(paramEval)
    .filter(([k]) => ['ph', 'turbidity', 'tds', 'temperature'].includes(k))
    .map(([param, ev]) => {
      const range = SAFE_RANGES[param]
      const unit = param === 'turbidity' ? ' NTU' : param === 'tds' ? ' ppm' : param === 'temperature' ? '°C' : ''
      const note = !ev.safe ? ` (${ev.deviation}% outside safe range)` : ev.idealNote
      return `- ${param.toUpperCase()}: ${ev.value}${unit} | Safe: ${range.min}–${range.max}${unit} | Status: ${ev.status.toUpperCase()}${note}`
    })
    .join('\n')

  // Violations summary
  const violations = Object.entries(paramEval).filter(([, ev]) => !ev.safe)
  const violationText = violations.length > 0
    ? `VIOLATIONS DETECTED: ${violations.map(([p, ev]) => `${p} is ${ev.status} (${ev.deviation}% outside safe range)`).join(', ')}`
    : 'ALL PARAMETERS ARE WITHIN SAFE RANGES — water appears safe.'

  // History stats
  let historyContext = 'No historical trend data available.'
  if (historyWindow.length > 1) {
    const oldest = historyWindow[0]
    const newest = historyWindow[historyWindow.length - 1]
    const durationMs = (newest.ts || Date.now()) - (oldest.ts || Date.now())
    const durationMin = Math.max(1, Math.round(durationMs / 60000))

    const calcStats = (param) => {
      const values = historyWindow.map(r => r[param]).filter(v => v != null && Number.isFinite(Number(v))).map(Number)
      if (values.length === 0) return null
      const min = Math.min(...values), max = Math.max(...values)
      const avg = values.reduce((a, b) => a + b, 0) / values.length
      const diff = values[values.length - 1] - values[0]
      let direction = 'stable'
      if (Math.abs(diff) >= 0.2) direction = diff > 0 ? 'rising' : 'falling'
      return { min: min.toFixed(1), max: max.toFixed(1), avg: avg.toFixed(1), direction, change: diff.toFixed(1) }
    }

    const fmt = (name, stats, unit = '') => {
      if (!stats) return `  ${name}: no data`
      return `  ${name}: avg=${stats.avg}${unit}, range=[${stats.min}–${stats.max}]${unit}, trend=${stats.direction} (Δ${stats.change}${unit})`
    }

    historyContext = `Over ${durationMin} min (${historyWindow.length} readings):
${fmt('pH', calcStats('ph'))}
${fmt('Turbidity', calcStats('turbidity'), ' NTU')}
${fmt('TDS', calcStats('tds'), ' ppm')}
${fmt('Temperature', calcStats('temperature'), '°C')}

Last 5 readings (newest first):
${historyWindow.slice(-5).reverse().map((r, i) =>
  `  ${i + 1}. pH=${Number(r.ph).toFixed(1)}, Turb=${Number(r.turbidity).toFixed(1)}, TDS=${Math.round(r.tds)}, Temp=${Number(r.temperature).toFixed(1)}°C`
).join('\n')}`
  }

  const systemInstruction = `You are AquaGuardian AI, a water quality expert for HOUSEHOLD water supply monitoring.
This system monitors water coming into a HOME. Your job is to advise a homeowner on whether their tap water is safe to drink, cook with, and bathe in — and what home treatment steps to take if needed.

WATER QUALITY KNOWLEDGE:
- pH: Safe=6.5–8.5, Ideal for drinking=6.8–7.5. Below 6.5 is acidic (corrodes pipes, metallic taste). Above 8.5 is alkaline (bitter taste, scale buildup).
- TDS: Max safe=500 ppm, Ideal for drinking=50–300 ppm. 300–500 is acceptable but tastes mineral-heavy and an RO filter is recommended. Above 500 is unsafe.
- Turbidity: Safe=below 5 NTU, Ideal=below 1 NTU. 1–5 NTU is acceptable but may have sediment. Above 5 is unsafe (possible pathogens).
- Temperature: Safe=15–35°C, Ideal for drinking=15–25°C. Higher temps can accelerate bacterial growth in storage tanks.

IMPORTANT RULES:
1. I have ALREADY evaluated the sensor values against the MAX SAFE ranges. Trust my safe/unsafe evaluations.
2. If I say "ALL PARAMETERS ARE WITHIN SAFE RANGES", then overallRisk MUST be "safe" or "low" and safeToConsume MUST be true.
3. BUT even if values are "safe", if they are NOT in the IDEAL range, mention precautions. For example: TDS at 466 ppm is safe but NOT ideal — recommend using an RO filter for drinking water.
4. For contamination sources, be SPECIFIC to household scenarios: corroded home plumbing, old water tank sediment, municipal supply issues, borewell mineral content, etc.
5. Give 4-6 PRACTICAL HOUSEHOLD recommendations covering:
   - Drinking: Is it OK to drink directly? Should they filter it first? Use RO? Boil?
   - Cooking: Safe for cooking? Any precautions?
   - Bathing/washing: Any skin or hair concerns?
   - Home treatment: Which filter type helps? (RO for high TDS, sediment filter for turbidity, activated carbon for taste/odor, UV for bacteria)
   - Storage: Water tank cleaning advice, don't store too long in hot weather
   - When to escalate: Call plumber for pipe issues, call municipal authority for supply issues
6. Respond ONLY with valid JSON.`

  const userPrompt = `WATER QUALITY ANALYSIS REQUEST

CURRENT SENSOR READINGS (pre-evaluated against MAX SAFE ranges):
${paramLines}

${violationText}

HISTORICAL TRENDS:
${historyContext}

${thresholdAlert ? `ALERT: ${thresholdAlert.source}` : ''}

Note: I have already provided the status above (whether it is in ideal range or above/below). Use my notes exactly. Do not do your own math.
If any value is safe but NOT ideal, note it as a precaution in recommendations (e.g. if TDS is safe but above ideal, suggest RO filter).

Return this JSON:
{
  "overallRisk": "${violations.length > 0 ? (violations.some(([, v]) => v.status === 'critical') ? 'critical' : 'high') : 'safe'}",
  "confidence": 90,
  "summary": "1-2 sentence summary mentioning both safety status AND any ideal-range concerns",
  "trendAnalysis": "What do historical trends show? Are values improving or worsening? Any concerning direction?",
  "contaminationSources": [
    {"source": "specific household-relevant source", "likelihood": "high or medium or low", "reasoning": "why"}
  ],
  "parameterInsights": {
    "ph": {"status": "${paramEval.ph?.status || 'normal'}", "detail": "Write an insight about pH ${paramEval.ph?.value}. Note: this value is ${paramEval.ph?.idealNote || 'unknown'}"},
    "turbidity": {"status": "${paramEval.turbidity?.status || 'normal'}", "detail": "Write an insight about turbidity ${paramEval.turbidity?.value} NTU. Note: this value is ${paramEval.turbidity?.idealNote || 'unknown'}"},
    "tds": {"status": "${paramEval.tds?.status || 'normal'}", "detail": "Write an insight about TDS ${paramEval.tds?.value} ppm. Note: this value is ${paramEval.tds?.idealNote || 'unknown'}"},
    "temperature": {"status": "${paramEval.temperature?.status || 'normal'}", "detail": "Write an insight about temperature ${paramEval.temperature?.value}°C. Note: this value is ${paramEval.temperature?.idealNote || 'unknown'}"}
  },
  "recommendations": [
    "Is it safe to drink? If TDS > 300, suggest RO filter for drinking/cooking",
    "Cooking safety advice",
    "Bathing/washing precaution if any",
    "Which home filter to use (RO/sediment/carbon/UV) and why",
    "Water storage or tank maintenance tip",
    "When to contact plumber or water authority"
  ],
  "safeToConsume": ${violations.length === 0 ? 'true' : 'false'}
}

CRITICAL: Use the overallRisk and safeToConsume I suggested (based on actual range checks). Fill in all text fields with your expert analysis. Recommendations MUST be practical HOME advice a regular person can act on.`

  return { systemInstruction, userPrompt }
}

/**
 * Extract valid JSON from LLM response text.
 */
function extractJSON(text) {
  try { return JSON.parse(text.trim()) } catch { /* continue */ }
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fenceMatch) { try { return JSON.parse(fenceMatch[1].trim()) } catch { /* continue */ } }
  const braceMatch = text.match(/\{[\s\S]*\}/)
  if (braceMatch) { try { return JSON.parse(braceMatch[0]) } catch { /* continue */ } }
  throw new Error(`Failed to extract JSON from response: ${text.slice(0, 300)}`)
}

/**
 * Validate and fix the LLM response, using our own parameter evaluation as ground truth.
 */
function sanitizeAnalysis(raw, paramEval) {
  const result = { ...raw }
  const violations = Object.entries(paramEval).filter(([k, ev]) =>
    ['ph', 'turbidity', 'tds', 'temperature'].includes(k) && !ev.safe
  )
  const allSafe = violations.length === 0

  // --- Ground truth override for risk/safety ---
  // If all parameters are within safe ranges, the water IS safe. Period.
  if (allSafe) {
    if (['critical', 'high'].includes(result.overallRisk)) {
      result.overallRisk = 'safe'
    }
    result.safeToConsume = true
  } else {
    // If there are violations, water is NOT safe
    result.safeToConsume = false
    const validRisks = ['critical', 'high', 'medium', 'low', 'safe']
    if (!validRisks.includes(result.overallRisk) || result.overallRisk === 'safe') {
      result.overallRisk = violations.some(([, v]) => v.status === 'critical') ? 'critical' : 'high'
    }
  }

  // Ensure confidence is a number
  result.confidence = Number(result.confidence)
  if (!Number.isFinite(result.confidence) || result.confidence < 0 || result.confidence > 100) {
    result.confidence = allSafe ? 95 : 85
  }

  // Ensure text fields
  if (typeof result.summary !== 'string' || result.summary.length < 5) {
    result.summary = allSafe
      ? 'All water quality parameters are within safe ranges. Water is suitable for consumption.'
      : `Water quality issue detected: ${violations.map(([p]) => p).join(', ')} outside safe range.`
  }
  if (typeof result.trendAnalysis !== 'string' || result.trendAnalysis.length < 5) {
    result.trendAnalysis = 'Insufficient historical data for detailed trend analysis.'
  }

  // Clean parameterInsights — only the 4 valid keys, force status from our evaluation
  const validParams = ['ph', 'turbidity', 'tds', 'temperature']
  const cleanedInsights = {}
  for (const key of validParams) {
    const llmInsight = result.parameterInsights?.[key]
    const ev = paramEval[key]
    cleanedInsights[key] = {
      // Use OUR evaluated status as ground truth, not the LLM's
      status: ev?.status || 'normal',
      detail: (llmInsight && typeof llmInsight.detail === 'string' && llmInsight.detail.length > 3)
        ? llmInsight.detail
        : buildDefaultDetail(key, ev),
    }
  }
  result.parameterInsights = cleanedInsights

  // Ensure contaminationSources is valid
  if (!Array.isArray(result.contaminationSources) || result.contaminationSources.length === 0) {
    result.contaminationSources = allSafe
      ? [{ source: 'No contamination detected', likelihood: 'low', reasoning: 'All parameters are within WHO recommended safe limits.' }]
      : [{ source: 'Unidentified contamination', likelihood: 'medium', reasoning: `Parameters outside safe range: ${violations.map(([p]) => p).join(', ')}` }]
  }
  result.contaminationSources = result.contaminationSources
    .filter(s => s && typeof s === 'object' && typeof s.source === 'string')
    .map(s => ({
      source: s.source,
      likelihood: ['high', 'medium', 'low'].includes(s.likelihood) ? s.likelihood : 'medium',
      reasoning: typeof s.reasoning === 'string' ? s.reasoning : '',
    }))

  // Ensure recommendations
  if (!Array.isArray(result.recommendations)) result.recommendations = []
  result.recommendations = result.recommendations.filter(r => typeof r === 'string' && r.length > 0)
  if (result.recommendations.length === 0) {
    result.recommendations = allSafe
      ? [
          'Water is safe for drinking, cooking, and bathing without any treatment.',
          'Continue using your existing home water filter or RO system for optimal taste.',
          'Run taps for 30 seconds before first use each morning to flush stagnant pipe water.',
          'Schedule routine cleaning of your water storage tank every 6 months.',
        ]
      : [
          'DO NOT drink or cook with this water until values return to safe range — use bottled water.',
          'If you must use this water, boil it for at least 10 minutes before consumption.',
          'Avoid bathing with this water if skin irritation occurs; use stored safe water instead.',
          'Check your home plumbing for corroded pipes, leaking joints, or rusty fittings.',
          'Contact your municipal water supply authority to report the issue and request testing.',
        ]
  }

  return result
}

function buildDefaultDetail(param, ev) {
  if (!ev || ev.value == null) return `No data available for ${param}.`
  const range = SAFE_RANGES[param]
  const unit = param === 'turbidity' ? ' NTU' : param === 'tds' ? ' ppm' : param === 'temperature' ? '°C' : ''
  if (ev.safe) {
    return `${param === 'ph' ? 'pH' : param === 'tds' ? 'TDS' : param} at ${ev.value}${unit} is within the safe range of ${range.min}–${range.max}${unit}.`
  }
  return `${param === 'ph' ? 'pH' : param === 'tds' ? 'TDS' : param} at ${ev.value}${unit} is outside the safe range of ${range.min}–${range.max}${unit} (${ev.deviation}% deviation).`
}

/**
 * Call Ollama API to analyze water quality data.
 */
export async function analyzeWaterQuality({
  latestReading,
  historyWindow = [],
  thresholdAlert = null,
  ollamaUrl,
  model,
  signal,
}) {
  const baseUrl = ollamaUrl || import.meta.env.VITE_OLLAMA_URL || DEFAULT_OLLAMA_URL
  const modelName = model || import.meta.env.VITE_OLLAMA_MODEL || DEFAULT_MODEL

  // Step 1: Evaluate parameters against safe ranges (ground truth)
  const paramEval = evaluateParameters(latestReading)

  // Step 2: Build prompt with pre-evaluated data
  const { systemInstruction, userPrompt } = buildPrompt(latestReading, historyWindow, thresholdAlert, paramEval)

  const url = `${baseUrl}/api/chat`

  const body = {
    model: modelName,
    messages: [
      { role: 'system', content: systemInstruction },
      { role: 'user', content: userPrompt },
    ],
    stream: false,
    format: 'json',
    options: {
      temperature: 0.4,
      num_predict: 2048,
    },
  }

  let res
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })
  } catch (err) {
    if (err.name === 'AbortError') throw err
    throw new Error(`Cannot connect to Ollama at ${baseUrl}. Make sure Ollama is running (ollama serve).`)
  }

  if (!res.ok) {
    const errBody = await res.text().catch(() => '')
    throw new Error(`Ollama API error (${res.status}): ${errBody}`)
  }

  const json = await res.json()
  const text = json?.message?.content
  if (!text) throw new Error('Empty response from Ollama')

  // Step 3: Parse and sanitize with ground truth
  const rawAnalysis = extractJSON(text)
  const analysis = sanitizeAnalysis(rawAnalysis, paramEval)

  // Step 4: Attach metadata with sensor snapshot
  analysis._meta = {
    model: modelName,
    timestamp: Date.now(),
    readingsAnalyzed: historyWindow.length,
    totalDuration: json?.total_duration ? `${(json.total_duration / 1e9).toFixed(1)}s` : null,
    evalCount: json?.eval_count ?? null,
    sensorSnapshot: {
      ph: latestReading.ph,
      turbidity: latestReading.turbidity,
      tds: latestReading.tds,
      temperature: latestReading.temperature,
      conductivity: latestReading.conductivity ?? null,
    },
    parameterEvaluation: paramEval,
  }

  return analysis
}
