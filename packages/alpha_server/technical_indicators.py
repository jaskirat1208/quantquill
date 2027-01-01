import math
from typing import Dict, List, Optional, Sequence, Tuple, TypedDict, Union


PricePoint = Tuple[int, float]
CandlePoint = Tuple[int, float, float, float]


class IndicatorPoint(TypedDict):
    timestamp: int
    value: float


class RangePoint(TypedDict):
    timestamp: int
    lower: float
    upper: float


class MACDPoint(IndicatorPoint):
    signal: Optional[float]
    histogram: Optional[float]


def _ema_values(values: Sequence[float], period: int) -> List[Optional[float]]:
    if period < 1:
        raise ValueError("Indicator period must be positive.")

    result: List[Optional[float]] = [None] * len(values)
    if len(values) < period:
        return result

    previous = sum(values[:period]) / period
    result[period - 1] = previous
    multiplier = 2 / (period + 1)

    for index in range(period, len(values)):
        previous = (values[index] - previous) * multiplier + previous
        result[index] = previous

    return result


def calculate_sma(
    prices: Sequence[PricePoint],
    period: int = 20,
) -> List[IndicatorPoint]:
    if period < 1:
        raise ValueError("Indicator period must be positive.")

    result = []
    for index in range(period - 1, len(prices)):
        window = prices[index - period + 1:index + 1]
        result.append({
            "timestamp": prices[index][0],
            "value": sum(point[1] for point in window) / period,
        })
    return result


def calculate_ema(
    prices: Sequence[PricePoint],
    period: int = 20,
) -> List[IndicatorPoint]:
    values = _ema_values([price for _, price in prices], period)
    return [
        {"timestamp": prices[index][0], "value": value}
        for index, value in enumerate(values)
        if value is not None
    ]


def calculate_rsi(
    prices: Sequence[PricePoint],
    period: int = 14,
) -> List[IndicatorPoint]:
    if period < 1:
        raise ValueError("Indicator period must be positive.")

    result = []
    if len(prices) <= period:
        return result

    gains = []
    losses = []
    for index in range(1, period + 1):
        change = prices[index][1] - prices[index - 1][1]
        gains.append(max(change, 0))
        losses.append(max(-change, 0))

    average_gain = sum(gains) / period
    average_loss = sum(losses) / period

    def rsi_value(gain: float, loss: float) -> float:
        if gain == 0 and loss == 0:
            return 50.0
        if loss == 0:
            return 100.0
        if gain == 0:
            return 0.0
        return 100 - (100 / (1 + gain / loss))

    result.append({
        "timestamp": prices[period][0],
        "value": rsi_value(average_gain, average_loss),
    })

    for index in range(period + 1, len(prices)):
        change = prices[index][1] - prices[index - 1][1]
        average_gain = (
            average_gain * (period - 1) + max(change, 0)
        ) / period
        average_loss = (
            average_loss * (period - 1) + max(-change, 0)
        ) / period
        result.append({
            "timestamp": prices[index][0],
            "value": rsi_value(average_gain, average_loss),
        })

    return result


def calculate_macd(
    prices: Sequence[PricePoint],
    short_period: int = 12,
    long_period: int = 26,
    signal_period: int = 9,
) -> List[MACDPoint]:
    if short_period < 1 or long_period < 1 or signal_period < 1:
        raise ValueError("Indicator periods must be positive.")
    if short_period >= long_period:
        raise ValueError("MACD short period must be less than long period.")

    values = [price for _, price in prices]
    short_ema = _ema_values(values, short_period)
    long_ema = _ema_values(values, long_period)
    macd_values: List[Optional[float]] = [
        short - long if short is not None and long is not None else None
        for short, long in zip(short_ema, long_ema)
    ]
    valid_macd = [value for value in macd_values if value is not None]
    signal_values = _ema_values(valid_macd, signal_period)
    first_macd_index = next(
        (index for index, value in enumerate(macd_values) if value is not None),
        len(macd_values),
    )

    result = []
    for index, macd_value in enumerate(macd_values):
        if macd_value is None:
            continue
        signal_index = index - first_macd_index
        signal_value = signal_values[signal_index]
        result.append({
            "timestamp": prices[index][0],
            "value": macd_value,
            "signal": signal_value,
            "histogram": (
                macd_value - signal_value if signal_value is not None else None
            ),
        })

    return result


