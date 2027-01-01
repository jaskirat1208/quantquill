
from fastapi import APIRouter, Query

from alpha_server.core.route_registry import register_route
from alpha_server.core.massive_errors import massive_http_exception
from quantquill.data.angel_one.utils.app import AngelOneSmartApp
from quantquill.data.av_massive.query import get_api_client
from massive.exceptions import BadResponse

@register_route(prefix="/api/v1/ohlc", tags=["marketdata"])
class OHLCChartsRouter:
    def __init__(self, prefix: str = "", tags: list = None, dependencies: list = None):
        self.router = APIRouter(prefix=prefix, tags=tags, dependencies=dependencies)
        self.router.add_api_route("/", self.get_client_data, methods=["GET"])


    async def get_client_data(self, 
            symbol=Query(..., description="Underlying symbol"),
            start_date=Query(..., description="Start date (YYYY-MM-DD)"),
            end_date=Query(..., description="End date (YYYY-MM-DD)"),
            multiplier: int = Query(1, ge=1, description="Candle interval multiplier"),
            interval=Query(..., description="Interval: (second|minute|hour|day|week|month|quarter|year)")
        ):
        # Logic to retrieve client data for OHLC charts

        client = get_api_client()
        try:
            return list(client.list_aggs(
                symbol,
                multiplier,
                interval.lower(),
                start_date,
                end_date,
                adjusted="true",
                sort="asc",
            ))
        except BadResponse as error:
            raise massive_http_exception(error) from error