## Definition

A **liquidity chain** is a sequence of pools linked by delivery. Price runs one pool, and that run supplies the orders
and the structure for the move to the next pool; the chain ends at the higher-timeframe draw. Where a
:concept[cascade]{id=liquidity-cascades} breaks pools one after another in a single run, a chain takes them in stages,
with a pause and a new entry at each link.

## Institutional intent

Size is built in stages. Each pool taken fills part of the position and becomes the base of the next leg. Reading the
chain tells you which pool is the next link, where the chain ends, and when a link that holds means the chain is
broken.

## Formation

1. The final link is the higher-timeframe draw.
2. Between price and the draw sit intermediate pools: the links.
3. Each link is run (often first a small pool against the chain), then price shifts toward the next link.

## Confirmation

The run of a link is followed by a shift toward the next link that holds its gap.

## Invalidation

A link holds, or price closes back through a link already taken.

## Entry

At each link: after the run against the chain, in the gap of the shift toward the next link.

## Stop

Beyond the run that started the current link.

## Targets

The next link; the final target is the draw.

## Management

Take profit at each link and re-enter on the next run and shift rather than holding blindly through the chain.

## Key points

- Map the links before the session; trade one link at a time.
- A chain ends at the draw; do not extend it without a new reason.
- A link that holds is information: the chain may be broken.

## Misconceptions

- "A chain is a cascade." A cascade breaks pools in one run; a chain pauses and re-enters at each link.
- "The whole chain is one trade." Each link is its own entry, stop and target.
