# Game rules

Dartboard scores X01 matches for one to eight players. This page describes the options exactly as the
scoring rules implement them.

## Starting score

A leg starts at 301, 501 or 701 points (any start from 2 upwards is accepted). Every turn subtracts the
points you score from your remaining score. Whoever reaches exactly zero wins the leg.

## Finishing (out rule)

| Option | You must finish with |
| --- | --- |
| Straight out | Any dart. |
| Double out (default) | A double, including the double bull (50). |
| Master out | A double or a treble. |

With double out or master out:

- Remaining **1** cannot be finished, so a turn that would leave you on 1 is a bust.
- Reaching zero with a dart that is not allowed (for example a single) is a bust.

With straight out, a remaining score of 1 is fine.

## Starting (in rule)

| Option | Points count from |
| --- | --- |
| Straight in (default) | The first dart. |
| Double in | Your first double (the double bull counts). Darts before it score nothing. |

If a turn is a bust, the whole turn is undone, including opening the leg. You then start again from
your first double in your next turn.

## Bust

A turn is a bust when it takes you below zero, leaves you on 1 (double and master out), or reaches zero
without a valid finishing dart. A bust scores nothing and your remaining score goes back to what it was
before the turn. A bust ends the turn at once, so no more darts can be entered after it.

## Entering totals or darts

You can enter a turn dart by dart or as a total.

- With a **total** the app does not know your darts. Reaching exactly zero is accepted as a checkout, and with
  double in you are assumed to be in already. Totals that cannot be thrown with three darts are rejected:
  anything above 180, and 163, 166, 169, 172, 173, 175, 176, 178 and 179.
- With **darts** the finishing rule is checked for every dart. Statistics that need darts, such as checkout
  percentage, only use turns entered dart by dart.

## Who starts

In the first leg the first player throws first. After that the starting seat moves on by one player each leg,
in throwing order, and wraps around to the first player.

## Legs and sets

A match is won by the first player to win the set number of **legs**. If the match is played with **sets**,
legs are counted inside the current set: the first player to win the needed legs takes the set and leg counts
start again at zero. The first player to win the needed sets wins the match.
