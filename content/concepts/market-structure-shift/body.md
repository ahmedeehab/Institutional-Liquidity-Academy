## Definition

A **market structure shift (MSS)** is a **sweep of external liquidity** followed within **ten bars** (rulebook
`classification.mssWindowBars`) by a **displacement that closes through the opposite internal swing**. It is classified
as the **hybrid sweep → breakout**: the sweep at the extreme, then the breakout of the internal swing.

## Institutional intent

A participant reversing a market needs a fill and proof. The sweep provides the fill: the stops beyond the external
swing become the orders the participant trades against. The displacement through the internal swing provides the proof:
the traders who sold the sweep are trapped, and their exits feed the new move.

## Formation

- An external pool: the swing high or low of the dealing range, ideally at a higher-timeframe array.
- An internal swing on the near side: the last swing that held the approach.
- The sweep, then the break of that internal swing.

## Confirmation

1. The take is a sweep: a wick through, no close beyond, back inside within three bars.
2. Within ten bars, a candle closes through the internal swing with displacement.
3. The displacement leaves a fair value gap.

## Invalidation

A close beyond the swept extreme.

## Entry

In the shift's fair value gap or order block, on the retrace.

## Stop

Beyond the swept extreme, plus spread.

## Targets

Internal liquidity first, then the opposite external swing of the dealing range.

## Management

Take a partial at the first internal pool and trail behind the new structure.

## Key points

- MSS = a sweep, then displacement through the internal swing within 10 bars.
- The swept extreme is the invalidation.
- Without the sweep, the same break is a CHoCH.

## Misconceptions

- "Any break of an internal swing is an MSS." It needs the sweep first and displacement.
- "The shift candle is the entry." The entry is the retrace into the gap it leaves.
