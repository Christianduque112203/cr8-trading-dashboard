# How CR8 calculates every number

All of these live in `js/calc.js` and are checked by `tests/calc.test.js` (`node --test tests/`).

## What the app knows today
Each trade stores one result: **the % change to the whole account** (`pnl_pct`), entered by the trader.
It does not store entry, exit, stop, size, fees or risk taken. So these are **not shown**, because they would be guesses:
average R-multiple, average risk per trade, gross against net P&L, fees, open exposure.

| Number | Definition |
|---|---|
| Account change | Results compounded in order: `(1 + r1) x (1 + r2) x ... - 1`. +10% then -10% is -1%, not 0. |
| Net result ($) | Account change x the balance at the start of the period. Needs a starting balance in Profile. |
| Account equity ($) | Starting balance x (1 + account change over all trades). |
| Highest equity | The highest point that curve has reached. |
| Win rate | Trades marked Win / all trades. |
| Profit factor | Sum of gains / sum of losses, in % of the account. Shown as "-" when there are no losses. |
| Expectancy | Average result per trade, in % of the account. |
| Average win, average loss | Average of results above zero, and below zero. |
| Max drawdown | Largest drop from a high point, as a % of that high point. |
| Streaks | Longest run of wins, and of losses, in time order. |
| Periods | "7 days" is today and the 6 days before it, on the trader's own clock. |

**Deposits and withdrawals** are not recorded, so dollar figures ignore them. Percentages are not affected.

## Execution score (never uses profit or loss)
| Part | Weight | How |
|---|---|---|
| Risk management | 25% | Starts at 100. No risk:reward written, or below 1:1: -20. Over leveraged: -40. Moved stop loss: -40. |
| Trading plan | 25% | Rules followed: 100. Broken: 70 minus 25 per rule. Averaged with the setup checklist and exit rating when filled in; the rules answer counts twice. |
| Emotional discipline | 20% | Starts at 100. Broke rules or got emotional: -35. Revenge trade: -35. Entered early: -15. A tense feeling written down: -15. Averaged with the patience rating when filled in. |
| Journal completion | 15% | Share of 8 fields filled in: pair, setup, risk:reward, time, lesson, reason for entry, feeling, screenshot. |
| Watchlist use | 15% | Share of trades whose pair was on the watchlist on or before that day, counted from the first watchlist entry. |

A part with nothing to measure is left out and the other weights are scaled up. It is never counted as zero.
A single trade's grade uses the first four parts. A is 85 and up, B 70, C 55, D below that.

## Rank score (ranks and leaderboard)
60% trades that followed the rules, 40% losses kept at 2% of the account or less. Needs 3 trades to be ranked.

## Position size
`risk in money = balance x risk %`, `units = risk in money / distance to the stop`, `lots = units / contract size`.
Contract sizes: forex 100,000, gold 100 ounces, crypto and stocks 1. Prices must be quoted in the account currency,
so pairs such as USD/JPY are not supported yet.

## Phase 2

**R-multiple.** 1R is the distance from the entry to the first stop loss. Long: (exit − entry) / (entry − stop). Short: the same with the signs turned round. Fees are not in this number. When prices are missing but the planned risk is there, R = account change % / planned risk %, which does include fees, and the screen says so. With neither, no R is shown.

**Account change** is typed by the student after fees, so commission and swap are recorded but never subtracted a second time.

**Position size.** Loss on one lot = stop distance × units in one lot × rate. Rate is what 1 unit of the quote currency is worth in the account currency. Size = money at risk / loss on one lot, rounded down to 0.01 lot (0.0001 coin), so the chosen risk is never exceeded. Below the smallest size, no size is given.
- Forex: 100,000 units. Gold: 100 ounces. Silver: 5,000 ounces. Crypto: 1 coin.
- Indices and oil: contracts differ by broker. The page starts from 1 (indices) or 1,000 (oil) and asks the student to check it.
- Rate: 1 when the quote currency is the account currency; 1 / entry when the base currency is; otherwise the European Central Bank reference rate, which the student can change.
- An instrument that is not recognised gets no size.

**Risk center.** Lost today and this week = compounded result of those trades, when negative. Open risk = the planned risk % of every open position added up. "If every stop is hit" = today's loss + open risk. Warnings start at 80% of a limit. A limit in today's briefing replaces the standing daily limit for that day.

**Trades outside your rules** uses only recorded trades. A loss counts as too big when it is more than 1.1 times the limit per trade, to leave room for slippage and fees.

**Archived trades** leave the journal list but still count in every statistic, the calendar and the rank. Otherwise losses could be hidden.
