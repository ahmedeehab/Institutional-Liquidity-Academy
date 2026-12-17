## Definition

**Killzones** are the windows when the delivery algorithm is most active: **London 02:00 to 05:00**, **New York AM
07:00 to 10:00** and the **London close 10:00 to 12:00** New York time, with the Asian session as the quiet build-up.
Setups that form inside a killzone follow through; the same pattern outside one often does not.

## Institutional intent

Size moves when volume is present. The largest participants trade inside these windows, so a run of liquidity inside a
killzone is likely followed by a real delivery, while a run outside one is more often noise.

## Formation

1. The killzones are fixed windows on the New York clock.
2. Pools are marked before the window opens.
3. Inside the window, a pool is run and price shifts.

## Confirmation

The run and the shift both happen inside the window, and the delivery continues after it.

## Invalidation

The setup forms outside a window, or the shift stalls when the window ends.

## Entry

In the gap of a shift that happens inside the killzone.

## Stop

Beyond the run.

## Targets

The next pool; most killzone deliveries reach it before the window after.

## Management

Reduce as the window ends if the delivery has not started.

## Key points

- Time is a filter: no window, no trade.
- The killzone does not replace the run and the shift; it qualifies them.
- London and New York AM are the most reliable windows.

## Misconceptions

- "Anything inside a killzone works." A pool still has to be run.
- "Killzones are the same every season." They follow New York time, which moves with daylight saving.
