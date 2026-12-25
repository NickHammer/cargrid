# CarGrid design experiments

Contact Sheet selected for production · December 24, 2026

The following comparison instructions apply only to the archived `alt-design` branch. Production uses Contact Sheet for every player. There is no randomized experiment running.

Use the design selector on a daily or archive board, or open `/?design=sheet`, `/?design=pit`, `/?design=tower` or `/?design=original`. All designs share the same saved guesses. The garage reads solved models from saved games in this browser. The week starts Monday and records live daily guesses from the preview onward.

The preview is self-selected. When analytics is enabled, `daily_play` counts a browser’s first live guess each day. `next_day_play` attributes a return to the previous play date and its first design. Compare those counts for the same mature date to estimate daily return. `result_shared` measures attempts, `result_copied` measures successful clipboard writes and `copy_fallback` measures manual fallback. These are descriptive metrics. The randomized test below remains a proposal.

## Make the finished grid worth coming back to

The player spends nine guesses building a photo collection. Today a blurred results dialog covers it on the last guess. Start by testing whether leaving that collection visible makes finishing more satisfying and brings players back tomorrow. Keep the existing Pit Lane design as the control.

Success means more people play another daily puzzle the next day. A longer session could just mean search got harder.

## Three directions to prototype

Use the same puzzle, guesses, photos and scores in each comparison. Give each direction an empty board, a search with the keyboard open, and a finished board. Start at phone size.

| Direction | Visual system | Interaction to try | Question |
| --- | --- | --- | --- |
| Pit Lane, refined | Keep asphalt, amber, cyan and the start lights. Use bold numerals and quieter borders. | Replace the three overlapping counters with solved and guesses left. Highlight both clues on selection. | Can a newcomer make the first guess without opening Help? |
| Contact Sheet | Warm ivory paper, charcoal type, red frame numbers and narrow white photo gutters. Use a condensed headline and small monospaced captions. | Each solve develops into a captioned print. The final board stays visible with a score strip below. | Do players recognize their own collection and want to keep or share it? |
| Timing Tower | Midnight navy, white timing digits, mint selection line and amber warnings. Flat rows and fine dividers. | A compact horizontal strip marks each guess. On desktop, search sits beside the board. On mobile, the selected clues stay above the keyboard. | Does a clearer record of attempts help players recover from a miss? |

Keep the wordmark, 3×3 geometry, daily puzzle, autocomplete ranking and nine-guess rule consistent. Open directly on the board. Avoid an intro screen, sign-in gate or added currencies.

## First release candidate

Borrow the Contact Sheet finish inside the current Pit Lane theme. This isolates the layout change before trying a different palette or type system.

| Moment | Proposed behavior |
| --- | --- |
| Last guess | Leave all nine tiles visible. Distinguish missed squares with the text “Example” and a different border so a revealed answer never looks earned. |
| Result | Replace the counters with “7 of 9 solved”. Use the former footer space for “Copy result” and “Stats”. Keep navigation reachable. Move focus to a polite score announcement without stealing focus from an active control. |
| Next puzzle | Replace “New grid tomorrow” with “Next grid at midnight” in local time. Show “Play today’s grid” on an archive finish. Preserve the existing rollover prompt during an unfinished game. |
| Return on the same day | Restore the completed grid immediately. Stats opens the existing detailed panel and returns focus to its trigger on close. |
| Small screens | Preserve legible clues and touch targets. If the strip cannot fit, allow scrolling to secondary actions. Never clip controls behind the browser toolbar. |

Test with 0/9, 7/9 and 9/9. A player who misses every square should still be able to learn from the examples. Keep the copied result spoiler-free.

## Second experiment

If the finish works, test a seven-day activity strip on the results screen. Mark days the player actually guessed on that day's live puzzle. Leave gaps neutral. Use “Played 4 days this week” instead of a broken-streak warning. Give returning players the current puzzle immediately.

Record activity prospectively. Existing saves only identify the puzzle date, so an archive play can fill an earlier date in the current streak. Leave unknown days unmarked and keep the existing all-time stats available. Test the strip separately from the new visual theme.

## Measure return play

**Primary measure** — Of eligible browsers making their first live daily guess in the experiment on local date D, what fraction make a live guess on D+1? Count each browser once per experiment. Exclude archive routes, stale boards left open past midnight, reloads and incomplete observation windows. This measures return on the same browser. Clearing storage or changing devices breaks continuity.

1. Establish a baseline before changing the finish. Check daily volume, completion, return rate and mobile share over two full weeks. Use this to choose a worthwhile lift, sample size and end date before testing.
2. Assign eligible browsers 50/50 on their first live guess, before the finish can appear. Persist the arm separately from saved games. Compare concurrent groups on the same puzzles. Include everyone assigned, including players who leave early.
3. Store enrollment date, arm and event flags locally. Emit one enrollment event and one next-day return event at most, each carrying experiment, arm and enrollment date. Use local calendar dates across daylight saving changes. Send no car names, searches or persistent player IDs. If storage is unavailable, serve the control and exclude that browser from measurement.
4. Record completion and finish exposure separately. Track copy attempts, successful clipboard writes and manual fallback separately. The existing `result_shared` fires before the clipboard write and cannot prove a share. Check event counts against local test scenarios before rollout.
5. Compare absolute percentage-point lift and a 95% interval after every cohort has had its next day. Review daily completion, mobile layout failures and copy success as guardrails. Predefine acceptable losses using baseline data. If results are inconclusive, keep the control. If traffic is too low, use observed play sessions to improve usability without claiming a retention lift.

For later experiments that change the opening screen, assign on first board view and measure first-guess conversion from that point. A first-guess denominator would hide people who leave before playing.

## Build and review order

1. Create branch-only previews with a local theme selector and fixed sample states. Keep preview analytics off. Compare at 320×568, 390×844 and 1440×900, plus keyboard navigation, 200% zoom and reduced motion.
2. Ask first-time and returning players to make a guess, recover from a miss, identify earned cars, copy a score and explain when the next puzzle opens. Record where they hesitate before explaining anything.
3. Map semantic CSS variables in `src/app/globals.css` for page, tile, clue, selection, earned answer, example, warning and focus. Keep shared game logic in `Game.tsx`. Reuse `Grid.tsx`, `GuessInput.tsx` and `ShareResult.tsx` across themes.
4. Verify saves, archive navigation, midnight rollover, clipboard failure and analytics deduplication. Run lint, tests, grid validation and the static build. Keep the experiment switch independent of game state so rollback preserves every guess.
5. Review the previews before any production experiment. Netlify previews currently disable analytics. A branch preview alone cannot measure live retention.
