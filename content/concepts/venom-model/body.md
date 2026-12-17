## Definition

The **Venom model** is a New York open model, built for index futures. Mark the high and low of the **08:00 to 09:30**
range. After the 09:30 cash open, price usually runs one side of that range (the wrong-way move), then reverses with
displacement and leaves a fair value gap. The entry is that gap; the target is the opposite side of the range.

## Institutional intent

The pre-open range collects stops on both sides. The cash open brings volume, and the algorithm uses it to run one
side of the range against the day's direction before delivering to the other side. The model trades the reversal, not
the run.

## Formation

1. 08:00 to 09:30: the range forms; its high and low are the references.
2. After 09:30: one side is run.
3. Price shifts back inside the range and leaves a gap.

## Confirmation

The run closes back inside the range and the shift leaves a gap (often forming a balanced price range with the run).

## Invalidation

Bodies hold beyond the range side after the open: the run was the real move.

## Entry

A limit at the edge of the gap left by the shift back inside.

## Stop

Beyond the extreme of the run.

## Targets

The opposite side of the range, then the next pool.

## Management

Take most of the trade at the opposite side of the range; the model is one delivery, not the whole day.

## Key points

- The range is 08:00 to 09:30 New York time; the trade begins after 09:30.
- The run is the trap; the reversal back inside is the trade.
- Built for index futures; the same idea works for the London 01:30 to 03:00 range.

## Misconceptions

- "Trade the break of the range." The first break after the open is the trap.
- "Any time of day works." The model is defined by the open.
