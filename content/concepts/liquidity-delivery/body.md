## Definition

**Liquidity delivery** is price travelling from one pool to the next. A delivery leg begins with a level that is
**broken and accepted** (the breakout that starts it), runs through the intermediate pools in its path, and ends at the
draw. Delivery is measured by **efficiency**: the net move divided by the path length over the rulebook's 50-bar
lookback. Efficient legs move far with little overlap.

## Institutional intent

When a participant needs the orders at a distant pool, price is delivered there. The breakout at the start supplies the
first orders; each intermediate pool on the way supplies more; the draw is where the position is completed or reversed.

## Formation

- A starting level with orders beyond it.
- A higher-timeframe draw in the direction of the break.
- Intermediate pools between start and draw, which become waypoints.

## Confirmation

The starting level breaks with closes beyond and displacement, holds through the window, and the leg's efficiency stays
above about 0.5.

## Invalidation

A return inside the starting level within the window, or a sweep at an intermediate pool followed by displacement
against the leg.

## Entry

On the far-side retest of the starting level or in the first fair value gap of the leg.

## Stop

Back inside the starting level, beyond the retest swing.

## Targets

Intermediate pools as partial targets, the draw as the final one.

## Management

Scale out at each intermediate pool; keep a runner while efficiency holds.

## Key points

- Delivery is pool to pool.
- Efficiency separates delivery from rotation.
- Intermediate pools are waypoints, not reversals, unless displacement says otherwise.

## Misconceptions

- "Every pool reached is a turning point." In delivery most are waypoints.
- "Delivery is fast." It is efficient; speed varies with the session.
