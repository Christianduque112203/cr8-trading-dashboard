# How CR8 calculates every number

All of these live in `js/calc.js` and are checked by `tests/calc.test.js` (`node --test tests/`).

## What the app knows
Every trade has **the % change to the whole account** (`pnl_pct`), entered by the trader after fees. Prices, stop, target, size, planned risk, fees, times and feelings are optional. A number that needs something the trader did not fill in is left out, never guessed.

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
| Risk management | 25% | Starts at 100. No risk:reward written, or below 1:1: -20. Over leveraged: -40. Moved stop loss: -40, otherwise "did not keep to the risk plan": -30. |
| Trading plan | 25% | Rules followed: 100. Broken: 70 minus 25 per rule. Averaged with the setup checklist and exit rating when filled in; the rules answer counts twice. |
| Emotional discipline | 20% | Starts at 100. Broke rules or got emotional: -35. Revenge trade: -35. Entered early: -15. A tense feeling written down, before or during: -15. Averaged with the patience rating when filled in. |
| Journal completion | 15% | Share of 8 fields filled in: pair, setup, risk:reward, time, lesson, reason for entry, feeling, screenshot. |
| Watchlist use | 15% | Share of trades whose pair was on the watchlist on or before that day, counted from the first watchlist entry. |

A part with nothing to measure is left out and the other weights are scaled up. It is never counted as zero.
A single trade's grade uses the first four parts. A is 85 and up, B 70, C 55, D below that.

## Rank score (ranks and leaderboard)
60% trades that followed the rules, 40% losses kept at 2% of the account or less. Needs 3 trades to be ranked.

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

## Phase 3

**Average R** uses only trades where R can be worked out; the page says how many were left out. **Target captured** = the real R of a winning trade / its planned R, averaged.

**How trades end** (prices only). Reached the target: 95% of the planned R or more. Stopped out: -0.9R to -1.1R. Lost more than planned: below -1.1R. Cut before the stop: -0.05R to -0.9R. About even: within 0.05R of zero.

**True win rate range** is the 95% Wilson interval. 6 wins of 10 means somewhere from 31% to 83%.

**Patterns.** For every pair, setup, session, weekday, direction, timeframe, planned risk:reward and some pairs of these with 5 trades or more: (average of the group - average of all trades) / (spread of all results / square root of the group's trades). Shown from 1 upward. "Holding up" needs 20 trades and 2.5 or more; everything else is called an early sign. Groups holding exactly the same trades are listed once.

**After losses.** "Within an hour" counts from the exit of the losing trade, or from its entry when no exit time was logged. "Risk raised" means planned risk more than 1.25 times that of the loss before it.

**Impulsive entries** are trades marked entered early, no clear setup or revenge, rated C, under 40% on the checklist, or entered feeling rushed, angry or bored.

**Feelings** are matched by word, tense ones first, so "calm, then FOMO" counts as FOMO. Words the app does not know are counted and left out.

**Sustainability** = 30% reward against risk (average win / average loss, full marks at 2), 30% rules followed, 20% steadiness (100 - 6 x standard deviation), 20% drawdown (100 - 2.5 x deepest drawdown).

**Accounts** are compared in %, each from its own start. Dollar figures are shown only for all accounts together, because one starting balance is stored.

**Execution score compared with the period before** needs 3 trades in that earlier period. "Costs you" = the part's weight x what it is short of 100.

## Phases 4 to 6

**Challenges** are worked out from the journal for one calendar month and need no sign-up. None uses profit or the number of trades taken as a goal.

**Monthly report** uses the same formulas as the other pages, for one month. It compares with the month before when that month has 3 trades or more.

**1-on-1 prep** uses the last 30 days, or every trade when there are fewer than 3 in that time. Each point is backed by counted trades and ordered by how often it happened and whether it cost money.

**Prop firm tracker.** Balance = closed trades compounded from the start date. Daily loss = balance at the start of the day minus now. Maximum loss = starting balance (or highest balance, if trailing) minus now. All in % of the starting balance. Open trades and fees not included in the logged result are not seen.

**Risk simulator.** 2,000 runs. Each trade is drawn at random from the student's own R results (20 or more needed), or is a win with the typed win rate. Account change per trade = R x risk %, compounded. A run stops when it reaches the target or breaks a loss rule. The band holds the middle 80% of runs. "If your real edge is a little lower" repeats it with every result reduced by one standard error of the average R.
