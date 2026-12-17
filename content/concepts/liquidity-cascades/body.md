## Definition

A **liquidity cascade** is a chain of takes in which each pool's triggered stops push price into the next pool. It starts
with a **breakout** of the first pool and accelerates as the stack of pools is run. Cascades end where the stack ends or
where an opposing PD array absorbs the flow.

## Institutional intent

A participant who wants to move price far with little effort starts the chain at the first pool. The stops there become
market orders in the same direction; when the next pool is close enough, those orders reach it and trigger its stops,
and so on. Each link adds fuel instead of using it.

## Formation

- Several pools stacked in one direction, each within about 1 to 2 ATR of the next.
- A higher-timeframe draw beyond the stack.
- Often high volatility or a release to start the chain.

## Confirmation

The first pool breaks with closes beyond and displacement and is not reclaimed; the next pool is reached quickly, often
faster than the first.

## Invalidation

A return inside the first pool within the window, or a stall at the second pool with displacement back.

## Entry

On the retest of the first broken pool, or in the first fair value gap of the chain.

## Stop

Back inside the first pool.

## Targets

The last pool of the stack; beyond it the chain has no fuel.

## Management

Trail aggressively; cascades end abruptly when the stack runs out.

## Key points

- Cascades are chains: each take fuels the next.
- Spacing of the pools decides whether the chain continues.
- The end of the stack is the end of the move.

## Misconceptions

- "Price is falling because of news." Often it is falling because each pool's stops are feeding the next.
- "Cascades are random crashes." They follow the stack.
