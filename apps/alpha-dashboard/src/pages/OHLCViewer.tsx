import React, { useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  FormControlLabel,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { Cancel, ShowChart } from '@mui/icons-material'
import Highcharts from 'highcharts/highstock'
import { HighchartsReact } from 'highcharts-react-official'
import {
  getApiErrorMessage,
  instrumentsApi,
  ohlcApi,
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
  })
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
  const [tickerOptions, setTickerOptions] = useState<MassiveTicker[]>([])
  const [tickerSearchLoading, setTickerSearchLoading] = useState(false)
  const [tickerSearchError, setTickerSearchError] = useState('')

  const selectedInterval = intervals[intervalIndex]
  const hasLowerPane = visibleIndicators.rsi || visibleIndicators.macd
  const chartHeight = hasLowerPane ? 680 : 480
  const pricePaneHeight = visibleIndicators.rsi && visibleIndicators.macd
    ? '55%'
    : hasLowerPane
      ? '68%'
      : '100%'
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
        height: pricePaneHeight,
        lineWidth: 1,
        labels: { style: { color: '#64748b' } },
        gridLineColor: '#e2e8f0',
      },
      {
        title: {
          text: visibleIndicators.rsi ? 'RSI (14)' : undefined,
          style: { color: '#64748b' },
        },
        top: visibleIndicators.rsi
          ? visibleIndicators.macd ? '59%' : '74%'
          : '100%',
        height: visibleIndicators.rsi
          ? visibleIndicators.macd ? '18%' : '26%'
          : '0%',
        offset: 0,
        min: 0,
        max: 100,
        plotLines: visibleIndicators.rsi ? [
          { value: 70, color: '#ef4444', width: 1, dashStyle: 'Dash' },
          { value: 30, color: '#10b981', width: 1, dashStyle: 'Dash' },
        ] : [],
        lineWidth: visibleIndicators.rsi ? 1 : 0,
        labels: { enabled: visibleIndicators.rsi, style: { color: '#64748b' } },
        gridLineWidth: visibleIndicators.rsi ? 1 : 0,
        gridLineColor: '#e2e8f0',
      },
      {
        title: {
          text: visibleIndicators.macd ? 'MACD' : undefined,
          style: { color: '#64748b' },
        },
        top: visibleIndicators.macd
          ? visibleIndicators.rsi ? '81%' : '74%'
          : '100%',
        height: visibleIndicators.macd
          ? visibleIndicators.rsi ? '19%' : '26%'
          : '0%',
        offset: 0,
        lineWidth: visibleIndicators.macd ? 1 : 0,
        labels: { enabled: visibleIndicators.macd, style: { color: '#64748b' } },
        gridLineWidth: visibleIndicators.macd ? 1 : 0,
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
        name: 'SMA (20)',
        data: indicators?.sma.map(point => [point.timestamp, point.value]) ?? [],
        visible: visibleIndicators.sma,
        yAxis: 0,
        color: '#2563eb',
        lineWidth: 2,
        tooltip: { valuePrefix: '$' },
        marker: { enabled: false },
      },
      {
        type: 'line',
        name: 'EMA (20)',
        data: indicators?.ema.map(point => [point.timestamp, point.value]) ?? [],
        visible: visibleIndicators.ema,
        yAxis: 0,
        color: '#f59e0b',
        lineWidth: 2,
        tooltip: { valuePrefix: '$' },
        marker: { enabled: false },
      },
      {
        type: 'line',
        name: 'RSI (14)',
        data: indicators?.rsi.map(point => [point.timestamp, point.value]) ?? [],
        visible: visibleIndicators.rsi,
        yAxis: 1,
        color: '#8b5cf6',
        lineWidth: 2,
        marker: { enabled: false },
      },
      {
        type: 'line',
        name: 'MACD',
        data: indicators?.macd.map(point => [point.timestamp, point.value]) ?? [],
        visible: visibleIndicators.macd,
        yAxis: 2,
        color: '#0ea5e9',
        lineWidth: 2,
        marker: { enabled: false },
      },
      {
        type: 'line',
        name: 'Signal (9)',
        data: indicators?.macd.map(point => [point.timestamp, point.signal]) ?? [],
        visible: visibleIndicators.macd,
        yAxis: 2,
        color: '#f97316',
        lineWidth: 2,
        marker: { enabled: false },
      },
      {
        type: 'column',
        name: 'MACD Histogram',
        data: indicators?.macd.map(point => [point.timestamp, point.histogram]) ?? [],
        visible: visibleIndicators.macd,
        yAxis: 2,
        color: '#94a3b8',
      },
    ],
  }), [
    bars,
    chartHeight,
    indicators,
    loadedQuery,
    pricePaneHeight,
    visibleIndicators,
  ])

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
    if (!normalizedSymbol) {
      setError('Enter an instrument symbol.')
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
            .filter(bar => Number.isFinite(bar.timestamp) && Number.isFinite(bar.close))
            .map(({ timestamp, close }) => ({ timestamp, close })),
          controller.signal
        )
        if (currentRequestId !== requestId.current) return
        setIndicators(indicatorResponse.data)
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

  return (
    <Box sx={{ width: '100%' }}>
      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1 }}>
        <ShowChart color="primary" />
        <Typography variant="h4" fontWeight="bold">
          OHLC Viewer
        </Typography>
      </Stack>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        Explore historical prices with candlestick charts and SMA, EMA, RSI, and MACD indicators.
      </Typography>

      <Paper component="form" onSubmit={handleSubmit} sx={{ p: 3, mb: 3, borderRadius: 2 }}>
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
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        {requestCancelled && <Alert severity="info" sx={{ mt: 2 }}>Market data request cancelled.</Alert>}
      </Paper>

      <Paper sx={{ p: { xs: 1, sm: 2 }, borderRadius: 2, minHeight: 300 }}>
        {bars.length > 0 ? (
          <>
            <Stack direction="row" spacing={2} sx={{ px: 2, pt: 1 }}>
              <Typography variant="body2" color="text.secondary">
                {bars.length.toLocaleString()} candles
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {loadedQuery?.startDate} — {loadedQuery?.endDate}
              </Typography>
            </Stack>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mt: 1 }}>
              <Paper
                variant="outlined"
                sx={{
                  p: 2,
                  width: { xs: '100%', md: 180 },
                  flexShrink: 0,
                  alignSelf: { md: 'flex-start' },
                }}
              >
                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                  Indicators
                </Typography>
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
                  label={<Typography variant="body2">SMA (20)</Typography>}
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
                  label={<Typography variant="body2">EMA (20)</Typography>}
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
                  label={<Typography variant="body2">RSI (14)</Typography>}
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
                  label={<Typography variant="body2">MACD (12, 26, 9)</Typography>}
                />
              </Paper>
              <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                <HighchartsReact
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
            </Stack>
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
