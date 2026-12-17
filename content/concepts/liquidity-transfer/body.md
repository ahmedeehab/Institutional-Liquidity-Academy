## Definition

**Liquidity transfer** links two pools on opposite sides of price. The **source** pool is swept to enter; the
**destination** pool is where the position is exited or reversed. The concept frames a trade as a trip with a known
start and end: the sell-side below pays for the trip to the buy-side above, or the reverse.

## Institutional intent

Entering at the source fills the participant against the stops there; exiting at the destination fills against the
breakout traders and stops there. Risk is transferred twice: from the stopped-out traders to the participant, then from
the participant to the traders who buy the destination's breakout.

## Formation

- Two clear pools on opposite sides of price, at least about 2 ATR apart.
- The source closer to price, usually the side opposite the higher-timeframe draw.
- The destination aligned with the draw.

## Confirmation

A sweep of the source (no close beyond, quick rejection) and displacement toward the destination.

## Invalidation

Acceptance beyond the source pool.

## Entry

After the shift, in the displacement's fair value gap.

## Stop

Beyond the source sweep's extreme.

## Targets

The destination pool, just before it: the transfer completes there.

## Management

Exit into the destination's liquidity; do not hold for a breakout of it without a new read.

## Key points

- Every trade is a trip from one pool to another.
- Name the source and the destination before entering.
- Exit into the destination's orders.

## Misconceptions

- "Hold for more after the destination." The destination's orders are your exit liquidity.
- "Any two pools make a transfer." The destination must be worth the trip.
