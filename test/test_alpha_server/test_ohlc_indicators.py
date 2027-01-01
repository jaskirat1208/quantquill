import asyncio
from unittest.mock import Mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

from alpha_server.routers import ohlc_charts
from alpha_server.routers.ohlc_charts import (
    IndicatorBar,
    IndicatorCalculationRequest,
    IndicatorParameters,
)


def test_local_indicator_route_uses_candles_without_massive_indicator_calls(monkeypatch):
    def fail_if_massive_client_is_used():
        raise AssertionError("Local indicator calculations must not call Massive.")

    monkeypatch.setattr(ohlc_charts, "get_api_client", fail_if_massive_client_is_used)
    bars = [
        IndicatorBar(
            timestamp=index,
            high=float(index) + 1,
            low=float(index) - 1,
            close=float(index),
        )
        for index in range(1, 31)
    ]

    result = asyncio.run(
        ohlc_charts.OHLCChartsRouter().get_indicators(
            IndicatorCalculationRequest(
                bars=bars,
                parameters=IndicatorParameters(
                    sma_period=5,
                    ema_period=3,
                    rsi_period=2,
                    macd_short_period=2,
                    macd_long_period=4,
                    macd_signal_period=2,
                ),
            )
        )
    )

    assert set(result) == {
        "sma",
        "ema",
        "rsi",
        "macd",
        "standard_deviation",
        "sigma_1",
        "sigma_2",
        "atr",
        "keltner",
    }
    assert len(result["sma"]) == 26
    assert result["sma"][0] == {"timestamp": 5, "value": 3.0}
    assert result["ema"][0] == {"timestamp": 3, "value": 2.0}
    assert result["rsi"][0] == {"timestamp": 3, "value": 100.0}
    assert result["macd"][0]["timestamp"] == 4
    assert result["standard_deviation"][0] == {
        "timestamp": 5,
        "value": 1.4142135623730951,
    }
    assert result["atr"][0] == {"timestamp": 14, "value": 2.0}


def test_ohlc_route_rejects_unsupported_interval(monkeypatch):
    client = Mock()
    monkeypatch.setattr(ohlc_charts, "get_api_client", lambda: client)
    app = FastAPI()
    app.include_router(ohlc_charts.OHLCChartsRouter(prefix="/api/v1/ohlc").router)

    response = TestClient(app).get(
        "/api/v1/ohlc/",
        params={
            "symbol": "AAPL",
            "start_date": "2026-01-01",
            "end_date": "2026-01-31",
            "interval": "invalid",
        },
    )

    assert response.status_code == 422
    client.list_aggs.assert_not_called()


def test_ohlc_route_accepts_supported_interval(monkeypatch):
    client = Mock()
    client.list_aggs.return_value = []
    monkeypatch.setattr(ohlc_charts, "get_api_client", lambda: client)
    app = FastAPI()
    app.include_router(ohlc_charts.OHLCChartsRouter(prefix="/api/v1/ohlc").router)

    response = TestClient(app).get(
        "/api/v1/ohlc/",
        params={
            "symbol": "AAPL",
            "start_date": "2026-01-01",
            "end_date": "2026-01-31",
            "interval": "day",
        },
    )

    assert response.status_code == 200
    client.list_aggs.assert_called_once()
