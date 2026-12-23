# Statistics

Dartboard keeps statistics for every player across all the matches they threw: quick play and league matches
alike. X01, Cricket and Around the Clock have their own numbers: pick the game at the top of the page. You can narrow them to one league or to a period (all time, this year, the last 90 days).

Only **finished matches** count. A match you aborted, or one that is still being played, is left out until it ends.
If you undo a match's last checkout the match is live again and drops out of the numbers until it is finished.

## X01

**3-dart average** is the points you score in three darts, on average: 3 times your total points divided by
the darts you threw. Every dart you threw counts, also the ones in a bust. A busted turn scores 0 points but
its darts still count, so busting always costs you average.

During a match, **Match avg** (in Cricket **Match MPR**, marks per round) covers the whole match so far, across all its
legs and sets. **Leg darts** counts the darts of the current leg only.

**First-9 average** is the same calculation for the first nine darts of every leg (your first three turns). It
shows how fast you start, without the finishing. A leg that ended before you threw nine darts counts the darts
you threw (so a quick leg is not punished).

**Checkout %** is the checkouts you made divided by the darts you threw at a double. A dart counts as "at a
double" when the score you had left could be finished with that single dart (for example 40 or 16, or 50 for the
bull), whether it hit or not. A bust at a double counts. Straight-out games have no doubles to aim at.
Only turns entered **dart by dart** count here: when you enter just a turn total, Dartboard knows you
checked out but not how many darts you wasted on doubles, so those turns are left out of both sides of the
fraction. The number stays empty until you have thrown at a double with dart-by-dart entry.

**Highest checkout** is the largest finish you made, from totals or darts. **Best leg** is the fewest darts in a
leg you won (matches from before dart-by-dart entry are not used, because their dart counts are estimated).

**180s, 140+ and 100+** count your turns: 180 is exactly 180, 140+ is every turn of 140 or more (so it includes the
180s) and 100+ every turn of 100 or more (it includes both). **Highest turn** is your best single turn. A bust
scores nothing, so it is never counted.

**Win rate** is matches won divided by matches played; legs are counted the same way.

**Busts** is how often you went over (or left yourself on 1 with a double finish).

## Cricket

**Marks per round** (MPR) is the marks you make with three darts, on average: 3 times your marks divided by the darts
you threw. Only marks that count are in it: those that close a field and those that score. A fourth mark on a field
that everyone has closed is worth nothing, and so is a dart outside 15 to 20 and the bull. The best possible is 9.

**Best turn** is the most marks in one turn. **9 marks** counts the perfect turns, three trebles that all count, and
**5+ marks** every turn with five or more (it includes the nines).

**Best leg** is the fewest darts in a leg you won. **Marks** and **Darts thrown** are your totals.

## Around the Clock

**Hit rate** is the share of your darts that hit the number you were on. With *Doubles* only the doubles count as hits.

**Best turn** is the most numbers you moved on in one turn, and **Three hits in a turn** counts the turns without a miss.
**Best leg** is the fewest darts in a leg you won. All three ways to play count together, with and without the bull.

**Hit rate per number** shows for every number how many of the darts you threw at it hit, so you see where to practise.
It takes the place of the hit map, because the scoreboard only asks whether a dart hit.

## Where the darts land

The hit map colours every field of the board by how often you hit it: the brighter, the more darts. Tap a field to see
its number. Next to it are your most hit fields and the share of trebles, doubles, bulls and misses.

**Compare with** puts the board of another player next to yours. Tap a field on either board to see both numbers. The same
colour means the same share of a player's darts, so it is fair even if one of you has played far more.

It shows the game you picked, and counts darts entered one by one, including those of a bust. Turns entered as a total are left out, because nobody
knows where their darts went.

## Trends

The chart shows your 3-dart average per match (in Cricket your marks per round, in Around the Clock your hit rate), with a smooth line over the last matches to see the direction.
Weeks start on Monday. The API can also give the first-9 average and checkout % per match, week or month.

## Head to head

Pick two players and Dartboard looks at the finished matches of the chosen game they both played in: who won more matches and legs,
and each player's average **in those matches**.

## Old matches (score-only)

Matches from before dart-by-dart entry only stored turn totals, and are marked "score-only". They count for
the averages (every turn is assumed to be three darts), 180s, 100+ and highest checkout, but never for
checkout %, best leg or darts at a double.

## Keeping the numbers right

X01 statistics are stored per leg and player when a leg ends, and removed again if you undo the checkout. The
numbers of the other games always come straight from the turns. To recreate all of them from the stored turns (for example after restoring a backup or repairing data), run:

```bash
docker exec dartboard /entrypoint.sh rebuild_legstats    # or: python manage.py rebuild_legstats
```

It is safe to run as often as you like.
