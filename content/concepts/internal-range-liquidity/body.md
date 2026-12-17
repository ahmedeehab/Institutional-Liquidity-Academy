## Definition

**Internal range liquidity (IRL)** is the liquidity inside a dealing range: its fair value gaps, volume imbalances and
internal swing points. It is paired with :concept[external range liquidity]{id=external-range-liquidity}, the stops
beyond the range's high and low. Price alternates between the two: from external to internal, then from internal to
external.

## Institutional intent

A run beyond the range collects stops and fills size. The fast leg that follows leaves inefficiencies inside the
range; the algorithm comes back to them to rebalance and to fill the orders resting there, then delivers to the
opposite edge. Joining at internal range liquidity is joining the delivery at a fair price.

## Formation

1. A dealing range is defined by an external high and an external low.
2. One edge is run and price shifts back inside with displacement.
3. The shift leaves a fair value gap inside the range: the internal range liquidity.

## Confirmation

Price returns into the gap and reacts from it, ideally from its midpoint, without a body closing through it.

## Invalidation

A body closes through the whole gap, or price returns to the edge it just ran.

## Entry

A limit at the gap's edge or its consequent encroachment.

## Stop

Beyond the external run, or beyond the gap for a tighter stop once the reaction is strong.

## Targets

The opposite external edge of the range.

## Management

Take part at the range's equilibrium and hold the rest for the opposite edge.

## Key points

- External to internal, then internal to external: that rhythm frames most intraday delivery.
- The best internal liquidity is the gap left by the leg that ran the external edge.
- Gaps in discount for longs and in premium for shorts.

## Misconceptions

- "Any gap inside the range is an entry." It needs an external run and a shift first.
- "IRL means the range will hold." IRL is a stop on the way to the opposite edge.
