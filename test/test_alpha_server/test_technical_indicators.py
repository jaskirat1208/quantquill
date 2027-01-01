import pytest

from alpha_server.technical_indicators import (
    calculate_ema,
    calculate_atr,
    calculate_keltner_channels,
    calculate_macd,
    calculate_rsi,
    calculate_sma,
    calculate_standard_deviation_bands,
    calculate_technical_indicators,
)


def test_sma_and_ema_use_initial_period_average():
    prices = [(1, 1.0), (2, 2.0), (3, 3.0)]

    assert calculate_sma(prices, period=2) == [
        {"timestamp": 2, "value": 1.5},
        {"timestamp": 3, "value": 2.5},
    ]
    assert calculate_ema(prices, period=2) == [
        {"timestamp": 2, "value": 1.5},
        {"timestamp": 3, "value": 2.5},
    ]


def test_rsi_uses_wilder_smoothing_and_handles_flat_prices():
    prices = [(1, 1.0), (2, 2.0), (3, 1.0), (4, 1.0)]

    assert calculate_rsi(prices, period=2) == [
        {"timestamp": 3, "value": 50.0},
        {"timestamp": 4, "value": 50.0},
    ]
    assert calculate_rsi([(1, 5.0), (2, 5.0), (3, 5.0)], period=2) == [
        {"timestamp": 3, "value": 50.0}
    ]


def test_macd_returns_line_signal_and_histogram():
    prices = [(index, float(index)) for index in range(1, 6)]

    assert calculate_macd(
        prices,
        short_period=2,
        long_period=3,
        signal_period=2,
    ) == [
        {
            "timestamp": 3,
            "value": 0.5,
            "signal": None,
            "histogram": None,
        },
        {
            "timestamp": 4,
            "value": 0.5,
            "signal": 0.5,
            "histogram": 0.0,
        },
        {
            "timestamp": 5,
            "value": 0.5,
            "signal": 0.5,
            "histogram": 0.0,
        },
    ]


def test_standard_deviation_returns_population_sd_and_sigma_clouds():
    prices = [(1, 1.0), (2, 2.0), (3, 3.0)]

    standard_deviation, one_sigma, two_sigma = calculate_standard_deviation_bands(
        prices,
        period=2,
    )

    assert standard_deviation == [
        {"timestamp": 2, "value": 0.5},
        {"timestamp": 3, "value": 0.5},
    ]
    assert one_sigma == [
        {"timestamp": 2, "lower": 1.0, "upper": 2.0},
        {"timestamp": 3, "lower": 2.0, "upper": 3.0},
    ]
    assert two_sigma == [
        {"timestamp": 2, "lower": 0.5, "upper": 2.5},
        {"timestamp": 3, "lower": 1.5, "upper": 3.5},
    ]


def test_atr_uses_true_range_and_keltner_uses_ema_and_atr():
    candles = [
        (1, 2.0, 0.0, 1.0),
        (2, 3.0, 1.0, 2.0),
        (3, 4.0, 2.0, 3.0),
    ]
    prices = [(timestamp, close) for timestamp, _, _, close in candles]

    assert calculate_atr(candles, period=2) == [
        {"timestamp": 2, "value": 2.0},
        {"timestamp": 3, "value": 2.0},
    ]
    assert calculate_keltner_channels(
        prices,
        candles,
        ema_period=2,
        atr_period=2,
        atr_multiplier=2,
    ) == [
        {"timestamp": 2, "lower": -2.5, "upper": 5.5},
        {"timestamp": 3, "lower": -1.5, "upper": 6.5},
    ]


def test_technical_indicators_sort_prices_and_reject_non_finite_values():
    result = calculate_technical_indicators([(2, 2.0), (1, 1.0)])

    assert result["sma"] == []
    assert result["ema"] == []

    with pytest.raises(ValueError, match="finite"):
        calculate_technical_indicators([(1, float("nan"))])

    with pytest.raises(ValueError, match="high must be"):
        calculate_technical_indicators(
            [(1, 1.0)],
            candles=[(1, 0.0, 2.0, 1.0)],
        )