def calculate_standard_deviation_bands(
    prices: Sequence[PricePoint],
    period: int = 20,
) -> Tuple[List[IndicatorPoint], List[RangePoint], List[RangePoint]]:
    if period < 1:
        raise ValueError("Indicator period must be positive.")

    standard_deviation = []
    one_sigma = []
    two_sigma = []
    for index in range(period - 1, len(prices)):
        window = [price for _, price in prices[index - period + 1:index + 1]]
        mean = sum(window) / period
        deviation = math.sqrt(
            sum((price - mean) ** 2 for price in window) / period
        )
        timestamp = prices[index][0]
        standard_deviation.append({
            "timestamp": timestamp,
            "value": deviation,
        })
        one_sigma.append({
            "timestamp": timestamp,
            "lower": mean - deviation,
            "upper": mean + deviation,
        })
        two_sigma.append({
            "timestamp": timestamp,
            "lower": mean - 2 * deviation,
            "upper": mean + 2 * deviation,
        })

    return standard_deviation, one_sigma, two_sigma


def calculate_atr(
    candles: Sequence[CandlePoint],
    period: int = 14,
) -> List[IndicatorPoint]:
    if period < 1:
        raise ValueError("Indicator period must be positive.")
    if len(candles) < period:
        return []

    true_ranges = []
    for index, (_, high, low, close) in enumerate(candles):
        if index == 0:
            true_range = high - low
        else:
            previous_close = candles[index - 1][3]
            true_range = max(
                high - low,
                abs(high - previous_close),
                abs(low - previous_close),
            )
        true_ranges.append(true_range)

    average_true_range = sum(true_ranges[:period]) / period
    result = [{
        "timestamp": candles[period - 1][0],
        "value": average_true_range,
    }]
    for index in range(period, len(candles)):
        average_true_range = (
            average_true_range * (period - 1) + true_ranges[index]
        ) / period
        result.append({
            "timestamp": candles[index][0],
            "value": average_true_range,
        })

    return result


def calculate_keltner_channels(
    prices: Sequence[PricePoint],
    candles: Sequence[CandlePoint],
    ema_period: int = 20,
    atr_period: int = 14,
    atr_multiplier: float = 2.0,
) -> List[RangePoint]:
    if not math.isfinite(atr_multiplier) or atr_multiplier <= 0:
        raise ValueError("Keltner ATR multiplier must be a positive finite number.")

    ema_by_timestamp = {
        point["timestamp"]: point["value"]
        for point in calculate_ema(prices, ema_period)
    }
    atr_by_timestamp = {
        point["timestamp"]: point["value"]
        for point in calculate_atr(candles, atr_period)
    }

    return [
        {
            "timestamp": timestamp,
            "lower": ema - atr_multiplier * atr_by_timestamp[timestamp],
            "upper": ema + atr_multiplier * atr_by_timestamp[timestamp],
        }
        for timestamp, ema in ema_by_timestamp.items()
        if timestamp in atr_by_timestamp
    ]


def calculate_technical_indicators(
    prices: Sequence[PricePoint],
    candles: Sequence[CandlePoint] = (),
    sma_period: int = 20,
    ema_period: int = 20,
    atr_period: int = 14,
    keltner_atr_multiplier: float = 2.0,
    rsi_period: int = 14,
    macd_short_period: int = 12,
    macd_long_period: int = 26,
    macd_signal_period: int = 9,
) -> Dict[str, Union[List[IndicatorPoint], List[MACDPoint], List[RangePoint]]]:
    ordered_prices = sorted(prices, key=lambda point: point[0])
    if any(not math.isfinite(price) for _, price in ordered_prices):
        raise ValueError("Prices must be finite numbers.")
    ordered_candles = sorted(candles, key=lambda candle: candle[0])
    if any(
        not all(math.isfinite(value) for value in candle[1:])
        or candle[1] < candle[2]
        for candle in ordered_candles
    ):
        raise ValueError("Candle highs and lows must be finite and high must be >= low.")

    standard_deviation, one_sigma, two_sigma = calculate_standard_deviation_bands(
        ordered_prices,
        sma_period,
    )
    atr = calculate_atr(ordered_candles, atr_period)
    return {
        "sma": calculate_sma(ordered_prices, sma_period),
        "ema": calculate_ema(ordered_prices, ema_period),
        "rsi": calculate_rsi(ordered_prices, rsi_period),
        "macd": calculate_macd(
            ordered_prices,
            macd_short_period,
            macd_long_period,
            macd_signal_period,
        ),
        "standard_deviation": standard_deviation,
        "sigma_1": one_sigma,
        "sigma_2": two_sigma,
        "atr": atr,
        "keltner": calculate_keltner_channels(
            ordered_prices,
            ordered_candles,
            ema_period=ema_period,
            atr_period=atr_period,
            atr_multiplier=keltner_atr_multiplier,
        ),
    }
