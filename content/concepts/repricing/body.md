## Definition

**Repricing** is a fast move from one price delivery array to the next that rebalances the inefficiency an earlier leg
left. A one-sided leg leaves gaps where price was offered only one way. After the pool at the end of that leg is run,
price reprices back through those gaps toward fair value and pauses at the next array.

## Institutional intent

Inefficient price is unfinished business: orders rest in the gaps and price was never offered fairly there. Once the
liquidity at the end of the leg has been used, the algorithm reprices through the inefficiency, filling those orders,
before it decides the next delivery.

## Formation

1. A one-sided leg leaves fair value gaps or a void.
2. At its end, a pool is run.
3. Price shifts and moves back through the gaps with large bodies.

## Confirmation

The repricing leg trades through the earlier gaps without stalling and reaches the array at the origin of the earlier
leg.

## Invalidation

The repricing stalls at the first gap and price returns to the run's extreme.

## Entry

After the run and the shift, in the first gap the repricing leg leaves.

## Stop

Beyond the run.

## Targets

The origin of the earlier leg, or the array that ends the inefficiency.

## Management

Expect speed: take most of the trade at the end of the inefficiency; repricing is a rebalance, not a trend.

## Key points

- Repricing needs an inefficiency to rebalance and a run to start from.
- It moves from array to array; the next array is its target.
- Speed through the gaps is the signature.

## Misconceptions

- "Repricing is any retracement." Repricing follows a run and moves through inefficiency, fast.
- "After repricing the trend reverses." The rebalance is often followed by the original direction.
