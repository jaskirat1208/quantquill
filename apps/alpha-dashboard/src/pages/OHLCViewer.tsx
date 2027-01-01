import React, { useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Collapse,
  CircularProgress,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import {
  Cancel,
  ExpandLess,
  ExpandMore,
  ShowChart,
} from '@mui/icons-material'
import { alpha } from '@mui/material/styles'
import Highcharts from 'highcharts/highstock'
import 'highcharts/highcharts-more'
import { HighchartsReact, type HighchartsReactRefObject } from 'highcharts-react-official'
import {
  getApiErrorMessage,
  instrumentsApi,
  ohlcApi,
  type IndicatorParameters,
  type MassiveTicker,
  type OHLCBar,
  type OHLCIndicators,
} from '../services/api'

const intervals = [
  { label: '1 minute', multiplier: 1, unit: 'minute' },
  { label: '5 minutes', multiplier: 5, unit: 'minute' },
  { label: '15 minutes', multiplier: 15, unit: 'minute' },
  { label: '1 hour', multiplier: 1, unit: 'hour' },
  { label: '1 day', multiplier: 1, unit: 'day' },
  { label: '1 week', multiplier: 1, unit: 'week' },
]

const formatDate = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

type IndicatorVisibility = {
  sma: boolean
  ema: boolean
  rsi: boolean
  macd: boolean
  standardDeviation: boolean
  sigma1: boolean
  sigma2: boolean
  atr: boolean
  keltner: boolean
}

type IndicatorParameterInputs = Record<keyof IndicatorParameters, string>

const defaultIndicatorParameters: IndicatorParameters = {
  sma_period: 20,
  ema_period: 20,
  atr_period: 14,
  keltner_atr_multiplier: 2,
  rsi_period: 14,
  macd_short_period: 12,
  macd_long_period: 26,
  macd_signal_period: 9,
}

const parseIndicatorParameters = (
  inputs: IndicatorParameterInputs
): { ok: true; value: IndicatorParameters } | { ok: false; error: string } => {
  const parsed: IndicatorParameters = {
    sma_period: Number(inputs.sma_period),
    ema_period: Number(inputs.ema_period),
    atr_period: Number(inputs.atr_period),
    keltner_atr_multiplier: Number(inputs.keltner_atr_multiplier),
    rsi_period: Number(inputs.rsi_period),
    macd_short_period: Number(inputs.macd_short_period),
    macd_long_period: Number(inputs.macd_long_period),
    macd_signal_period: Number(inputs.macd_signal_period),
  }
  const { keltner_atr_multiplier: keltnerMultiplier, ...periods } = parsed
  const values = Object.values(periods)
  if (values.some(value => !Number.isInteger(value) || value < 1 || value > 5000)) {
    return { ok: false, error: 'Indicator periods must be whole numbers from 1 to 5000.' }
  }
  if (!Number.isFinite(keltnerMultiplier) || keltnerMultiplier <= 0 || keltnerMultiplier > 10) {
    return { ok: false, error: 'Keltner ATR multiplier must be greater than 0 and no more than 10.' }
  }
  if (parsed.macd_short_period >= parsed.macd_long_period) {
    return { ok: false, error: 'MACD short period must be less than its long period.' }
  }
  return { ok: true, value: parsed }
}

const requiredIndicatorKeys = [
  'sma',
  'ema',
  'rsi',
  'macd',
  'standard_deviation',
  'sigma_1',
  'sigma_2',
  'atr',
  'keltner',
] as const

const isCompleteIndicatorResponse = (value: unknown): value is OHLCIndicators => {
  if (typeof value !== 'object' || value === null) return false
  return requiredIndicatorKeys.every(key => {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    return descriptor !== undefined && Array.isArray(descriptor.value)
  })
}

const OHLCViewer: React.FC = () => {
  const today = new Date()
  const [symbol, setSymbol] = useState('AAPL')
  const [startDate, setStartDate] = useState(() => {
    const date = new Date(today)
    date.setFullYear(date.getFullYear() - 2)
    return formatDate(date)
  })
  const [endDate, setEndDate] = useState(() => formatDate(today))
  const [intervalIndex, setIntervalIndex] = useState(
    intervals.findIndex(interval => interval.unit === 'day')
  )
  const [bars, setBars] = useState<OHLCBar[]>([])
  const [indicators, setIndicators] = useState<OHLCIndicators | null>(null)
  const [visibleIndicators, setVisibleIndicators] = useState<IndicatorVisibility>({
    sma: true,
    ema: true,
    rsi: true,
    macd: true,
    standardDeviation: true,
    sigma1: true,
    sigma2: true,
    atr: true,
    keltner: true,
  })
  const [showIndicators, setShowIndicators] = useState(true)
  const [chartControlsExpanded, setChartControlsExpanded] = useState(false)
  const [indicatorPanelExpanded, setIndicatorPanelExpanded] = useState(false)
  const [indicatorParameterInputs, setIndicatorParameterInputs] =
    useState<IndicatorParameterInputs>({
      sma_period: '20',
      ema_period: '20',
      atr_period: '14',
      keltner_atr_multiplier: '2',
      rsi_period: '14',
      macd_short_period: '12',
      macd_long_period: '26',
      macd_signal_period: '9',
    })
  const [appliedIndicatorParameters, setAppliedIndicatorParameters] =
    useState(defaultIndicatorParameters)
  const [loadedQuery, setLoadedQuery] = useState<{
    symbol: string
    intervalLabel: string
    startDate: string
    endDate: string
  } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [indicatorError, setIndicatorError] = useState('')
  const [requestCancelled, setRequestCancelled] = useState(false)
  const requestController = useRef<AbortController | null>(null)
  const requestId = useRef(0)
  const chartRef = useRef<HighchartsReactRefObject | null>(null)
  const [tickerOptions, setTickerOptions] = useState<MassiveTicker[]>([])
  const [tickerSearchLoading, setTickerSearchLoading] = useState(false)
  const [tickerSearchError, setTickerSearchError] = useState('')
  const [viewportHeight, setViewportHeight] = useState(() => window.innerHeight)

  const selectedInterval = intervals[intervalIndex]
  const chartHeight = Math.max(500, viewportHeight - 300)
  const chartOptions = useMemo<Highcharts.Options>(() => ({
    chart: {
      backgroundColor: 'transparent',
      height: chartHeight,
    },
    title: {
      text: `${loadedQuery?.symbol ?? ''} · ${loadedQuery?.intervalLabel ?? ''}`,
      style: { color: '#334155', fontSize: '16px', fontWeight: '600' },
    },
    credits: { enabled: false },
    rangeSelector: { enabled: false },
    navigator: { enabled: false },
    scrollbar: { enabled: false },
    xAxis: {
      type: 'datetime',
      lineColor: '#cbd5e1',
      tickColor: '#cbd5e1',
      labels: { style: { color: '#64748b' } },
    },
    yAxis: [
      {
        title: { text: 'Price (USD)', style: { color: '#64748b' } },
        top: '0%',
        height: '42%',
        lineWidth: 1,
        labels: { style: { color: '#64748b' } },
        gridLineColor: '#e2e8f0',
      },
      {
        title: {
          text: `RSI (${appliedIndicatorParameters.rsi_period})`,
          style: { color: '#64748b' },
        },
        top: '44%',
        height: '12%',
        offset: 0,
        min: 0,
        max: 100,
        plotLines: [
          { value: 70, color: '#ef4444', width: 1, dashStyle: 'Dash' },
          { value: 30, color: '#10b981', width: 1, dashStyle: 'Dash' },
        ],
        lineWidth: 1,
        labels: { style: { color: '#64748b' } },
        gridLineWidth: 1,
        gridLineColor: '#e2e8f0',
      },
      {
        title: {
          text: `MACD (${appliedIndicatorParameters.macd_short_period}, ${appliedIndicatorParameters.macd_long_period}, ${appliedIndicatorParameters.macd_signal_period})`,
          style: { color: '#64748b' },
        },
        top: '58%',
        height: '14%',
        offset: 0,
        lineWidth: 1,
        labels: { style: { color: '#64748b' } },
        gridLineWidth: 1,
        gridLineColor: '#e2e8f0',
      },
      {
        title: {
          text: 'Standard deviation ($)',
          style: { color: '#64748b' },
        },
        top: '74%',
        height: '12%',
        offset: 0,
        min: 0,
        lineWidth: 1,
        labels: { style: { color: '#64748b' } },
        gridLineWidth: 1,
        gridLineColor: '#e2e8f0',
      },
      {
        title: {
          text: `ATR (${appliedIndicatorParameters.atr_period})`,
          style: { color: '#64748b' },
        },
        top: '88%',
        height: '12%',
        offset: 0,
        min: 0,
        lineWidth: 1,
        labels: { style: { color: '#64748b' } },
        gridLineWidth: 1,
        gridLineColor: '#e2e8f0',
      },
    ],
    legend: { enabled: false },
    tooltip: {
      shared: true,
      xDateFormat: '%A, %b %e, %Y %H:%M',
      valueDecimals: 2,
    },
    plotOptions: {
      candlestick: {
        color: '#ef4444',
        upColor: '#10b981',
        lineColor: '#ef4444',
        upLineColor: '#10b981',
      },
      column: {
        pointPadding: 0,
        groupPadding: 0,
        borderWidth: 0,
      },
    },
    series: [
      {
        type: 'arearange',
        id: 'sigma-2',
        name: `±2σ / Bollinger (${appliedIndicatorParameters.sma_period}, 2)`,
        data: indicators?.sigma_2?.map(point => [point.timestamp, point.lower, point.upper]) ?? [],
        yAxis: 0,
        color: '#fde68a',
        lineColor: '#fcd34d',
        fillOpacity: 0.16,
        lineWidth: 1,
        zIndex: 0,
        marker: { enabled: false },
      },
      {
        type: 'arearange',
        id: 'keltner',
        name: `Keltner (${appliedIndicatorParameters.ema_period}, ${appliedIndicatorParameters.atr_period} × ${appliedIndicatorParameters.keltner_atr_multiplier})`,
        data: indicators?.keltner?.map(point => [point.timestamp, point.lower, point.upper]) ?? [],
        yAxis: 0,
        color: '#f97316',
        fillOpacity: 0.1,
        lineWidth: 0,
        zIndex: 1,
        marker: { enabled: false },
      },
      {
        type: 'arearange',
        id: 'sigma-1',
        name: `±1σ (${appliedIndicatorParameters.sma_period})`,
        data: indicators?.sigma_1?.map(point => [point.timestamp, point.lower, point.upper]) ?? [],
        yAxis: 0,
        color: '#d97706',
        lineColor: '#b45309',
        fillOpacity: 0.28,
        lineWidth: 1,
        lineWidth: 0,
        zIndex: 2,
        marker: { enabled: false },
      },
      {
        type: 'candlestick',
        name: loadedQuery?.symbol ?? '',
        data: bars
          .filter(bar =>
            Number.isFinite(bar.timestamp) &&
            Number.isFinite(bar.open) &&
            Number.isFinite(bar.high) &&
            Number.isFinite(bar.low) &&
            Number.isFinite(bar.close)
          )
          .map(bar => ({
            x: bar.timestamp,
            open: bar.open,
            high: bar.high,
            low: bar.low,
            close: bar.close,
            volume: bar.volume,
          })),
        yAxis: 0,
      },
      {
        type: 'line',
        id: 'sma',
        name: `SMA (${appliedIndicatorParameters.sma_period})`,
        data: indicators?.sma.map(point => [point.timestamp, point.value]) ?? [],
        yAxis: 0,
        color: '#2563eb',
        lineWidth: 2,
        tooltip: { valuePrefix: '$' },
        marker: { enabled: false },
      },
      {
        type: 'line',
        id: 'ema',
        name: `EMA (${appliedIndicatorParameters.ema_period})`,
        data: indicators?.ema.map(point => [point.timestamp, point.value]) ?? [],
        yAxis: 0,
        color: '#f59e0b',
        lineWidth: 2,
        tooltip: { valuePrefix: '$' },
        marker: { enabled: false },
      },
      {
        type: 'line',
        id: 'rsi',
        name: `RSI (${appliedIndicatorParameters.rsi_period})`,
        data: indicators?.rsi.map(point => [point.timestamp, point.value]) ?? [],
        yAxis: 1,
        color: '#8b5cf6',
        lineWidth: 2,
        marker: { enabled: false },
      },
      {
        type: 'line',
        id: 'macd',
        name: `MACD (${appliedIndicatorParameters.macd_short_period}, ${appliedIndicatorParameters.macd_long_period})`,
        data: indicators?.macd.map(point => [point.timestamp, point.value]) ?? [],
        yAxis: 2,
        color: '#0ea5e9',
        lineWidth: 2,
        marker: { enabled: false },
      },
      {
        type: 'line',
        id: 'macd-signal',
        name: `Signal (${appliedIndicatorParameters.macd_signal_period})`,
        data: indicators?.macd.map(point => [point.timestamp, point.signal]) ?? [],
        yAxis: 2,
        color: '#f97316',
        lineWidth: 2,
        marker: { enabled: false },
      },
      {
        type: 'column',
        id: 'macd-histogram',
        name: 'MACD Histogram',
        data: indicators?.macd.map(point => [point.timestamp, point.histogram]) ?? [],
        yAxis: 2,
        color: '#94a3b8',
      },
      {
        type: 'line',
        id: 'standard-deviation',
        name: `Standard deviation (${appliedIndicatorParameters.sma_period})`,
        data: indicators?.standard_deviation?.map(point => [point.timestamp, point.value]) ?? [],
        yAxis: 3,
        color: '#2563eb',
        lineWidth: 2,
        marker: { enabled: false },
      },
      {
        type: 'line',
        id: 'atr',
        name: `ATR (${appliedIndicatorParameters.atr_period})`,
        data: indicators?.atr?.map(point => [point.timestamp, point.value]) ?? [],
        yAxis: 4,
        color: '#f97316',
        lineWidth: 2,
        marker: { enabled: false },
      },
    ],
  }), [
    bars,
    appliedIndicatorParameters,
    chartHeight,
    indicators,
    loadedQuery,
  ])

  useEffect(() => {
    const chart = chartRef.current?.chart
    if (!chart) return

    const visibilityById: Record<string, boolean> = {
      sma: showIndicators && visibleIndicators.sma,
      ema: showIndicators && visibleIndicators.ema,
      rsi: showIndicators && visibleIndicators.rsi,
      macd: showIndicators && visibleIndicators.macd,
      'macd-signal': showIndicators && visibleIndicators.macd,
      'macd-histogram': showIndicators && visibleIndicators.macd,
      'standard-deviation': showIndicators && visibleIndicators.standardDeviation,
      'sigma-1': showIndicators && visibleIndicators.sigma1,
      'sigma-2': showIndicators && visibleIndicators.sigma2,
      atr: showIndicators && visibleIndicators.atr,
      keltner: showIndicators && visibleIndicators.keltner,
    }

    let visibilityChanged = false
    chart.series.forEach(series => {
      const id = series.options.id
      if (typeof id !== 'string' || !(id in visibilityById)) return

      const visible = visibilityById[id]
      if (series.visible !== visible) {
        series.setVisible(visible, false)
        visibilityChanged = true
      }
    })

    if (visibilityChanged) chart.redraw(false)
  }, [bars, indicators, showIndicators, visibleIndicators])

  useEffect(() => {
    const handleResize = () => setViewportHeight(window.innerHeight)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    const search = symbol.trim()
    let active = true

    if (search.length < 2) {
      setTickerOptions([])
      setTickerSearchLoading(false)
      setTickerSearchError('')
      return () => {
        active = false
      }
    }

    setTickerOptions([])
    setTickerSearchError('')
    const timeout = window.setTimeout(() => {
      setTickerSearchLoading(true)
      instrumentsApi.searchMassiveTickers(search, 1, 10)
        .then(response => {
          if (active) setTickerOptions(response.data.tickers)
        })
        .catch(requestError => {
          if (active) {
            setTickerOptions([])
            setTickerSearchError(getApiErrorMessage(requestError, 'Unable to search tickers.'))
          }
        })
        .finally(() => {
          if (active) setTickerSearchLoading(false)
        })
    }, 300)

    return () => {
      active = false
      window.clearTimeout(timeout)
    }
  }, [symbol])

  useEffect(() => () => {
    requestController.current?.abort()
  }, [])

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalizedSymbol = symbol.trim().toUpperCase()
    const parsedParameters = parseIndicatorParameters(indicatorParameterInputs)
    if (!normalizedSymbol) {
      setError('Enter an instrument symbol.')
      return
    }
    if (!parsedParameters.ok) {
      setIndicatorError(parsedParameters.error)
      return
    }
    if (startDate > endDate) {
      setError('Start date must be on or before the end date.')
      return
    }

    setLoading(true)
    setError('')
    setIndicatorError('')
    setRequestCancelled(false)
    setBars([])
    setIndicators(null)
    setLoadedQuery(null)
    const controller = new AbortController()
    const currentRequestId = ++requestId.current
    requestController.current = controller
    try {
      const response = await ohlcApi.getBars(
        normalizedSymbol,
        startDate,
        endDate,
        selectedInterval.multiplier,
        selectedInterval.unit,
        controller.signal
      )
      if (currentRequestId !== requestId.current) return
      setBars(response.data)
      setLoadedQuery({
        symbol: normalizedSymbol,
        intervalLabel: selectedInterval.label,
        startDate,
        endDate,
      })
      try {
        const indicatorResponse = await ohlcApi.getIndicators(
          response.data
            .filter(bar =>
              Number.isFinite(bar.timestamp) &&
              Number.isFinite(bar.high) &&
              Number.isFinite(bar.low) &&
              Number.isFinite(bar.close)
            )
            .map(({ timestamp, high, low, close }) => ({
              timestamp,
              high,
              low,
              close,
            })),
          parsedParameters.value,
          controller.signal
        )
        if (currentRequestId !== requestId.current) return
        if (!isCompleteIndicatorResponse(indicatorResponse.data)) {
          throw new Error('Indicator service response is incomplete. Restart the alpha server to load the new indicator calculations.')
        }
        setIndicators(indicatorResponse.data)
        setAppliedIndicatorParameters(parsedParameters.value)
      } catch (indicatorRequestError) {
        if (currentRequestId !== requestId.current) return
        if (axios.isCancel(indicatorRequestError)) {
          setRequestCancelled(true)
        } else {
          setIndicatorError(getApiErrorMessage(indicatorRequestError, 'Unable to load indicators.'))
        }
      }
    } catch (requestError) {
      if (currentRequestId !== requestId.current) return
      if (axios.isCancel(requestError)) {
        setRequestCancelled(true)
      } else {
        setError(getApiErrorMessage(requestError, 'Unable to load market data.'))
      }
    } finally {
      if (currentRequestId === requestId.current) {
        requestController.current = null
        setLoading(false)
      }
    }
  }

  const handleCancel = () => {
    requestId.current += 1
    requestController.current?.abort()
    requestController.current = null
    setLoading(false)
    setRequestCancelled(true)
  }

  const updateIndicatorParameter = (
    parameter: keyof IndicatorParameterInputs,
    value: string
  ) => {
    setIndicatorParameterInputs(current => ({
      ...current,
      [parameter]: value,
    }))
  }

  const handleApplyIndicatorParameters = async () => {
    if (bars.length === 0) return

    const parsedParameters = parseIndicatorParameters(indicatorParameterInputs)
    if (!parsedParameters.ok) {
      setIndicatorError(parsedParameters.error)
      return
    }

    setLoading(true)
    setIndicatorError('')
    setRequestCancelled(false)
    const controller = new AbortController()
    const currentRequestId = ++requestId.current
    requestController.current = controller
    try {
      const response = await ohlcApi.getIndicators(
        bars
          .filter(bar =>
            Number.isFinite(bar.timestamp) &&
            Number.isFinite(bar.high) &&
            Number.isFinite(bar.low) &&
            Number.isFinite(bar.close)
          )
          .map(({ timestamp, high, low, close }) => ({
            timestamp,
            high,
            low,
            close,
          })),
        parsedParameters.value,
        controller.signal
      )
      if (currentRequestId !== requestId.current) return
      if (!isCompleteIndicatorResponse(response.data)) {
        throw new Error('Indicator service response is incomplete. Restart the alpha server to load the new indicator calculations.')
      }
      setIndicators(response.data)
      setAppliedIndicatorParameters(parsedParameters.value)
    } catch (requestError) {
      if (currentRequestId !== requestId.current) return
      if (axios.isCancel(requestError)) {
        setRequestCancelled(true)
      } else {
        setIndicatorError(getApiErrorMessage(requestError, 'Unable to calculate indicators.'))
      }
    } finally {
      if (currentRequestId === requestId.current) {
        requestController.current = null
        setLoading(false)
      }
    }
  }

  return (
    <Box sx={{ width: '100%' }}>
      <Stack
        direction="row"
        spacing={1.5}
        alignItems="center"
        justifyContent="space-between"
        sx={{ mb: 1 }}
      >
        <Stack direction="row" spacing={1.5} alignItems="center">
          <ShowChart color="primary" />
          <Typography variant="h4" fontWeight="bold">
            OHLC Viewer
          </Typography>
        </Stack>
      </Stack>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        Explore price, momentum, and volatility with candlesticks, moving averages, RSI, MACD, sigma bands, ATR, and Keltner Channels.
      </Typography>

      <Paper
        component="form"
        onSubmit={handleSubmit}
        sx={{ p: { xs: 1.5, sm: 2 }, mb: 1.5, borderRadius: 2 }}
      >
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
          <Typography variant="subtitle1" fontWeight="bold">
            Chart controls
          </Typography>
          <Tooltip title={chartControlsExpanded ? 'Collapse chart controls' : 'Expand chart controls'}>
            <IconButton
              size="small"
              onClick={() => setChartControlsExpanded(expanded => !expanded)}
              aria-label={chartControlsExpanded ? 'Collapse chart controls' : 'Expand chart controls'}
              aria-expanded={chartControlsExpanded}
            >
              {chartControlsExpanded ? <ExpandLess /> : <ExpandMore />}
            </IconButton>
          </Tooltip>
        </Stack>
        <Collapse in={chartControlsExpanded}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
          <Autocomplete<MassiveTicker, false, false, true>
            freeSolo
            options={tickerOptions}
            value={symbol}
            inputValue={symbol}
            loading={tickerSearchLoading}
            loadingText="Searching tickers…"
            noOptionsText={symbol.trim().length < 2 ? 'Type at least 2 characters' : 'No matching tickers'}
            getOptionLabel={option => typeof option === 'string' ? option : option.ticker}
            filterOptions={options => options}
            onInputChange={(_event, value, reason) => {
              if (reason === 'input' || reason === 'clear') setSymbol(value)
            }}
            onChange={(_event, value) => {
              setSymbol(typeof value === 'string' ? value : value?.ticker ?? '')
            }}
            renderOption={(props, option) => (
              <li {...props} key={option.ticker}>
                <Box>
                  <Typography variant="body2" fontWeight="bold">
                    {option.ticker}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {[option.name, option.primary_exchange].filter(Boolean).join(' · ')}
                  </Typography>
                </Box>
              </li>
            )}
            renderInput={params => (
              <TextField
                {...params}
                label="Instrument"
                placeholder="Search tickers"
                required
                error={Boolean(tickerSearchError)}
                helperText={tickerSearchError || undefined}
                inputProps={{
                  ...params.inputProps,
                  'aria-label': 'Instrument symbol',
                  style: { ...params.inputProps.style, textTransform: 'uppercase' },
                }}
                sx={{ flex: 1, minWidth: 140 }}
              />
            )}
          />
          <TextField
            select
            label="Candle interval"
            value={intervalIndex}
            onChange={event => setIntervalIndex(Number(event.target.value))}
            sx={{ flex: 1, minWidth: 160 }}
          >
            {intervals.map((interval, index) => (
              <MenuItem key={interval.label} value={index}>{interval.label}</MenuItem>
            ))}
          </TextField>
          <TextField
            label="Start date"
            type="date"
            value={startDate}
            onChange={event => setStartDate(event.target.value)}
            InputLabelProps={{ shrink: true }}
            required
            sx={{ flex: 1, minWidth: 160 }}
          />
          <TextField
            label="End date"
            type="date"
            value={endDate}
            onChange={event => setEndDate(event.target.value)}
            InputLabelProps={{ shrink: true }}
            inputProps={{ min: startDate }}
            required
            sx={{ flex: 1, minWidth: 160 }}
          />
          <Button
            type="submit"
            variant="contained"
            disabled={loading}
            startIcon={loading ? <CircularProgress size={18} color="inherit" /> : <ShowChart />}
            sx={{ minWidth: 140, height: 56 }}
          >
            {loading ? 'Loading' : 'Load chart'}
          </Button>
          {loading && (
            <Button
              type="button"
              variant="outlined"
              color="error"
              startIcon={<Cancel />}
              onClick={handleCancel}
              sx={{ minWidth: 140, height: 56 }}
            >
              Cancel
            </Button>
          )}
          </Stack>
        </Collapse>
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        {requestCancelled && <Alert severity="info" sx={{ mt: 2 }}>Market data request cancelled.</Alert>}
      </Paper>

      <Paper sx={{ p: { xs: 1, sm: 2 }, borderRadius: 2, minHeight: 0 }}>
        {bars.length > 0 ? (
          <>
            <Stack direction="row" spacing={2} alignItems="center" sx={{ px: 2, pt: 1 }}>
              <Typography variant="body2" color="text.secondary">
                {bars.length.toLocaleString()} candles
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {loadedQuery?.startDate} — {loadedQuery?.endDate}
              </Typography>
              <Box sx={{ flexGrow: 1 }} />
            </Stack>
            <Box sx={{ position: 'relative', width: '100%', mt: 1 }}>
              <Paper
                variant="outlined"
                sx={theme => ({
                  position: 'absolute',
                  top: 12,
                  left: 12,
                  zIndex: 3,
                  p: 1.5,
                  width: {
                    xs: indicatorPanelExpanded ? 'min(280px, calc(100% - 24px))' : 230,
                    sm: indicatorPanelExpanded ? 280 : 230,
                  },
                  maxHeight: 'calc(100% - 24px)',
                  overflowY: 'auto',
                  bgcolor: alpha(theme.palette.background.paper, 0.84),
                  backdropFilter: 'blur(8px)',
                  borderColor: 'divider',
                  boxShadow: theme.shadows[6],
                  borderRadius: 2,
                })}
              >
                <Stack direction="row" alignItems="center" justifyContent="space-between">
                  <Typography variant="subtitle2" fontWeight="bold">
                    Indicators
                  </Typography>
                  <FormControlLabel
                    sx={{ m: 0, mr: 0.5 }}
                    control={
                      <Switch
                        checked={showIndicators}
                        disabled={loading}
                        onChange={event => {
                          const checked = event.target.checked
                          setShowIndicators(checked)
                          if (checked && !indicators) {
                            void handleApplyIndicatorParameters()
                          }
                        }}
                        inputProps={{ 'aria-label': 'Show technical indicators' }}
                        size="small"
                      />
                    }
                    label={<Typography variant="caption">Show</Typography>}
                  />
                  <Tooltip title={indicatorPanelExpanded ? 'Collapse indicator controls' : 'Expand indicator controls'}>
                    <IconButton
                      size="small"
                      onClick={() => setIndicatorPanelExpanded(expanded => !expanded)}
                      aria-label={indicatorPanelExpanded ? 'Collapse indicator controls' : 'Expand indicator controls'}
                      aria-expanded={indicatorPanelExpanded}
                    >
                      {indicatorPanelExpanded
                        ? <ExpandLess />
                        : <ExpandMore />}
                    </IconButton>
                  </Tooltip>
                </Stack>
                <Collapse in={indicatorPanelExpanded}>
                  <Box sx={{ pt: 1 }}>
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={visibleIndicators.sma}
                      onChange={event => setVisibleIndicators(current => ({
                        ...current,
                        sma: event.target.checked,
                      }))}
                      sx={{ color: '#2563eb', '&.Mui-checked': { color: '#2563eb' } }}
                    />
                  }
                  label={<Typography variant="body2">SMA</Typography>}
                />
                <TextField
                  fullWidth
                  size="small"
                  label="Period"
                  type="number"
                  value={indicatorParameterInputs.sma_period}
                  onChange={event => updateIndicatorParameter('sma_period', event.target.value)}
                  inputProps={{ min: 1, max: 5000, step: 1 }}
                  sx={{ mb: 1.5 }}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={visibleIndicators.ema}
                      onChange={event => setVisibleIndicators(current => ({
                        ...current,
                        ema: event.target.checked,
                      }))}
                      sx={{ color: '#f59e0b', '&.Mui-checked': { color: '#f59e0b' } }}
                    />
                  }
                  label={<Typography variant="body2">EMA</Typography>}
                />
                <TextField
                  fullWidth
                  size="small"
                  label="Period"
                  type="number"
                  value={indicatorParameterInputs.ema_period}
                  onChange={event => updateIndicatorParameter('ema_period', event.target.value)}
                  inputProps={{ min: 1, max: 5000, step: 1 }}
                  sx={{ mb: 1.5 }}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={visibleIndicators.rsi}
                      onChange={event => setVisibleIndicators(current => ({
                        ...current,
                        rsi: event.target.checked,
                      }))}
                      sx={{ color: '#8b5cf6', '&.Mui-checked': { color: '#8b5cf6' } }}
                    />
                  }
                  label={<Typography variant="body2">RSI</Typography>}
                />
                <TextField
                  fullWidth
                  size="small"
                  label="Period"
                  type="number"
                  value={indicatorParameterInputs.rsi_period}
                  onChange={event => updateIndicatorParameter('rsi_period', event.target.value)}
                  inputProps={{ min: 1, max: 5000, step: 1 }}
                  sx={{ mb: 1.5 }}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={visibleIndicators.macd}
                      onChange={event => setVisibleIndicators(current => ({
                        ...current,
                        macd: event.target.checked,
                      }))}
                      sx={{ color: '#0ea5e9', '&.Mui-checked': { color: '#0ea5e9' } }}
                    />
                  }
                  label={<Typography variant="body2">MACD</Typography>}
                />
                <Stack direction="row" spacing={0.75} sx={{ mb: 1.5 }}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Fast"
                    type="number"
                    value={indicatorParameterInputs.macd_short_period}
                    onChange={event => updateIndicatorParameter('macd_short_period', event.target.value)}
                    inputProps={{ min: 1, max: 5000, step: 1 }}
                  />
                  <TextField
                    fullWidth
                    size="small"
                    label="Slow"
                    type="number"
                    value={indicatorParameterInputs.macd_long_period}
                    onChange={event => updateIndicatorParameter('macd_long_period', event.target.value)}
                    inputProps={{ min: 1, max: 5000, step: 1 }}
                  />
                  <TextField
                    fullWidth
                    size="small"
                    label="Signal"
                    type="number"
                    value={indicatorParameterInputs.macd_signal_period}
                    onChange={event => updateIndicatorParameter('macd_signal_period', event.target.value)}
                    inputProps={{ min: 1, max: 5000, step: 1 }}
                  />
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  Sigma bands use the SMA period above; ±2σ is the standard Bollinger band.
                </Typography>
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={visibleIndicators.standardDeviation}
                      onChange={event => setVisibleIndicators(current => ({
                        ...current,
                        standardDeviation: event.target.checked,
                      }))}
                      sx={{ color: '#2563eb', '&.Mui-checked': { color: '#2563eb' } }}
                    />
                  }
                  label={<Typography variant="body2">Standard deviation</Typography>}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={visibleIndicators.sigma1}
                      onChange={event => setVisibleIndicators(current => ({
                        ...current,
                        sigma1: event.target.checked,
                      }))}
                      sx={{ color: '#2563eb', '&.Mui-checked': { color: '#2563eb' } }}
                    />
                  }
                  label={<Typography variant="body2">Mean ±1σ cloud</Typography>}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={visibleIndicators.sigma2}
                      onChange={event => setVisibleIndicators(current => ({
                        ...current,
                        sigma2: event.target.checked,
                      }))}
                      sx={{ color: '#60a5fa', '&.Mui-checked': { color: '#60a5fa' } }}
                    />
                  }
                  label={<Typography variant="body2">Mean ±2σ / Bollinger</Typography>}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={visibleIndicators.atr}
                      onChange={event => setVisibleIndicators(current => ({
                        ...current,
                        atr: event.target.checked,
                      }))}
                      sx={{ color: '#f97316', '&.Mui-checked': { color: '#f97316' } }}
                    />
                  }
                  label={<Typography variant="body2">ATR</Typography>}
                />
                <TextField
                  fullWidth
                  size="small"
                  label="ATR period"
                  type="number"
                  value={indicatorParameterInputs.atr_period}
                  onChange={event => updateIndicatorParameter('atr_period', event.target.value)}
                  inputProps={{ min: 1, max: 5000, step: 1 }}
                  sx={{ mb: 1.5 }}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={visibleIndicators.keltner}
                      onChange={event => setVisibleIndicators(current => ({
                        ...current,
                        keltner: event.target.checked,
                      }))}
                      sx={{ color: '#f97316', '&.Mui-checked': { color: '#f97316' } }}
                    />
                  }
                  label={<Typography variant="body2">Keltner Channel</Typography>}
                />
                <TextField
                  fullWidth
                  size="small"
                  label="Keltner ATR multiplier"
                  type="number"
                  value={indicatorParameterInputs.keltner_atr_multiplier}
                  onChange={event => updateIndicatorParameter(
                    'keltner_atr_multiplier',
                    event.target.value
                  )}
                  inputProps={{ min: 0.1, max: 10, step: 0.1 }}
                  sx={{ mb: 1.5 }}
                />
                <Button
                  fullWidth
                  variant="outlined"
                  disabled={loading || bars.length === 0}
                  onClick={() => void handleApplyIndicatorParameters()}
                >
                  Apply parameters
                </Button>
                  </Box>
                </Collapse>
              </Paper>
              <Box sx={{ width: '100%', minWidth: 0 }}>
                <HighchartsReact
                  ref={chartRef}
                  highcharts={Highcharts}
                  constructorType="stockChart"
                  options={chartOptions}
                />
                {indicatorError && <Alert severity="warning" sx={{ mt: 1 }}>{indicatorError}</Alert>}
                {!indicators && !indicatorError && loading && (
                  <Typography display="block" variant="body2" color="text.secondary" sx={{ px: 2, pb: 1 }}>
                    Calculating technical indicators…
                  </Typography>
                )}
              </Box>
            </Box>
          </>
        ) : (
          <Stack alignItems="center" justifyContent="center" sx={{ minHeight: 280, textAlign: 'center' }}>
            <ShowChart sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }} />
            <Typography variant="h6" color="text.secondary">
              {loading
                ? 'Fetching market data…'
                : loadedQuery
                  ? 'No candles found for this range'
                  : 'No chart data yet'}
            </Typography>
            <Typography variant="body2" color="text.disabled">
              {loading
                ? 'Your candles will appear here.'
                : loadedQuery
                  ? 'Try a different symbol or date range.'
                  : 'Choose a symbol, interval, and date range to get started.'}
            </Typography>
          </Stack>
        )}
      </Paper>
    </Box>
  )
}

export default OHLCViewer
