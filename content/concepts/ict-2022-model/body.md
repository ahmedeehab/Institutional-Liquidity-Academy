## Definition

The **ICT 2022 model** is the academy's reference entry model: a pool is **swept**, price makes a **market structure
shift with displacement**, and the entry is a limit order in the **fair value gap** of that displacement, targeting the
opposing liquidity. Every other model in this library varies one of its parts: the time, the array or the context.

## Institutional intent

The sweep fills the participant's orders against the stops resting beyond the pool. Displacement shows the new
direction has size behind it. The gap it leaves is an area the participant has reason to defend, which is why the first
return into it is the entry.

## Formation

1. A draw on liquidity on the higher timeframe.
2. A pool on the other side of price: equal lows or a clean swing low.
3. The sweep, then displacement through the last lower high.

## Confirmation

The displacement closes above the last lower high and leaves a gap; the first pullback reaches the gap without closing
through it.

## Invalidation

A candle body that closes below the gap's far edge, or a new low below the sweep.

## Entry

A limit at the gap's consequent encroachment (50%), placed after the displacement closes.

## Stop

Below the sweep's low, with a small buffer for spread.

## Targets

The opposing pool the shift points to; partial profit at the first internal high.

## Management

Move the stop to break even when price closes beyond the first internal high; close the rest at the target.

## Key points

- Sweep, shift, gap: in that order, on one timeframe.
- No displacement, no trade.
- The target must offer at least 2 R before the setup is worth taking.

## Misconceptions

- "Any gap after a sweep." The gap must be part of the leg that shifted structure.
- "Enter on the sweep." The sweep only qualifies the setup; the gap is the entry.
