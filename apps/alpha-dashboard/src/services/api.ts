import axios, { AxiosInstance } from 'axios';
import type {
  StrategyResult,
  StrategiesResponse,
  MovingAverageParams,
  RSIParams,
  InstrumentsResponse,
} from '../types';

const api: AxiosInstance = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const getApiErrorMessage = (error: unknown, fallback: string): string => {
  if (isRecord(error) && isRecord(error.response) && isRecord(error.response.data)) {
    const { detail, message } = error.response.data;
    if (typeof detail === 'string') return detail;
    if (isRecord(detail) && typeof detail.message === 'string') {
      return typeof detail.source === 'string'
        ? `${detail.source}: ${detail.message}`
        : detail.message;
    }
    if (typeof message === 'string') return message;
  }
  return error instanceof Error ? error.message : fallback;
};

// Strategy API
export const strategyApi = {
  getStrategies: () => api.get<StrategiesResponse>('/strategies'),
  executeMovingAverage: (params: MovingAverageParams) =>
    api.post<StrategyResult>('/strategies/moving_average/execute', params),
  executeRSI: (params: RSIParams) =>
    api.post<StrategyResult>('/strategies/rsi/execute', params),
};

// Instruments API
export interface MassiveTicker {
  ticker: string;
  name: string | null;
  market: string | null;
  primary_exchange: string | null;
  type: string | null;
}

export interface MassiveTickersResponse {
  tickers: MassiveTicker[];
  pagination: {
    page: number;
    page_size: number;
    has_next: boolean;
    has_prev: boolean;
  };
}

export interface MassiveTickerFilters {
  market?: string;
  exchange?: string;
  instrumentType?: string;
}

export const instrumentsApi = {
  searchMassiveTickers: (
    search?: string,
    page = 1,
    pageSize = 200,
    filters: MassiveTickerFilters = {}
  ) =>
    api.get<MassiveTickersResponse>('/instruments/massive/tickers', {
      params: {
        search,
        market: filters.market,
        exchange: filters.exchange,
        instrument_type: filters.instrumentType,
        page,
        page_size: pageSize,
      },
    }),
  getInstruments: (page: number, pageSize: number, search?: string) => {
    const params: any = {
      page,
      page_size: pageSize,
    };
    if (search) {
      params.search = search;
    }
    return api.get<InstrumentsResponse>('/instruments/search', { params });
  },
  searchInstruments: (
    page: number,
    pageSize: number,
    search?: string,
    exchange?: string,
    instrumentType?: string
  ) => {
    const params: any = {
      page,
      page_size: pageSize,
    };
    if (search) {
      params.search = search;
    }
    if (exchange) {
      params.exchange = exchange;
    }
    if (instrumentType) {
      params.instrument_type = instrumentType;
    }
    return api.get<InstrumentsResponse>('/instruments/search', { params });
  },
  getAllInstruments: (page: number, pageSize: number) => {
    const params: any = {
      page,
      page_size: pageSize,
    };
    return api.get<InstrumentsResponse>('/instruments/all', { params });
  },
  getAvailableExpiries: (underlying: string) => {
    return api.get<string[]>('/instruments/option_chain/expiry', {
      params: { underlying },
    });
  },
  getAvailableStrikes: (underlying: string, expiry: string) => {
    return api.get<number[]>('/instruments/option_chain/strike', {
      params: { underlying, expiry },
    });
  },
};

// Health API
export const healthApi = {
  checkHealth: () => api.get<{ status: string; service: string }>('/health'),
  getRoot: () => api.get<{ message: string; status: string }>('/'),
};

// OI Monitor API
export interface OIData {
  timestamp: string;
  call_oi: number;
  put_oi: number;
  call_oi_change: number;
  put_oi_change: number;
  put_call_ratio: number;
}

export const oiMonitorApi = {
  getOIData: (underlying: string, strikes: number[], expiry: string, interval: string, date: string) =>
    api.get<OIData[]>('/oi_monitor/multi', {
      params: { underlying, strikes, expiry, interval, date },
      paramsSerializer: {
        indexes: null
      }
    }),
};

export interface OHLCBar {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  vwap: number;
  timestamp: number;
  transactions: number;
  otc: boolean | null;
}

export interface IndicatorPoint {
  timestamp: number;
  value: number | null;
}

export interface MACDPoint extends IndicatorPoint {
  signal: number | null;
  histogram: number | null;
}

export interface OHLCIndicators {
  sma: IndicatorPoint[];
  ema: IndicatorPoint[];
  rsi: IndicatorPoint[];
  macd: MACDPoint[];
  standard_deviation: IndicatorPoint[];
  sigma_1: IndicatorRangePoint[];
  sigma_2: IndicatorRangePoint[];
  atr: IndicatorPoint[];
  keltner: IndicatorRangePoint[];
}

export interface IndicatorRangePoint {
  timestamp: number;
  lower: number;
  upper: number;
}

export interface IndicatorParameters {
  sma_period: number;
  ema_period: number;
  atr_period: number;
  keltner_atr_multiplier: number;
  rsi_period: number;
  macd_short_period: number;
  macd_long_period: number;
  macd_signal_period: number;
}

export const ohlcApi = {
  getBars: (
    symbol: string,
    startDate: string,
    endDate: string,
    multiplier: number,
    interval: string,
    signal?: AbortSignal
  ) =>
    api.get<OHLCBar[]>('/api/v1/ohlc/', {
      signal,
      params: {
        symbol,
        start_date: startDate,
        end_date: endDate,
        multiplier,
        interval,
      },
    }),
  getIndicators: (
    bars: Array<Pick<OHLCBar, 'timestamp' | 'high' | 'low' | 'close'>>,
    parameters: IndicatorParameters,
    signal?: AbortSignal
  ) =>
    api.post<OHLCIndicators>('/api/v1/ohlc/indicators/', { bars, parameters }, {
      signal,
    }),
};

export default api;
