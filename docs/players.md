# Players and leagues

Everyone who throws is a player. Players and leagues are managed in the app itself; the admin
(`/admin/`) is only needed for rare jobs.

## The first sign-in

The first account comes from `DJANGO_SUPERUSER_USERNAME` and `DJANGO_SUPERUSER_PASSWORD` (see
[Installation](installation.md)). It gets its own player automatically when you sign in, so you can start a
quick-play match right away. Change your name, nickname and picture on the **Profile** page.

## Adding players

Open the **Players** tab and tap **Add player**, or use **Add player** in the player list of Quick play: the
new player is picked for the match immediately.

- **Without sign-in** (anyone can add these): a name and an optional nickname. This is the quickest way to let
  a visiting friend join. They appear in lists and statistics but cannot open the app themselves.
- **With sign-in** (staff only): switch on **Can sign in** and choose a username and a first password. Tell the
  person to change it on their Profile page.

Staff are the users with the admin flag (the first account is one). The app never creates staff accounts.

## Editing a player

Tap **Edit** on a player. What you can do depends on who you are:

| | Yourself | Player without sign-in | Other players |
| --- | --- | --- | --- |
| Name, nickname, favourite double | yes | yes | staff |
| Picture | yes | staff | staff |
| Give a sign-in, set a new password | | staff | staff |
| Deactivate, delete | no | staff | staff |

Pictures are JPEG, PNG, GIF or WebP up to 5 MB. A password needs at least 8 characters, must not be a common
one and not only digits.

**Deactivating** hides a player from lists and stops them signing in. Their matches and statistics stay, and
staff find them in the group **Deactivated** on the Players tab, where they can be reactivated. **Deleting** is
only possible for a player who never played a match. Nobody can deactivate or delete themselves, and
administrators cannot be deactivated or deleted from the app.

## Favourite double

Everyone can choose **D20** or **D16** as their favourite double, on the **Profile** page or under **Edit** on a player.
The checkout suggestions then aim for it when that is about as good as the usual way, for example `11 D16` instead of
`3 D20` for 43.

## Leagues

Leagues are optional. Quick play needs none. The **Leagues** tab appears once one exists; until then, create the
first one from **Profile** (*Create a league*).

The person who creates a league is its manager and a member. Managers (and staff) can rename it, choose
members and managers, and delete it. Every league keeps at least one manager, and managers are always members.
Only members can play a match in the league. Deleting a league keeps its matches, which then count as quick
play.

## Mistaken matches

A match started by accident can be deleted for good, with its throws and statistics. Staff can delete every match,
everyone else the ones they started.

- **All matches** on the Home page lists every match, also those still running and those that were stopped. Tap
  **Delete** next to it and confirm. Staff also get there from **Profile** (*Manage matches*).
- While you are in the match, open the menu (the three dots at the top right) and choose **Delete match**.

To stop a match but keep it in the list, choose **End match** in the same menu instead. It does not count in the
statistics.

## Signing in again

If a session runs out, the app sends you to the sign-in page and brings you back to where you were afterwards.
