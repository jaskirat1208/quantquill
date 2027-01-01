import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Box,
  Typography,
  Paper,
  Pagination,
  CircularProgress,
  Alert,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Grid,
  Button,
  Stack,
} from '@mui/material';
import { Search as SearchIcon, Clear as ClearIcon } from '@mui/icons-material';
import { useTheme } from '@mui/material/styles';
import { AgGridReact } from 'ag-grid-react';
import type { ColDef } from 'ag-grid-community';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-quartz.css';
import { getApiErrorMessage, instrumentsApi } from '../services/api';
import type { Instrument } from '../types';

type InstrumentCountry = 'US' | 'IN';

interface SearchFilters {
  search: string;
  market: string;
  exchange: string;
  instrumentType: string;
}

const InstrumentsTable: React.FC<{ country: InstrumentCountry }> = ({ country }) => {
  const theme = useTheme();
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalItems, setTotalItems] = useState<number>(0);
  const [hasNextPage, setHasNextPage] = useState<boolean>(false);
  const [filters, setFilters] = useState<SearchFilters>({
    search: '',
    market: '',
    exchange: '',
    instrumentType: '',
  });
  const pageSize = country === 'US' ? 200 : 50;
  const requestId = useRef(0);

  const marketOptions = ['stocks', 'indices', 'fx', 'crypto', 'otc'];
  const exchangeOptions = ['NSE', 'BSE', 'NFO', 'BFO', 'CDS', 'MCX'];
  const instrumentTypeOptions = ['EQ', 'FUT', 'OPT', 'CE', 'PE', 'FUTCOM', 'OPTCOM'];

  const fetchInstruments = async (
    currentPage: number,
    filters: SearchFilters,
    country: InstrumentCountry
  ) => {
    const currentRequestId = ++requestId.current;
    const query = filters.search.trim();

    if (country === 'US' && query.length === 1) {
      setInstruments([]);
      setHasNextPage(false);
      setTotalPages(1);
      setTotalItems(0);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      if (country === 'US') {
        const response = await instrumentsApi.searchMassiveTickers(
          query || undefined,
          currentPage,
          pageSize,
          {
            market: filters.market || undefined,
            exchange: filters.exchange || undefined,
            instrumentType: filters.instrumentType || undefined,
          }
        );
        if (currentRequestId !== requestId.current) return;

        setInstruments(response.data.tickers.map(ticker => ({
          symbol: ticker.ticker,
          name: ticker.name ?? undefined,
          market: ticker.market ?? undefined,
          exch_seg: ticker.primary_exchange ?? undefined,
          instrumenttype: ticker.type ?? undefined,
        })));
        setHasNextPage(response.data.pagination.has_next);
        setTotalPages(1);
        setTotalItems(0);
      } else {
        const response = await instrumentsApi.searchInstruments(
          currentPage,
          pageSize,
          query || undefined,
          filters.exchange || undefined,
          filters.instrumentType || undefined
        );
        if (currentRequestId !== requestId.current) return;

        setInstruments(response.data.instruments);
        setTotalPages(response.data.pagination.total_pages);
        setTotalItems(response.data.pagination.total_items);
        setHasNextPage(response.data.pagination.has_next);
      }
    } catch (err) {
      if (currentRequestId === requestId.current) {
        setError(getApiErrorMessage(
          err,
          `Failed to fetch ${country === 'US' ? 'US' : 'India'} instruments. Please try again.`
        ));
        console.error('Error fetching instruments:', err);
      }
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    const delay = country === 'US' ? 350 : 0;
    const timeout = window.setTimeout(() => fetchInstruments(page, filters, country), delay);
    return () => {
      window.clearTimeout(timeout);
      requestId.current += 1;
    };
  }, [page, filters, country]);

  const handlePageChange = (_: React.ChangeEvent<unknown>, value: number) => {
    setPage(value);
  };

  const handleFilterChange = (
    filterName: keyof SearchFilters,
    value: string
  ) => {
    setFilters((prev) => ({
      ...prev,
      [filterName]: value,
    }));
    setPage(1); // Reset to first page when filtering
  };

  const handleClearFilters = () => {
    setFilters({
      search: '',
      market: '',
      exchange: '',
      instrumentType: '',
    });
    setPage(1);
  };

  const hasActiveFilters =
    filters.search || filters.market || filters.exchange || filters.instrumentType;

  const getColumns = () => {
    if (country === 'US') {
      return ['symbol', 'name', 'market', 'exch_seg', 'instrumenttype'];
    }

    const commonColumns = [
      'symbol',
      'name',
      'token',
      'instrumenttype',
      'exch_seg',
      'lotsize',
      'tick_size',
    ];
    const sampleInstrument = instruments[0];
    return sampleInstrument
      ? commonColumns.filter(column => Object.prototype.hasOwnProperty.call(sampleInstrument, column))
      : commonColumns;
  };

  const formatCellValue = (value: any) => {
    if (value === null || value === undefined) return '-';
    if (typeof value === 'number') {
      return value.toLocaleString();
    }
    return String(value);
  };

  const columnDefs = useMemo<ColDef<Instrument>[]>(() => getColumns().map(field => ({
    field,
    headerName: field === 'symbol'
      ? country === 'US' ? 'Ticker' : 'Symbol'
      : field === 'exch_seg'
        ? country === 'US' ? 'Primary Exchange' : 'Exchange Segment'
        : field === 'instrumenttype'
          ? 'Instrument Type'
          : field.replace('_', ' ').replace(/\b\w/g, char => char.toUpperCase()),
    sortable: true,
    filter: true,
    resizable: true,
    flex: field === 'name' ? 2 : 1,
    minWidth: field === 'name' ? 180 : 120,
    valueFormatter: params => formatCellValue(params.value),
  })), [country, instruments]);

  const defaultColDef = useMemo<ColDef<Instrument>>(() => ({
    sortable: true,
    filter: true,
    resizable: true,
    minWidth: 120,
    flex: 1,
  }), []);

  const gridStyle = {
    height: '100%',
    width: '100%',
    '--ag-background-color': theme.palette.background.paper,
    '--ag-foreground-color': theme.palette.text.primary,
    '--ag-header-background-color': theme.palette.background.default,
    '--ag-header-foreground-color': theme.palette.text.primary,
    '--ag-row-hover-color': theme.palette.action.hover,
    '--ag-border-color': theme.palette.divider,
    '--ag-grid-size': '4px',
    '--ag-font-size': '12px',
  } as React.CSSProperties;

  return (
    <Box sx={{ width: '100%' }}>
      <Typography variant="h5" fontWeight="bold" sx={{ mb: 3 }}>
        Instruments
      </Typography>

      {/* Filters Section */}
      <Box sx={{ mb: 3 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={4}>
            <TextField
              fullWidth
              placeholder={country === 'US' ? 'Search US tickers or company names...' : 'Search Indian instruments...'}
              value={filters.search}
              onChange={(e) => handleFilterChange('search', e.target.value)}
              helperText={country === 'US' ? 'Leave blank to browse, or enter at least 2 characters to search.' : undefined}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>

          {country === 'US' && (
            <Grid item xs={12} md={2}>
              <FormControl fullWidth>
                <InputLabel>Market</InputLabel>
                <Select
                  value={filters.market}
                  label="Market"
                  onChange={(e) => handleFilterChange('market', e.target.value)}
                >
                  <MenuItem value="">All Markets</MenuItem>
                  {marketOptions.map((market) => (
                    <MenuItem key={market} value={market}>
                      {market.toUpperCase()}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}

          {country === 'US' ? (
            <Grid item xs={12} md={2}>
              <TextField
                fullWidth
                label="Primary Exchange"
                placeholder="e.g. XNAS"
                value={filters.exchange}
                onChange={(e) => handleFilterChange('exchange', e.target.value)}
              />
            </Grid>
          ) : (
            <Grid item xs={12} md={3}>
              <FormControl fullWidth>
                <InputLabel>Exchange Segment</InputLabel>
                <Select
                  value={filters.exchange}
                  label="Exchange Segment"
                  onChange={(e) => handleFilterChange('exchange', e.target.value)}
                >
                  <MenuItem value="">All Segments</MenuItem>
                  {exchangeOptions.map((exchange) => (
                    <MenuItem key={exchange} value={exchange}>
                      {exchange}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}

          {country === 'US' ? (
            <Grid item xs={12} md={2}>
              <TextField
                fullWidth
                label="Instrument Type"
                placeholder="e.g. CS"
                value={filters.instrumentType}
                onChange={(e) => handleFilterChange('instrumentType', e.target.value)}
              />
            </Grid>
          ) : (
            <Grid item xs={12} md={3}>
              <FormControl fullWidth>
                <InputLabel>Instrument Type</InputLabel>
                <Select
                  value={filters.instrumentType}
                  label="Instrument Type"
                  onChange={(e) => handleFilterChange('instrumentType', e.target.value)}
                >
                  <MenuItem value="">All Types</MenuItem>
                  {instrumentTypeOptions.map((type) => (
                    <MenuItem key={type} value={type}>
                      {type}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}

          <Grid item xs={12} md={2}>
            <Button
              variant="outlined"
              startIcon={<ClearIcon />}
              onClick={handleClearFilters}
              disabled={!hasActiveFilters}
              fullWidth
            >
              Clear
            </Button>
          </Grid>
        </Grid>

        {/* Active Filters Display */}
        {hasActiveFilters && (
          <Box sx={{ mt: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {filters.search && (
              <Chip
                label={`Search: ${filters.search}`}
                onDelete={() => handleFilterChange('search', '')}
                size="small"
              />
            )}
            {filters.market && (
              <Chip
                label={`Market: ${filters.market}`}
                onDelete={() => handleFilterChange('market', '')}
                size="small"
              />
            )}
            {filters.exchange && (
              <Chip
                label={`${country === 'US' ? 'Primary exchange' : 'Exchange segment'}: ${filters.exchange}`}
                onDelete={() => handleFilterChange('exchange', '')}
                size="small"
              />
            )}
            {filters.instrumentType && (
              <Chip
                label={`Type: ${filters.instrumentType}`}
                onDelete={() => handleFilterChange('instrumentType', '')}
                size="small"
              />
            )}
          </Box>
        )}
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          <Paper sx={{ height: 500, p: 0.5, bgcolor: 'background.paper' }}>
            <div className="ag-theme-quartz" style={gridStyle}>
              <AgGridReact<Instrument>
                rowData={instruments}
                columnDefs={columnDefs}
                defaultColDef={defaultColDef}
                rowHeight={32}
                headerHeight={36}
                animateRows={false}
                overlayNoRowsTemplate={
                  country === 'US' && filters.search.trim().length === 1
                    ? '<span class="ag-overlay-no-rows-center">Enter at least 2 characters to search US tickers.</span>'
                    : '<span class="ag-overlay-no-rows-center">No instruments found.</span>'
                }
              />
            </div>
          </Paper>

          {country === 'US' && (page > 1 || hasNextPage) ? (
            <Stack direction="row" spacing={2} alignItems="center" justifyContent="center" sx={{ mt: 3 }}>
              <Button
                variant="outlined"
                disabled={page === 1}
                onClick={() => setPage(currentPage => currentPage - 1)}
              >
                Previous
              </Button>
              <Typography variant="body2">Page {page}</Typography>
              <Button
                variant="outlined"
                disabled={!hasNextPage}
                onClick={() => setPage(currentPage => currentPage + 1)}
              >
                Next
              </Button>
            </Stack>
          ) : country === 'IN' && totalPages > 1 ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
              <Pagination
                count={totalPages}
                page={page}
                onChange={handlePageChange}
                color="primary"
                showFirstButton
                showLastButton
              />
            </Box>
          ) : null}

          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            {country === 'US'
              ? `Showing ${instruments.length} US tickers on page ${page}`
              : `Showing ${instruments.length} of ${totalItems} Indian instruments`}
            {hasActiveFilters && ' (filtered)'}
          </Typography>
        </>
      )}
    </Box>
  );
};

export default InstrumentsTable;
