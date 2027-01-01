import React, { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  CircularProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { ShowChart } from '@mui/icons-material'
import Highcharts from 'highcharts/highstock'
import { HighchartsReact } from 'highcharts-react-official'
import { instrumentsApi, ohlcApi, type MassiveTicker, type OHLCBar } from '../services/api'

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

const getErrorMessage = (error: unknown, fallback = 'Unable to load market data.'): string => {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = error.response
    if (
      typeof response === 'object' &&
      response !== null &&
      'data' in response &&
      typeof response.data === 'object' &&
      response.data !== null &&
      'detail' in response.data &&
      typeof response.data.detail === 'string'
    ) {
      return response.data.detail
    }
  }
  return error instanceof Error ? error.message : fallback
}

const OHLCViewer: React.FC = () => {
  const today = new Date()
  const [symbol, setSymbol] = useState('AAPL')
  const [startDate, setStartDate] = useState(() => {
    const date = new Date(today)
    date.setDate(date.getDate() - 30)
    return formatDate(date)
  })
  const [endDate, setEndDate] = useState(() => formatDate(today))
  const [intervalIndex, setIntervalIndex] = useState(
    intervals.findIndex(interval => interval.unit === 'day')
  )
  const [bars, setBars] = useState<OHLCBar[]>([])
  const [loadedQuery, setLoadedQuery] = useState<{
    symbol: string
    intervalLabel: string
    startDate: string
    endDate: string
  } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [tickerOptions, setTickerOptions] = useState<MassiveTicker[]>([])
  const [tickerSearchLoading, setTickerSearchLoading] = useState(false)
  const [tickerSearchError, setTickerSearchError] = useState('')

  const selectedInterval = intervals[intervalIndex]
  const chartOptions = useMemo<Highcharts.Options>(() => ({
    chart: {
      backgroundColor: 'transparent',
      height: 480,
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
    yAxis: {
      title: { text: 'Price (USD)', style: { color: '#64748b' } },
      labels: { style: { color: '#64748b' } },
      gridLineColor: '#e2e8f0',
    },
    legend: { enabled: false },
    tooltip: {
      xDateFormat: '%A, %b %e, %Y %H:%M',
      pointFormat:
        '<span style="color:{point.color}">●</span> Open: <b>{point.open:.2f}</b><br/>' +
        '<span style="color:{point.color}">●</span> High: <b>{point.high:.2f}</b><br/>' +
        '<span style="color:{point.color}">●</span> Low: <b>{point.low:.2f}</b><br/>' +
        '<span style="color:{point.color}">●</span> Close: <b>{point.close:.2f}</b><br/>' +
        'Volume: <b>{point.volume:,.0f}</b>',
    },
    plotOptions: {
      candlestick: {
        color: '#ef4444',
        upColor: '#10b981',
        lineColor: '#ef4444',
        upLineColor: '#10b981',
      },
    },
    series: [{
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
    }],
  }), [bars, loadedQuery])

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
            setTickerSearchError(getErrorMessage(requestError, 'Unable to search tickers.'))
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
    setBars([])
    setLoadedQuery(null)
    try {
      const response = await ohlcApi.getBars(
        normalizedSymbol,
        startDate,
        endDate,
        selectedInterval.multiplier,
        selectedInterval.unit
      )
      setBars(response.data)
      setLoadedQuery({
        symbol: normalizedSymbol,
        intervalLabel: selectedInterval.label,
        startDate,
        endDate,
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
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
        Explore historical market prices with interactive candlestick charts.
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
        </Stack>
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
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
            <HighchartsReact
              highcharts={Highcharts}
              constructorType="stockChart"
              options={chartOptions}
            />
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
