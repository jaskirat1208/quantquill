import asyncio

from alpha_server.routers import ohlc_charts
from alpha_server.routers.ohlc_charts import IndicatorBar


def test_local_indicator_route_uses_candles_without_massive_indicator_calls(monkeypatch):
    def fail_if_massive_client_is_used():
        raise AssertionError("Local indicator calculations must not call Massive.")

    monkeypatch.setattr(ohlc_charts, "get_api_client", fail_if_massive_client_is_used)
    bars = [
        IndicatorBar(timestamp=index, close=float(index))
        for index in range(1, 31)
    ]

    result = asyncio.run(
        ohlc_charts.OHLCChartsRouter().get_local_indicators(bars)
    )

    assert set(result) == {"sma", "ema", "rsi", "macd"}
    assert len(result["sma"]) == 11
    assert result["sma"][0] == {"timestamp": 20, "value": 10.5}
    assert result["rsi"][0] == {"timestamp": 15, "value": 100.0}
    assert result["macd"][0]["timestamp"] == 26
