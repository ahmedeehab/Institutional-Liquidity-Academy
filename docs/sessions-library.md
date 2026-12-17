# Sessions, SMT and Timeframes (the sixth library)

The time, correlation and multi-timeframe concepts, at `/sessions/`: 14 concepts in three families, each with the full
concept format (classification, 14 market conditions, 9 archetypes with QA-passed seeds, 11 body sections, questions,
cards, a recipe and the study guide).

| Family | Concepts |
| --- | --- |
| Time and sessions (`time-session`) | Asian session, London session, New York session, killzones, midnight open, Judas swing, session manipulation |
| SMT and correlated markets (`smt`, new in v1.0) | SMT divergence, SMT continuation, correlated pair analysis |
| Multi-timeframe liquidity (`mtf`) | Liquidity nesting, liquidity stacking, liquidity alignment, liquidity conflict |

## How the examples are generated

The recipes use the scenario engine's existing vocabulary, so nothing in the generator changed (the fingerprint of the
earlier libraries is identical):

- **Sessions** anchor their runs to the New York clock: `session: london+20` (the London open killzone, 02:00 to 05:00),
  `ny-am+100`, `silver-bullet-am+5`, or a clock time (`clock: '09:52'`). The Asian range is a `session-extreme` build;
  London and New York runs target it (`asia.low`, `asia.high`) or the previous session's swing.
- **The midnight open** uses the power-of-three take (`candle: power-of-three`) for the run below the open.
- **SMT** recipes set `correlated: true` and add an `smt` event: the primary market takes the extreme and the
  correlated one refuses it; the chart shows both.
- **Multi-timeframe** recipes use `htf: with` (alignment, nesting) or `htf: against` (conflict), `poi: any` for the run
  into a higher-timeframe array (nesting), and `which: strongest | nearest` for the delivery target.

## Wiring

The library is wired like the others (see the checklist in [`architecture.md`](architecture.md)): `LIBRARY_IDS` and
`LIBRARY_FAMILIES` (`sessions: ['time-session', 'smt', 'mtf']`), `SESSIONS_CONCEPT_GROUPS` in the taxonomy, the
compiler's missing-concept check, labels, the route (`sessions`), its metadata, the navigation under Learn, the clock
icon, the page and its budget. `tests/unit/libraries.test.ts` checks the wiring of all six libraries.

## Related concepts elsewhere

The session and time entry models (London and New York open models, London close reversal, the daily power of three,
the New York PM continuation, the silver bullet, the Venom model) are in Entry Models; the A+ killzone models in
A+ Trade Models; session inducement and SMT inducement in the Inducement Library.
