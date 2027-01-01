
from typing import List, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from alpha_server.core.route_registry import register_route
from alpha_server.core.massive_errors import massive_http_exception
from quantquill.data.angel_one.utils.app import AngelOneSmartApp
from quantquill.data.av_massive.query import get_api_client
from massive.exceptions import BadResponse
from alpha_server.technical_indicators import calculate_technical_indicators


class IndicatorBar(BaseModel):
    timestamp: int
    high: float
    low: float
    close: float


class IndicatorParameters(BaseModel):
    sma_period: int = Field(20, ge=1, le=5000)
    ema_period: int = Field(20, ge=1, le=5000)
    atr_period: int = Field(14, ge=1, le=5000)
    keltner_atr_multiplier: float = Field(2.0, gt=0, le=10)
    rsi_period: int = Field(14, ge=1, le=5000)
    macd_short_period: int = Field(12, ge=1, le=5000)
    macd_long_period: int = Field(26, ge=1, le=5000)
    macd_signal_period: int = Field(9, ge=1, le=5000)


class IndicatorCalculationRequest(BaseModel):
    bars: List[IndicatorBar]
    parameters: IndicatorParameters = Field(default_factory=IndicatorParameters)


@register_route(prefix="/api/v1/ohlc", tags=["marketdata"])
class OHLCChartsRouter:
    def __init__(self, prefix: str = "", tags: list = None, dependencies: list = None):
        self.router = APIRouter(prefix=prefix, tags=tags, dependencies=dependencies)
        self.router.add_api_route("/", self.get_client_data, methods=["GET"])
        self.router.add_api_route(
            "/indicators/",
            self.get_indicators,
            methods=["POST"],
        )


    async def get_client_data(self, 
            symbol=Query(..., description="Underlying symbol"),
            start_date=Query(..., description="Start date (YYYY-MM-DD)"),
            end_date=Query(..., description="End date (YYYY-MM-DD)"),
            multiplier: int = Query(1, ge=1, description="Candle interval multiplier"),
            interval: Literal[
                "second",
                "minute",
                "hour",
                "day",
                "week",
                "month",
                "quarter",
                "year",
            ] = Query(..., description="Supported OHLC interval"),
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

    async def get_indicators(self, request: IndicatorCalculationRequest):
        prices = [(bar.timestamp, bar.close) for bar in request.bars]
        candles = [
            (bar.timestamp, bar.high, bar.low, bar.close)
            for bar in request.bars
        ]
        parameters = request.parameters
        try:
            return calculate_technical_indicators(
                prices,
                candles=candles,
                sma_period=parameters.sma_period,
                ema_period=parameters.ema_period,
                rsi_period=parameters.rsi_period,
                macd_short_period=parameters.macd_short_period,
                macd_long_period=parameters.macd_long_period,
                macd_signal_period=parameters.macd_signal_period,
                atr_period=parameters.atr_period,
                keltner_atr_multiplier=parameters.keltner_atr_multiplier,
            )
        except ValueError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error