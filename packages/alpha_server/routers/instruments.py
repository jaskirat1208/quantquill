

from fastapi import APIRouter, Query
from alpha_server.models.etc.instruments import get_instruments, getInstrumentsByUnderlying
from alpha_server.core.route_registry import register_route
from alpha_server.core.massive_errors import massive_http_exception
from massive.exceptions import BadResponse
from typing import Optional, List
from datetime import datetime
from itertools import islice
from quantquill.data.av_massive.query import get_api_client

@register_route(prefix="/instruments", tags=["instruments"])
class InstrumentsRouter:
    def __init__(self, prefix: str = "", tags: list = None, dependencies: list = None):
        self.router = APIRouter(prefix=prefix, tags=tags, dependencies=dependencies)

        # Register routes
        self.router.add_api_route("/all", self.get_all_instruments, methods=["GET"])
        self.router.add_api_route("/search", self.search_instruments, methods=["GET"])
        self.router.add_api_route("/massive/tickers", self.search_massive_tickers, methods=["GET"])
        self.router.add_api_route("/option_chain/expiry", self.get_available_expiries, methods=['GET'])
        self.router.add_api_route("/option_chain/strike", self.get_available_strikes, methods=['GET'])

    async def search_massive_tickers(
        self,
        search: Optional[str] = Query(None, min_length=2, max_length=50, description="Ticker or company name"),
        market: Optional[str] = Query(None, description="Market type"),
        exchange: Optional[str] = Query(None, description="Primary exchange MIC"),
        instrument_type: Optional[str] = Query(None, description="Massive ticker type"),
        page: int = Query(1, ge=1, description="Page number (1-based)"),
        page_size: int = Query(200, ge=1, le=500, description="Number of tickers per page")
    ):
        start = (page - 1) * page_size
        try:
            tickers = get_api_client().list_tickers(
                search=search.strip() if search else None,
                market=market or None,
                exchange=exchange or None,
                type=instrument_type or None,
                active=True,
                limit=page_size + 1,
            )
            results = list(islice(tickers, start, start + page_size + 1))
        except BadResponse as error:
            raise massive_http_exception(error) from error

        has_next = len(results) > page_size
        results = results[:page_size]

        return {
            "tickers": [
            {
                "ticker": ticker.ticker,
                "name": ticker.name,
                "market": ticker.market,
                "primary_exchange": ticker.primary_exchange,
                "type": ticker.type,
            }
            for ticker in results
            if ticker.ticker
            ],
            "pagination": {
                "page": page,
                "page_size": page_size,
                "has_next": has_next,
                "has_prev": page > 1,
            },
        }


    async def get_all_instruments(
        self,
        page: int = Query(1, ge=1, description="Page number (1-based)"),
        page_size: int = Query(100, ge=1, le=1000, description="Number of items per page")
    ):
        instruments = get_instruments()
        total_items = len(instruments)

        # Calculate pagination
        start_idx = (page - 1) * page_size
        end_idx = start_idx + page_size

        # Get paginated data
        paginated_instruments = instruments[start_idx:end_idx]

        # Calculate pagination metadata
        total_pages = (total_items + page_size - 1) // page_size
        has_next = page < total_pages
        has_prev = page > 1

        return {
            "instruments": paginated_instruments,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total_items": total_items,
                "total_pages": total_pages,
                "has_next": has_next,
                "has_prev": has_prev
            }
        }

    async def search_instruments(
        self,
        search: Optional[str] = Query(None, description="Search term to filter instruments"),
        exchange: Optional[str] = Query(None, description="Filter by exchange"),
        instrument_type: Optional[str] = Query(None, description="Filter by instrument type"),
        page: int = Query(1, ge=1, description="Page number (1-based)"),
        page_size: int = Query(50, ge=1, le=1000, description="Number of items per page")
    ):
        """
        Search and filter instruments with pagination.

        Args:
            search: Search term that matches symbol, name, or other text fields
            exchange: Filter by specific exchange (NSE, BSE, etc.)
            instrument_type: Filter by instrument type (EQ, FUT, OPT, etc.)
            page: Page number for pagination
            page_size: Number of items per page

        Returns:
            Filtered and paginated instruments with pagination metadata
        """
        instruments = get_instruments()

        # Apply filters
        filtered_instruments = instruments

        if search:
            search_lower = search.lower()
            filtered_instruments = [
                instrument for instrument in filtered_instruments
                if self._matches_search(instrument, search_lower)
            ]

        if exchange:
            exchange_upper = exchange.upper()
            filtered_instruments = [
                instrument for instrument in filtered_instruments
                if instrument.get('exch_seg', '').upper() == exchange_upper
            ]

        if instrument_type:
            instrument_type_upper = instrument_type.upper()
            filtered_instruments = [
                instrument for instrument in filtered_instruments
                if instrument.get('instrumenttype', '').upper() == instrument_type_upper
            ]

        # Sort results by symbol for consistent ordering
        filtered_instruments.sort(key=lambda x: x.get('symbol', ''))

        total_items = len(filtered_instruments)

        # Calculate pagination
        start_idx = (page - 1) * page_size
        end_idx = start_idx + page_size

        # Get paginated data
        paginated_instruments = filtered_instruments[start_idx:end_idx]

        # Calculate pagination metadata
        total_pages = (total_items + page_size - 1) // page_size
        has_next = page < total_pages
        has_prev = page > 1

        return {
            "instruments": paginated_instruments,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total_items": total_items,
                "total_pages": total_pages,
                "has_next": has_next,
                "has_prev": has_prev
            },
            "filters": {
                "search": search,
                "exchange": exchange,
                "instrument_type": instrument_type
            }
        }

    def _matches_search(self, instrument: dict, search_term: str) -> bool:
        """
        Check if an instrument matches the search term.

        Args:
            instrument: Instrument dictionary
            search_term: Lowercase search term

        Returns:
            True if instrument matches search criteria
        """
        # Search in multiple fields
        searchable_fields = [
            'symbol',
            'name',
            'tradingsymbol',
            'series',
            'instrumenttype',
            'exch_seg',
            'tick_size',
            'lotsize'
        ]

        for field in searchable_fields:
            field_value = instrument.get(field, '')
            if field_value and isinstance(field_value, str):
                if search_term in field_value.lower():
                    return True

        # Also search in numeric fields converted to string
        numeric_fields = ['token', 'strike']
        for field in numeric_fields:
            field_value = instrument.get(field)
            if field_value is not None:
                if search_term in str(field_value):
                    return True

        return False

    async def get_available_expiries(
        self, 
        underlying: str = Query(..., description = "Underlying, ex: NIFTY, BANKNIFTY")
    ):
        instruments = getInstrumentsByUnderlying(underlying)
        expiries = set()
        for instrument in instruments:
            expiry = instrument['expiry']

            expiry_dt = datetime.strptime(expiry, "%d%b%Y")
            expiries.add(expiry_dt)

        return list(map( lambda r: datetime.strftime(r, "%d%b%y").upper(), sorted(expiries)))
        

    async def get_available_strikes(
        self, 
        underlying: str = Query(..., description = "Underlying, ex: NIFTY, BANKNIFTY"), 
        expiry: str = Query(..., description = "Expiry date DDMMMYY format. Ex: 15SEP26")
    ):
        expiry_dt = datetime.strptime(expiry, "%d%b%y")
        instruments = getInstrumentsByUnderlying(underlying)
        import pandas as pd
        instr_df = pd.DataFrame(instruments)
        instr_df = instr_df[instr_df['expiry'] == expiry_dt.strftime("%d%b%Y").upper()]
        return sorted((instr_df['strike']//100).unique().tolist())
