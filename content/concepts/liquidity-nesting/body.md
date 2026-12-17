## Definition

**Liquidity nesting** is a lower-timeframe pool sitting **inside** a higher-timeframe array: an M15 low inside an H1
discount order block or fair value gap. Running the nested pool delivers price into the array, where the higher
timeframe takes over. Nesting is one of the six multi-timeframe relationships, with
:concept[stacking]{id=liquidity-stacking}, :concept[alignment]{id=liquidity-alignment}, chaining,
:concept[conflict]{id=liquidity-conflict} and confluence.

## Institutional intent

The higher-timeframe participant fills inside his array; the lower-timeframe stops nested in it are the counterparty.
Running them is how the array is reached and the size filled.

## Formation

1. On the higher timeframe, mark a discount array (for longs).
2. On the lower timeframe, find a pool sitting inside it.
3. Price runs the nested pool into the array.

## Confirmation

The run is rejected inside the array and the lower timeframe shifts in the higher timeframe's direction.

## Invalidation

Price closes through the higher-timeframe array.

## Entry

After the shift, in its gap; the array is the location, the nested pool the trigger.

## Stop

Beyond the run, or beyond the array for the structural stop.

## Targets

The higher-timeframe draw.

## Management

The higher timeframe now leads: manage on its swings, not the lower timeframe's.

## Key points

- Location from the higher timeframe, trigger from the lower one.
- The nested pool must sit inside the array, on the right side.
- Nested runs give small stops for higher-timeframe targets.

## Misconceptions

- "Any pool near an array is nested." It must be inside it.
- "The lower timeframe decides the target." The higher timeframe does.
