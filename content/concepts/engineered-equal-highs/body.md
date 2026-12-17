## Definition

**Equal highs** are two or more swing highs within **0.1 ATR** of each other and at least five bars apart (rulebook
`detection.equalLevels`). Traders read them as resistance, so they sell under them with stops just above, while
breakout traders park buy-stop entries above them. Both sets of orders are buy-side liquidity.

## Institutional intent

Price builds the level by failing at the same price several times. Each failure makes the level look safer to sell
under and adds stops above it. When a large seller is ready, a run above the highs triggers those buy stops, and the
seller fills against them at a premium price. The tidier the highs, the more orders they hold.

## Formation

- At least two highs, usually three, inside 0.1 ATR of each other.
- Each test is rejected, but without a deep sell-off: price stays close to the level.
- Best when the highs sit in **premium** of the dealing range and under a higher-timeframe draw that is lower.

## Confirmation

A wick above the highs, **no candle closing above** on the event timeframe, and a return below within three bars.
Then displacement down that breaks the last internal swing low (a market structure shift) and leaves a fair value
gap.

## Invalidation

A candle **closes above** the swept high, or price trades back above the high of the displacement leg. Either means
the buy side was accepted, not used.

## Entry

Sell the retrace into the displacement's fair value gap or into the bearish order block. Never sell the first wick
above the highs: the run can continue until it has taken all the stops.

## Stop

Above the high of the sweep wick, plus spread. The equal-highs level itself is not a stop location; it was just
taken.

## Targets

First the nearest internal sell-side pool, then the opposite edge of the dealing range or the next equal lows. Use
the sell-side pool with the highest liquidity score as the main target.

## Management

Take partial profit at the first internal low and move the stop above the gap once price breaks it. If price closes
back above the fair value gap, close the trade: the shift has failed.

## Key points

- Equal highs are a pool before they are a pattern.
- The sweep is the event; the shift and the gap are the confirmation.
- More touches mean more orders, and more orders mean a sharper sweep.

## Misconceptions

- "Equal highs are resistance." They hold orders, not sellers; expect them to be taken.
- "Sell when price touches the highs." The touch is where the stops are, not the entry.
