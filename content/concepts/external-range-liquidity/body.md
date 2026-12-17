## Definition

**External range liquidity (ERL)** is the liquidity at the edges of a dealing range: the external swing high and low
and the stops beyond them. It pairs with :concept[internal range liquidity]{id=internal-range-liquidity}, the gaps
inside the range. Price is always travelling toward one of them: after an internal fill, the next objective is
external.

## Institutional intent

The range edges hold the largest pools the range has. A delivery from internal to external liquidity is how the
algorithm reaches them; once an edge is run, the orders it needed are filled and the next leg begins, either away from
the edge or through it.

## Formation

1. A dealing range is marked by its external high and low.
2. An internal pool is run and price shifts toward the opposite edge.
3. The external edge in the direction of the shift becomes the target.

## Confirmation

The shift away from the internal run holds its gap, and the delivery reaches the external edge.

## Invalidation

The internal entry is closed through, or the opposite edge is run first.

## Entry

In the gap left by the shift after the internal run.

## Stop

Beyond the internal run.

## Targets

The external edge of the range, and just beyond it where the stops rest.

## Management

Close most of the position as the edge is run; at the edge, decide between reversal and continuation from the
reaction.

## Key points

- Every delivery has an external objective; know it before entering.
- Internal runs are entries; external runs are targets.
- At the edge, the reaction decides the next leg, not the arrival.

## Misconceptions

- "External liquidity is only the daily high and low." Any dealing range has external edges, on any timeframe.
- "Reaching ERL means reversal." It can just as well be the start of an expansion.
