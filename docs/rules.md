# Game rules

Dartboard scores X01, Cricket and Around the Clock matches for one to eight players. This page describes the options exactly as
the scoring rules implement them. The sections up to *Entering totals or darts* are about X01.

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

## Cricket

Only the fields **15 to 20 and the bull** count. A single is one mark, a double two and a treble three; the outer bull
is one mark, the double bull two. Three marks **close** a field for you. Further marks on it score its points for as
long as another player has not closed it. Once everyone has closed a field, it is worth nothing any more.

| Scoring | Extra marks | You win the leg when every field is closed and |
| --- | --- | --- |
| Standard (default) | Points for you | nobody has more points than you |
| Cutthroat | Points for every player who has not closed the field | nobody has fewer points than you |
| No points | Nothing | that is all: the first to close everything wins |

Every dart is entered, there are no totals: the scoreboard needs to know the fields. A dart outside them is entered as
*Miss or other number*. The scoreboard shows one stroke per mark, a circled cross for a closed field, and **MPR**, the
marks per round of three darts. Cricket has its own [statistics](statistics.md#cricket).

## Around the Clock

Everyone hits **1 to 20 in order**, and then the bull. Only a dart in the number you are on counts. The first player to
hit everything wins the leg. Pick it as *Clock* when you set up a match.

| What counts | A hit moves you on by |
| --- | --- |
| Any hit (default) | one number, whether it is a single, double or treble |
| Skip ahead | one number for a single, two for a double, three for a treble |
| Doubles | one number, and only doubles count |

With **Finish on the bull** (the default) the bull comes after 20: the outer or the inner one, with *Doubles* only the
inner one. A double or treble never skips the bull. Without it, the leg is won with the 20.

The keypad only shows the number you are on, so a dart is *hit* or *miss*. The scoreboard shows that number and how far
round everyone is, and the **hit rate**: the share of your darts that hit. The watch page also marks the number on the
board. Around the Clock has its own [statistics](statistics.md#around-the-clock).

## Who starts

In the first leg the first player throws first. After that the starting seat moves on by one player each leg,
in throwing order, and wraps around to the first player. A dot next to the name marks who threw first in the current
leg. Before a rematch you can choose who throws first.

## Legs and sets

A match is won by the first player to win the set number of **legs**. If the match is played with **sets**,
legs are counted inside the current set: the first player to win the needed legs takes the set and leg counts
start again at zero. The first player to win the needed sets wins the match.
