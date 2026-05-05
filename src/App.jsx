import { useState, useEffect, useMemo, useCallback } from 'react'
import { createDataStream } from '@/lib/dataSource.js'
import { analyzeWaterQuality } from '@/lib/aiAnalysisService.js'
import { Button } from '@/components/ui/button.jsx'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.jsx'
import { Badge } from '@/components/ui/badge.jsx'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert.jsx'
import { Progress } from '@/components/ui/progress.jsx'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs.jsx'
import Gauge from '@/components/Gauge.jsx'
import HistoricalChart from '@/components/HistoricalChart.jsx'
import AlertsLog from '@/components/AlertsLog.jsx'
import {
  Droplets,
  Shield,
  Brain,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Thermometer,
  Activity,
  Zap,
  Wifi,
  Settings,
  BarChart3,
  Bell,
  MapPin,
  Clock,
  TrendingUp,
  TrendingDown,
  Eye,
  Power,
  Loader2,
  Sparkles,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Info
} from 'lucide-react'
import './App.css'

function App() {
  const [waterQuality, setWaterQuality] = useState({
    ph: null,
    turbidity: null,
    tds: null,
    temperature: null,
    conductivity: null,
    status: 'loading'
  })

  const [alerts, setAlerts] = useState([])
  const [thresholdAlert, setThresholdAlert] = useState(null)
  const [aiAnalysis, setAiAnalysis] = useState(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState(null)
  const [analysisHistory, setAnalysisHistory] = useState([])
  const [history, setHistory] = useState([])
  const [timeRange, setTimeRange] = useState('1m') // 1m | 6m | ytd | 1y | all

  const formatMetric = (value, digits = 1) => {
    const next = Number(value)
    return Number.isFinite(next) ? next.toFixed(digits) : '--'
  }

  const isReadingReady = [waterQuality.ph, waterQuality.turbidity, waterQuality.tds, waterQuality.temperature].every(
    value => Number.isFinite(Number(value))
  )

  // Real-time data updates (mock or API-driven via dataSource)
  useEffect(() => {
    const endpoint = import.meta.env.VITE_DATA_ENDPOINT || '/api/latest'
    const mode = import.meta.env.VITE_DATA_MODE || 'api'
    const stop = createDataStream({
      mode,
      endpoint,
      intervalMs: 3000,
      onData: (reading) => {
        const now = reading.ts ? (typeof reading.ts === 'string' ? Date.parse(reading.ts) : reading.ts) : Date.now()
        setWaterQuality(prev => ({
          ...prev,
          ph: Number(reading.ph),
          turbidity: Number(reading.turbidity),
          tds: Number(reading.tds),
          temperature: Number(reading.temperature),
          conductivity: reading.conductivity == null ? null : Number(reading.conductivity),
        }))
        setHistory(prev => {
          const point = {
            ts: now,
            time: new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            ph: Number(reading.ph),
            turbidity: Number(reading.turbidity),
            tds: Number(reading.tds),
            temperature: Number(reading.temperature),
          }
          const next = [...prev, point]
          return next.slice(-500)
        })
      },
    })
    return () => stop && stop()
  }, [])

  // Check water quality and trigger alerts
  useEffect(() => {
    const checkQuality = () => {
      const ph = parseFloat(waterQuality.ph)
      const turbidity = parseFloat(waterQuality.turbidity)
      const tds = parseInt(waterQuality.tds)

      if (![ph, turbidity, tds].every(Number.isFinite)) {
        setWaterQuality(prev => (prev.status === 'loading' ? prev : { ...prev, status: 'loading' }))
        setThresholdAlert(null)
        return
      }

      let source = 'Unknown'
      let suggestions = []
      let confidence = 0

      if (ph < 6.5 || ph > 8.5 || turbidity > 5 || tds > 500) {

        if (ph < 6.5) {
          source = 'Acidic Contamination (e.g., Industrial Discharge, Acid Rain)'
          suggestions = [
            'DO NOT CONSUME WATER. It is highly acidic and can cause severe health issues.',
            'Immediately contact your local water authority and report the issue.',
            'Consider using an alkaline water filter or treatment system for emergency use, but avoid direct consumption.',
            'Boil water for at least 10 minutes if no other source is available, but this may not neutralize acidity.'
          ]
          confidence = Math.floor(Math.random() * 10) + 90 // High confidence
        } else if (ph > 8.5) {
          source = 'Alkaline Contamination (e.g., Sewage Leakage, Chemical Runoff)'
          suggestions = [
            'DO NOT CONSUME WATER. High alkalinity can be harmful and indicates contamination.',
            'Report to municipal authorities for immediate investigation.',
            'If absolutely necessary, boil water for 10-15 minutes to kill bacteria, but chemical contaminants will remain.',
            'Seek alternative water sources for drinking and cooking until the issue is resolved.'
          ]
          confidence = Math.floor(Math.random() * 10) + 90 // High confidence
        } else if (turbidity > 5) {
          source = 'Particulate Contamination (e.g., Sediment, Soil Runoff, Pipe Corrosion)'
          suggestions = [
            'DO NOT CONSUME WATER. High turbidity suggests presence of suspended solids and potential pathogens.',
            'Allow water to settle and then filter through a fine cloth or paper filter before boiling, but this is not a complete solution.',
            'Inspect your plumbing for leaks or corrosion, and check the water source for erosion or runoff.',
            'Consider using a portable water filter or bottled water for consumption.'
          ]
          confidence = Math.floor(Math.random() * 10) + 85 // Medium-High confidence
        } else if (tds > 500) {
          source = 'High Mineral/Chemical Contamination (e.g., Industrial Waste, Agricultural Runoff, Saltwater Intrusion)'
          suggestions = [
            'DO NOT CONSUME WATER. High TDS indicates significant dissolved impurities, potentially harmful chemicals.',
            'Contact water utility for detailed analysis and guidance.',
            'Use reverse osmosis (RO) filtration if available, or rely on bottled water.',
            'Avoid using this water for cooking or washing if possible, as it may leave residues or cause skin irritation.'
          ]
          confidence = Math.floor(Math.random() * 10) + 80 // Medium-High confidence
        }

        setWaterQuality(prev => ({ ...prev, status: 'contaminated' }))

        setThresholdAlert({ source, suggestions, confidence })

        const newAlert = {
          id: Date.now(),
          type: 'danger',
          title: 'Water Contamination Detected',
            message: `Predicted source: ${source}`,
            timestamp: new Date().toLocaleTimeString()
          }
          setAlerts(prev => [newAlert, ...prev.slice(0, 4)])
        } else {
          setWaterQuality(prev => {
            if (prev.status === 'contaminated') {
              const newAlert = {
                id: Date.now(),
                type: 'success',
                title: 'Water Quality Restored',
                message: 'Water is safe for consumption.',
                timestamp: new Date().toLocaleTimeString()
              }
              setAlerts(alertsList => [newAlert, ...alertsList.slice(0, 4)])
            }
            return { ...prev, status: 'safe' }
          })
          setThresholdAlert(null)
        }
      }

      checkQuality()
    }, [waterQuality.ph, waterQuality.turbidity, waterQuality.tds])

  // --- Real AI Analysis via Gemini ---
  const handleGetAIAnalysis = useCallback(async () => {
    if (isAnalyzing) return
    setIsAnalyzing(true)
    setAnalysisError(null)
    try {
      const historyWindow = history.slice(-30) // last 30 readings for trend context
      const result = await analyzeWaterQuality({
        latestReading: {
          ph: waterQuality.ph,
          turbidity: waterQuality.turbidity,
          tds: waterQuality.tds,
          temperature: waterQuality.temperature,
          conductivity: waterQuality.conductivity,
        },
        historyWindow,
        thresholdAlert,
      })
      setAiAnalysis(result)
      setAnalysisHistory(prev => [result, ...prev].slice(0, 10)) // keep last 10
    } catch (err) {
      console.error('AI Analysis failed:', err)
      setAnalysisError(err.message)
    } finally {
      setIsAnalyzing(false)
    }
  }, [waterQuality, history, thresholdAlert, isAnalyzing])

  // Helper: risk level color
  const getRiskColor = (risk) => {
    switch (risk) {
      case 'critical': return 'text-red-700 bg-red-50 border-red-200'
      case 'high': return 'text-orange-700 bg-orange-50 border-orange-200'
      case 'medium': return 'text-yellow-700 bg-yellow-50 border-yellow-200'
      case 'low': return 'text-blue-700 bg-blue-50 border-blue-200'
      case 'safe': return 'text-green-700 bg-green-50 border-green-200'
      default: return 'text-gray-700 bg-gray-50 border-gray-200'
    }
  }

  const getRiskBadgeVariant = (risk) => {
    switch (risk) {
      case 'critical': case 'high': return 'destructive'
      case 'medium': return 'outline'
      default: return 'default'
    }
  }

  const getParamStatusIcon = (status) => {
    switch (status) {
      case 'critical': return <XCircle className="h-4 w-4 text-red-600" />
      case 'warning': return <AlertTriangle className="h-4 w-4 text-yellow-600" />
      case 'normal': return <CheckCircle className="h-4 w-4 text-green-600" />
      default: return <Info className="h-4 w-4 text-gray-400" />
    }
  }

  // Filter history based on selected range (approximate by last N points)
  const filteredHistory = useMemo(() => {
    const now = Date.now()
    const windowsMs = {
      '1m': 1 * 60 * 1000,
      '6m': 6 * 60 * 1000,
      '15m': 15 * 60 * 1000,
      'all': Number.POSITIVE_INFINITY,
    }
    const win = windowsMs[timeRange] ?? windowsMs['1m']
    if (!Number.isFinite(win)) return history
    const cutoff = now - win
    return history.filter(p => (p.ts ?? now) >= cutoff)
  }, [history, timeRange])

  // Map alerts to compact log items for the Classic View
  const alertsLog = useMemo(() =>
    alerts.slice(0, 5).map((a, idx) => ({
      id: a.id || idx,
      time: a.timestamp,
      severity: a.type === 'danger' ? 'critical' : 'warning',
      text: a.title,
      value: /TDS|ppm/.test(a.message) ? `${waterQuality.tds} ppm` : /pH/i.test(a.message) ? `${waterQuality.ph}` : /Turbidity|NTU/.test(a.message) ? `${waterQuality.turbidity} NTU` : undefined,
    })),
  [alerts, waterQuality.ph, waterQuality.turbidity, waterQuality.tds])

  const getStatusColor = (status) => {
    switch (status) {
      case 'safe': return 'text-green-600'
      case 'contaminated': return 'text-red-600'
      case 'loading': return 'text-yellow-600'
      default: return 'text-yellow-600'
    }
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case 'safe': return <CheckCircle className="h-5 w-5 text-green-600" />
      case 'contaminated': return <XCircle className="h-5 w-5 text-red-600" />
      case 'loading': return <AlertTriangle className="h-5 w-5 text-yellow-600" />
      default: return <AlertTriangle className="h-5 w-5 text-yellow-600" />
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-cyan-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center sm:h-16 py-3">
            <div className="flex items-center space-x-3">
              <div className="bg-blue-600 p-2 rounded-lg">
                <Droplets className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">AquaGuardian</h1>
                <p className="text-sm text-gray-500">Leveraging AI for Water Quality Monitoring</p>
              </div>
            </div>
      <div className="flex items-center flex-wrap gap-2 sm:gap-4">
              <Badge
                variant={waterQuality.status === 'contaminated' ? 'destructive' : waterQuality.status === 'safe' ? 'default' : 'outline'}
              >
                {waterQuality.status === 'safe' ? 'System Online' : waterQuality.status === 'contaminated' ? 'Alert Active' : 'Connecting...'}
              </Badge>
              <Button variant="outline" size="sm">
        <Settings className="h-4 w-4 mr-2" />
        <span className="hidden sm:inline">Settings</span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Hero Section */}
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 mb-4">
            Protecting Your Water Supply with AI-Powered Monitoring
          </h2>
          <p className="text-base sm:text-xl text-gray-600 max-w-3xl mx-auto">
            Real-time water quality analysis, contamination prevention, and intelligent source identification 
            to ensure safe water for your home and community.
          </p>
        </div>

        {/* Real-time Status */}
        <div className="mb-8">
          <Card className="border-l-4 border-l-blue-600">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  {getStatusIcon(waterQuality.status)}
                  <CardTitle className={`text-lg ${getStatusColor(waterQuality.status)}`}>
                    Water Status: {waterQuality.status.toUpperCase()}
                  </CardTitle>
                </div>
                <div className="flex items-center space-x-4">
                  <div className="flex items-center space-x-2">
                    <Wifi className="h-4 w-4 text-green-600" />
                    <span className="text-sm font-medium">Connected</span>
                  </div>
                </div>
              </div>
            </CardHeader>
          </Card>
        </div>

        <Tabs defaultValue="classic" className="space-y-6">
          <TabsList className="w-full overflow-x-auto no-scrollbar">
            <TabsTrigger value="classic">Classic View</TabsTrigger>
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="ai-insights">AI Insights</TabsTrigger>
              
              {/* <TabsTrigger value="monitoring">Live Monitoring</TabsTrigger> */}
            </TabsList>

            {/* Classic View Tab (screenshot-like) */}
            <TabsContent value="classic" className="space-y-6">
              {/* Row 1: four gauges side-by-side */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {/* Gauges */}
              <Card>
                <CardHeader className="pb-0"><CardTitle>pH</CardTitle></CardHeader>
                <CardContent className="pt-2">
                  <Gauge
                    value={isReadingReady ? waterQuality.ph : undefined}
                    min={0}
                    max={14}
                    unit=""
                    label="pH"
                    ticks={[0, 5, 10, 14]}
                    arcPadding={18}
                    segmentCount={4}
                    colors={{ from: '#22d3ee', to: '#34d399' }}
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-0"><CardTitle>Turbidity</CardTitle></CardHeader>
                <CardContent className="pt-2">
                  <Gauge
                    value={isReadingReady ? waterQuality.turbidity : undefined}
                    min={0}
                    max={50}
                    unit="NTU"
                    label="Turbidity"
                    ticks={[0, 10, 20, 30, 40, 50]}
                    arcPadding={18}
                    segmentCount={5}
                    colors={{ from: '#a7f3d0', to: '#84cc16' }}
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-0"><CardTitle>TDS</CardTitle></CardHeader>
                <CardContent className="pt-2">
                  <Gauge
                    value={isReadingReady ? waterQuality.tds : undefined}
                    min={0}
                    max={1000}
                    unit="ppm"
                    label="TDS"
                    ticks={[0, 250, 500, 750, 1000]}
                    arcPadding={18}
                    segmentCount={5}
                    colors={{ from: '#34d399', to: '#10b981' }}
                  />
                </CardContent>
              </Card>
              {/* Temperature */}
              <Card>
                <CardHeader className="pb-0"><CardTitle>Temperature</CardTitle></CardHeader>
                <CardContent className="pt-2">
                  <Gauge
                    value={isReadingReady ? waterQuality.temperature : undefined}
                    min={0}
                    max={60}
                    unit="°C"
                    label="Temperature"
                    ticks={[0, 15, 30, 45, 60]}
                    arcPadding={18}
                    segmentCount={5}
                    colors={{ from: '#60a5fa', to: '#06b6d4' }}
                  />
                </CardContent>
              </Card>
            </div>

            {/* Row 2: Historical Data — 4 charts in a 2×2 grid */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <CardTitle>Historical Data</CardTitle>
                  <div className="flex items-center gap-2">
                    <div className="hidden sm:block text-xs text-gray-500 mr-1">Range</div>
                    <div className="bg-muted rounded-md p-1 flex items-center gap-1 overflow-x-auto no-scrollbar">
                      {[
                        { key: '1m', label: '1m' },
                        { key: '6m', label: '6m' },
                        { key: '15m', label: '15m' },
                        { key: 'all', label: 'All' },
                      ].map(opt => (
                        <Button
                          key={opt.key}
                          size="sm"
                          variant={timeRange === opt.key ? 'default' : 'outline'}
                          onClick={() => setTimeRange(opt.key)}
                          className="px-2.5"
                        >
                          {opt.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <HistoricalChart data={filteredHistory} />
              </CardContent>
            </Card>

            {/* AI Insights + Threshold Alerts */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Threshold Alert (instant, rule-based) */}
              <Card className="lg:col-start-3">
                <CardHeader>
                  <CardTitle className="text-sm flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4" />
                    Threshold Alerts
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {thresholdAlert ? (
                    <div className="space-y-2 text-sm">
                      <div className="font-semibold text-red-700">⚠ Anomaly Detected</div>
                      <div className="text-gray-700">{thresholdAlert.source}</div>
                      <div className="text-xs text-gray-500">Rule confidence: {thresholdAlert.confidence}%</div>
                    </div>
                  ) : (
                    <div className="text-sm text-green-700 flex items-center gap-1">
                      <ShieldCheck className="h-4 w-4" />
                      All parameters within safe range.
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* AI Analysis Summary (Gemini-powered) */}
              {aiAnalysis && (
                <Card className="lg:col-span-2">
                  <CardHeader>
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-purple-600" />
                      AI Analysis
                      <Badge variant={getRiskBadgeVariant(aiAnalysis.overallRisk)} className="ml-auto">
                        {aiAnalysis.overallRisk?.toUpperCase()}
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-gray-700">{aiAnalysis.summary}</p>
                    <p className="text-xs text-gray-400 mt-2">
                      Analyzed at {new Date(aiAnalysis._meta?.timestamp).toLocaleTimeString()} · {aiAnalysis._meta?.model}
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>

          {/* Dashboard Tab */}
          <TabsContent value="dashboard" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Water Quality Metrics */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">pH Level</CardTitle>
                  <Activity className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{waterQuality.ph}</div>
                  <p className="text-xs text-muted-foreground">
                    Normal range: 6.5-8.5
                  </p>
                  <div className="text-2xl font-bold">{formatMetric(waterQuality.ph)}</div>
                  <p className="text-xs text-muted-foreground">
                    Normal range: 6.5-8.5
                  </p>
                  <Progress
                    value={Number.isFinite(Number(waterQuality.ph)) ? ((Number(waterQuality.ph) - 6.5) / 2) * 100 : 0}
                    className="mt-2"
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Turbidity</CardTitle>
                  <Eye className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatMetric(waterQuality.turbidity)} NTU</div>
                  <p className="text-xs text-muted-foreground">
                    Safe limit: &lt; 5 NTU
                  </p>
                  <Progress
                    value={Number.isFinite(Number(waterQuality.turbidity)) ? (Number(waterQuality.turbidity) / 50) * 100 : 0}
                    className="mt-2"
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">TDS</CardTitle>
                  <BarChart3 className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatMetric(waterQuality.tds, 0)} ppm</div>
                  <p className="text-xs text-muted-foreground">
                    Safe limit: &lt; 500 ppm
                  </p>
                  <Progress
                    value={Number.isFinite(Number(waterQuality.tds)) ? (Number(waterQuality.tds) / 1000) * 100 : 0}
                    className="mt-2"
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Temperature</CardTitle>
                  <Thermometer className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatMetric(waterQuality.temperature)}°C</div>
                  <p className="text-xs text-muted-foreground">
                    Optimal: 20-25°C
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Conductivity</CardTitle>
                  <Zap className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{formatMetric(waterQuality.conductivity, 0)} μS/cm</div>
                  <p className="text-xs text-muted-foreground">
                    Normal: 200-800 μS/cm
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">System Status</CardTitle>
                  <Shield className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className={`text-2xl font-bold ${getStatusColor(waterQuality.status)}`}>
                    {waterQuality.status === 'loading' ? 'CONNECTING' : waterQuality.status.toUpperCase()}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Last updated: {isReadingReady ? new Date().toLocaleTimeString() : 'Waiting for API data'}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Quick Actions */}
            <Card>
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
                <CardDescription>
                  Control your AquaGuardian system
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-4">
                <Button variant="outline">
                  <BarChart3 className="h-4 w-4 mr-2" />
                  View Reports
                </Button>
                <Button variant="outline">
                  <Bell className="h-4 w-4 mr-2" />
                  Test Alerts
                </Button>
                <Button variant="outline">
                  <Settings className="h-4 w-4 mr-2" />
                  Calibrate Sensors
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Live Monitoring Tab */}
          {/* <TabsContent value="monitoring" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Real-time Sensor Data</CardTitle>
                  <CardDescription>
                    Live readings from your water monitoring sensors
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="font-medium">pH Level</span>
                      <span className="text-lg font-bold">{formatMetric(waterQuality.ph)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="font-medium">Turbidity</span>
                      <span className="text-lg font-bold">{formatMetric(waterQuality.turbidity)} NTU</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="font-medium">TDS</span>
                      <span className="text-lg font-bold">{formatMetric(waterQuality.tds, 0)} ppm</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="font-medium">Temperature</span>
                      <span className="text-lg font-bold">{formatMetric(waterQuality.temperature)}°C</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="font-medium">Conductivity</span>
                      <span className="text-lg font-bold">{formatMetric(waterQuality.conductivity, 0)} μS/cm</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>System Controls</CardTitle>
                  <CardDescription>
                    Monitor and control your water system
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Auto-Protection</span>
                    <Badge variant="default">ENABLED</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Data Logging</span>
                    <Badge variant="default">ACTIVE</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Network Status</span>
                    <Badge variant="default">CONNECTED</Badge>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Historical Trends</CardTitle>
                <CardDescription>
                  Water quality trends over the past 24 hours
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-center py-8 text-gray-500">
                  <BarChart3 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Historical charts would be displayed here</p>
                  <p className="text-sm">Integration with charting library required</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent> */}

          {/* AI Insights Tab */}
          <TabsContent value="ai-insights" className="space-y-6">
            {/* Action Bar */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Brain className="h-5 w-5" />
                  <span>AI-Powered Water Analysis</span>
                </CardTitle>
                <CardDescription>
                  Powered by Ollama (local AI) — analyzes current readings with historical trend context
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <Button
                    size="lg"
                    onClick={handleGetAIAnalysis}
                    disabled={isAnalyzing || !isReadingReady}
                    className="bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white shadow-lg"
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-5 w-5 mr-2" />
                        Get AI Analysis
                      </>
                    )}
                  </Button>
                  <div className="text-sm text-gray-500">
                    {!isReadingReady && <span className="text-yellow-600">Waiting for sensor data...</span>}
                    {isReadingReady && !aiAnalysis && <span>Click to analyze current water quality with AI</span>}
                    {aiAnalysis && (
                      <span>
                        Last analysis: {new Date(aiAnalysis._meta?.timestamp).toLocaleTimeString()}
                        {' · '}{aiAnalysis._meta?.model}
                        {aiAnalysis._meta?.totalDuration && ` · ${aiAnalysis._meta.totalDuration}`}
                      </span>
                    )}
                  </div>
                </div>

                {analysisError && (
                  <Alert variant="destructive" className="mt-4">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Analysis Failed</AlertTitle>
                    <AlertDescription>{analysisError}</AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>

            {/* Threshold Alert (always-on, instant) */}
            {thresholdAlert && (
              <Alert variant="destructive">
                <ShieldAlert className="h-4 w-4" />
                <AlertTitle>Threshold Alert Active</AlertTitle>
                <AlertDescription>
                  {thresholdAlert.source} (Rule confidence: {thresholdAlert.confidence}%)
                </AlertDescription>
              </Alert>
            )}

            {/* AI Analysis Results */}
            {aiAnalysis && (
              <>
                {/* Overall Risk + Summary */}
                <Card className={`border-2 ${getRiskColor(aiAnalysis.overallRisk)}`}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2">
                        {aiAnalysis.safeToConsume ? (
                          <ShieldCheck className="h-6 w-6 text-green-600" />
                        ) : (
                          <ShieldAlert className="h-6 w-6 text-red-600" />
                        )}
                        AI Risk Assessment
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <Badge variant={getRiskBadgeVariant(aiAnalysis.overallRisk)} className="text-sm px-3 py-1">
                          {aiAnalysis.overallRisk?.toUpperCase()} RISK
                        </Badge>
                        <Badge variant="outline">{aiAnalysis.confidence}% confidence</Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-base">{aiAnalysis.summary}</p>

                    {!aiAnalysis.safeToConsume && (
                      <Alert variant="destructive">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle>DO NOT CONSUME</AlertTitle>
                        <AlertDescription>AI analysis indicates this water is not safe for consumption.</AlertDescription>
                      </Alert>
                    )}

                    {aiAnalysis.safeToConsume && (
                      <div className="flex items-center gap-2 text-green-700 font-medium">
                        <CheckCircle className="h-5 w-5" />
                        Safe for consumption
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Sensor Snapshot — values at time of analysis */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Activity className="h-4 w-4" />
                      Sensor Readings at Time of Analysis
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {[
                        { label: 'pH', value: aiAnalysis._meta?.sensorSnapshot?.ph, unit: '', safe: '6.5–8.5' },
                        { label: 'Turbidity', value: aiAnalysis._meta?.sensorSnapshot?.turbidity, unit: ' NTU', safe: '< 5' },
                        { label: 'TDS', value: aiAnalysis._meta?.sensorSnapshot?.tds, unit: ' ppm', safe: '< 500' },
                        { label: 'Temperature', value: aiAnalysis._meta?.sensorSnapshot?.temperature, unit: '°C', safe: '15–35' },
                      ].map(metric => (
                        <div key={metric.label} className="bg-gray-50 rounded-lg p-3 text-center">
                          <p className="text-xs text-gray-500 mb-1">{metric.label}</p>
                          <p className="text-xl font-bold text-gray-900">
                            {metric.value != null ? `${Number(metric.value).toFixed(1)}${metric.unit}` : '--'}
                          </p>
                          <p className="text-xs text-gray-400">Safe: {metric.safe}</p>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Trend Analysis */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <TrendingUp className="h-5 w-5" />
                        Trend Analysis
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-gray-700">{aiAnalysis.trendAnalysis}</p>
                    </CardContent>
                  </Card>

                  {/* Parameter Insights — only render the 4 valid params */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Activity className="h-5 w-5" />
                        Parameter Insights
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {['ph', 'turbidity', 'tds', 'temperature'].map(param => {
                        const insight = aiAnalysis.parameterInsights?.[param]
                        if (!insight) return null
                        return (
                          <div key={param} className="flex items-start gap-2">
                            {getParamStatusIcon(insight.status)}
                            <div>
                              <span className="font-medium text-sm capitalize">{param === 'ph' ? 'pH' : param === 'tds' ? 'TDS' : param}</span>
                              <p className="text-xs text-gray-600">{insight.detail}</p>
                            </div>
                          </div>
                        )
                      })}
                    </CardContent>
                  </Card>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Contamination Sources (from AI) */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Identified Contamination Sources</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {aiAnalysis.contaminationSources?.length > 0 ? (
                        aiAnalysis.contaminationSources.map((src, i) => (
                          <div key={i} className="border rounded-lg p-3">
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-medium text-sm">{src.source}</span>
                              <Badge variant={src.likelihood === 'high' ? 'destructive' : src.likelihood === 'medium' ? 'outline' : 'default'}>
                                {src.likelihood}
                              </Badge>
                            </div>
                            <p className="text-xs text-gray-600">{src.reasoning}</p>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-gray-500">No contamination sources identified.</p>
                      )}
                    </CardContent>
                  </Card>

                  {/* Recommendations */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">AI Recommendations</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2">
                        {aiAnalysis.recommendations?.map((rec, i) => (
                          <li key={i} className="flex items-start gap-2 text-sm">
                            <span className="text-blue-600 mt-0.5 font-bold">{i + 1}.</span>
                            <span className="text-gray-700">{rec}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                </div>

                {/* Analysis Metadata */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <Info className="h-4 w-4" />
                      Analysis Metadata
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                      <div>
                        <span className="text-gray-500">Model</span>
                        <p className="font-medium">{aiAnalysis._meta?.model}</p>
                      </div>
                      <div>
                        <span className="text-gray-500">Analyzed At</span>
                        <p className="font-medium">{new Date(aiAnalysis._meta?.timestamp).toLocaleTimeString()}</p>
                      </div>
                      <div>
                        <span className="text-gray-500">Readings Analyzed</span>
                        <p className="font-medium">{aiAnalysis._meta?.readingsAnalyzed} data points</p>
                      </div>
                      <div>
                        <span className="text-gray-500">Inference Time</span>
                        <p className="font-medium">{aiAnalysis._meta?.totalDuration ?? 'N/A'}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}

            {/* Empty State — no analysis yet */}
            {!aiAnalysis && !isAnalyzing && (
              <Card>
                <CardContent className="text-center py-12">
                  <Brain className="h-16 w-16 text-purple-300 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-700 mb-2">No Analysis Yet</h3>
                  <p className="text-gray-500 max-w-md mx-auto">
                    Click "Get AI Analysis" above to run an AI-powered analysis of your current
                    water quality data with historical trend context.
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Loading skeleton */}
            {isAnalyzing && (
              <Card>
                <CardContent className="text-center py-12">
                  <Loader2 className="h-12 w-12 text-purple-500 mx-auto mb-4 animate-spin" />
                  <h3 className="text-lg font-semibold text-gray-700 mb-2">Analyzing Water Quality...</h3>
                  <p className="text-gray-500">
                    Ollama ({import.meta.env.VITE_OLLAMA_MODEL || 'llama3:8b'}) is evaluating {history.length} data points with trend analysis
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Analysis History */}
            {analysisHistory.length > 1 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    Analysis History
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {analysisHistory.map((entry, i) => (
                      <div
                        key={entry._meta?.timestamp || i}
                        className={`flex items-center justify-between p-2 rounded text-sm ${
                          i === 0 ? 'bg-purple-50 border border-purple-200' : 'bg-gray-50'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Badge variant={getRiskBadgeVariant(entry.overallRisk)} className="text-xs">
                            {entry.overallRisk}
                          </Badge>
                          <span className="text-gray-700 truncate max-w-xs">{entry.summary}</span>
                        </div>
                        <span className="text-xs text-gray-500 whitespace-nowrap ml-2">
                          {new Date(entry._meta?.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Alerts Tab */}
          <TabsContent value="alerts" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Bell className="h-5 w-5" />
                  <span>System Alerts</span>
                </CardTitle>
                <CardDescription>
                  Real-time notifications and system events
                </CardDescription>
              </CardHeader>
              <CardContent>
                {alerts.length > 0 ? (
                  <div className="space-y-3">
                    {alerts.map((alert) => (
                      <Alert key={alert.id} variant={alert.type === 'danger' ? 'destructive' : 'default'}>
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle className="flex items-center justify-between">
                          {alert.title}
                          <span className="text-xs font-normal flex items-center space-x-1">
                            <Clock className="h-3 w-3" />
                            <span>{alert.timestamp}</span>
                          </span>
                        </AlertTitle>
                        <AlertDescription>{alert.message}</AlertDescription>
                      </Alert>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <Bell className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>No recent alerts</p>
                    <p className="text-sm">Your system is running smoothly</p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Alert Settings</CardTitle>
                <CardDescription>
                  Configure notification preferences
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <span>SMS Notifications</span>
                  <Badge variant="default">ENABLED</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span>Email Alerts</span>
                  <Badge variant="default">ENABLED</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span>Push Notifications</span>
                  <Badge variant="default">ENABLED</Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span>Municipal Authority Alerts</span>
                  <Badge variant="default">ENABLED</Badge>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Hardware Tab */}
          {/* <TabsContent value="hardware" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Hardware Components</CardTitle>
                <CardDescription>
                  AquaGuardian system hardware specifications and status
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <h4 className="font-semibold">Sensors</h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span>pH Sensor</span>
                        <Badge variant="default">Online</Badge>
                      </div>
                      <div className="flex justify-between">
                        <span>Turbidity Sensor</span>
                        <Badge variant="default">Online</Badge>
                      </div>
                      <div className="flex justify-between">
                        <span>TDS Meter</span>
                        <Badge variant="default">Online</Badge>
                      </div>
                      <div className="flex justify-between">
                        <span>Temperature Probe</span>
                        <Badge variant="default">Online</Badge>
                      </div>
                      <div className="flex justify-between">
                        <span>Conductivity Sensor</span>
                        <Badge variant="default">Online</Badge>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h4 className="font-semibold">Control Systems</h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span>ESP32 Controller</span>
                        <Badge variant="default">Active</Badge>
                      </div>
                      <div className="flex justify-between">
                        <span>Relay Module</span>
                        <Badge variant="default">Ready</Badge>
                      </div>
                      <div className="flex justify-between">
                        <span>Wi-Fi Module</span>
                        <Badge variant="default">Connected</Badge>
                      </div>
                      <div className="flex justify-between">
                        <span>Power Supply</span>
                        <Badge variant="default">Stable</Badge>
                      </div>
                      <div className="flex justify-between">
                        <span>Battery Backup</span>
                        <Badge variant="default">85%</Badge>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Installation Guide</CardTitle>
                <CardDescription>
                  Step-by-step hardware setup instructions
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="border-l-4 border-blue-500 pl-4">
                    <h4 className="font-semibold">1. Sensor Installation</h4>
                    <p className="text-sm text-gray-600">
                      Install sensors near the water tank inlet. Ensure pH and turbidity sensors are submerged properly.
                    </p>
                  </div>
                  <div className="border-l-4 border-blue-500 pl-4">
                    <h4 className="font-semibold">2. Controller Setup</h4>
                    <p className="text-sm text-gray-600">
                      Connect ESP32 controller to sensors and configure Wi-Fi settings for cloud connectivity.
                    </p>
                  </div>
                  <div className="border-l-4 border-blue-500 pl-4">
                    <h4 className="font-semibold">3. Pump Integration</h4>
                    <p className="text-sm text-gray-600">
                      Wire relay module to water pump control circuit for automatic shutdown capability.
                    </p>
                  </div>
                  <div className="border-l-4 border-blue-500 pl-4">
                    <h4 className="font-semibold">4. Power & Backup</h4>
                    <p className="text-sm text-gray-600">
                      Connect main power supply and battery backup for uninterrupted operation.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Technical Specifications</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
                  <div>
                    <h4 className="font-semibold mb-2">Operating Conditions</h4>
                    <ul className="space-y-1 text-gray-600">
                      <li>Temperature: -10°C to 60°C</li>
                      <li>Humidity: 0-95% RH</li>
                      <li>IP Rating: IP65 (sensors)</li>
                      <li>Power: 12V DC, 2A</li>
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold mb-2">Measurement Ranges</h4>
                    <ul className="space-y-1 text-gray-600">
                      <li>pH: 0-14 (±0.1 accuracy)</li>
                      <li>Turbidity: 0-1000 NTU</li>
                      <li>TDS: 0-2000 ppm</li>
                      <li>Temperature: -10°C to 80°C</li>
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent> */}
        </Tabs>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <div className="flex items-center justify-center space-x-2 mb-4">
              <div className="bg-blue-600 p-2 rounded-lg">
                <Droplets className="h-5 w-5 text-white" />
              </div>
              <span className="text-lg font-bold text-gray-900">AquaGuardian</span>
            </div>
            <p className="text-gray-600 mb-4">
              Intelligent Water Monitoring & Contamination Prevention System
            </p>
            <p className="text-sm text-gray-500">
              Protecting communities through AI-powered water quality monitoring
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default App


