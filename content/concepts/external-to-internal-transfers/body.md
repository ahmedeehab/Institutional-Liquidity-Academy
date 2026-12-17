## Definition

An **external-to-internal transfer** is the return leg after price sweeps external liquidity at the edge of the dealing
range. Having used the orders outside, price comes back inside to **rebalance**: it fills the fair value gaps and takes
the minor swings it left on the way out. The trigger is a **sweep** of the external pool; the targets are internal.

## Institutional intent

The leg to the external pool was fast and one-sided, so it left imbalances. Once the external orders have filled the
participant, there is no reason to stay outside; price returns to the inefficient prices to offer the side that was
skipped and to collect the internal stops.

## Formation

- A delivery leg that reached the external pool and left fair value gaps behind.
- A sweep of the external pool: no close beyond, quick rejection.
- The higher-timeframe draw ends at this pool.

## Confirmation

Displacement back inside after the sweep, breaking the last internal swing.

## Invalidation

Acceptance beyond the external pool.

## Entry

On the retrace into the shift's gap, or the optimal trade entry zone of the reversal leg.

## Stop

Beyond the sweep's extreme.

## Targets

The nearest internal fair value gap or minor swing first, then equilibrium.

## Management

Take most of the position at the first internal target; this is a rebalancing leg, not a new trend.

## Key points

- External sweep first, internal targets second.
- The leg out tells you where the internal targets are.
- Targets are modest: it is a rebalance.

## Misconceptions

- "The sweep starts a new trend." Usually it starts a rebalance.
- "Price must return to the opposite edge." Often it stops at the first internal gap.
