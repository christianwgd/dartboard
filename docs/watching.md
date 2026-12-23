# Watching a match

Others can follow a match live on a TV, a computer or a phone, without an account.

**On a device where you are signed in**, tap **Watch** next to the match under *Live now* on the Home page, or in
**All matches**. The players of a match, whoever started it and staff can do that.

**On any other device**, use a link:

1. On the scoring screen, open the menu (the three dots at the top right) and choose **Create link**.
2. Scan the QR code, or open the link on the other screen. **Full screen** hides the browser.

The page shows every player's score, the darts of the current turn, the checkout suggestion, match averages and legs; in
[Cricket](rules.md#cricket) the marks, points and marks per round. It
updates about once a second. A dot next to a name marks who threw first in the leg. A dartboard shows where each dart
landed: the field lights up and stays lit until the turn is over. It needs the darts, so it goes away while everyone
enters only totals, and on small screens with many players.

When a match is won, the winner fills the screen for a moment, then everyone's statistics stay up until the next match.
When you start a rematch, the page moves on to the new match by itself, also when someone else throws first.

## Who can see it

Anyone who has the link can watch, and nobody can change anything through it. The players of the match, whoever
started it and staff can create or stop a link.

A link stops working when you choose **Stop sharing**, 24 hours after the match ended, or after seven days. Sharing
again makes a new link; the old one never comes back.

!!! note
    The link uses the address the scoring screen was opened with. If that is `localhost`, it only works on the same
    machine. Open Dartboard with the name or IP address of the server instead.

## Keeping the screen on

The page keeps the screen of the device on by itself. Without [HTTPS](reverse-proxy.md) this works on computers only, and
the browser may ask for one click first; choosing **Full screen** counts. Phones and tablets need HTTPS, or a longer
auto-lock in their settings.
