export interface paths {
    "/api/v1/achievements/latest": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Latest Achievements
         * @description The newest achievements of everyone, one per player and match.
         */
        get: operations["achievements_latest"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/achievements/players/{player_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Player Achievements
         * @description Every achievement, how far the player is with it and who has it.
         */
        get: operations["achievements_of_player"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/csrf": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Csrf
         * @description Sets the csrftoken cookie and returns the token for the X-CSRFToken header.
         */
        get: operations["auth_csrf"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Login View */
        post: operations["auth_login"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Logout View */
        post: operations["auth_logout"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/computers": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Computers
         * @description Computer opponents, the weakest first. They throw in quick play only.
         */
        get: operations["computers_list"];
        put?: never;
        /**
         * Create Computer
         * @description The computer opponent with this three-dart average; it is added if there is none yet.
         */
        post: operations["computers_create"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/leagues": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Leagues */
        get: operations["leagues_list"];
        put?: never;
        /**
         * Create League
         * @description Create a league. You become its manager and a member.
         */
        post: operations["leagues_create"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/leagues/{league_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get League */
        get: operations["leagues_detail"];
        put?: never;
        post?: never;
        /**
         * Delete League
         * @description Delete a league. Its matches stay as quick-play matches.
         */
        delete: operations["leagues_delete"];
        options?: never;
        head?: never;
        /**
         * Update League
         * @description Rename a league and set its members and managers (league managers and staff).
         */
        patch: operations["leagues_update"];
        trace?: never;
    };
    "/api/v1/matches": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Matches
         * @description Newest first. `before` pages backwards: pass the `createdAt` of the last match you have.
         */
        get: operations["matches_list"];
        put?: never;
        /** Create Match */
        post: operations["matches_create"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/matches/{match_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Match */
        get: operations["matches_detail"];
        put?: never;
        post?: never;
        /**
         * Delete Match
         * @description Delete a mistaken match (staff or the user who started it).
         */
        delete: operations["matches_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/matches/{match_id}/abort": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Abort Match */
        post: operations["matches_abort"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/matches/{match_id}/achievements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Match Achievements
         * @description What the players of a finished match reached in it, the rarest first. Empty while it is live.
         */
        get: operations["achievements_of_match"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/matches/{match_id}/turns": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Record Turn
         * @description Record a turn. Safe to retry: the same `id` again answers 200 with the current match.
         */
        post: operations["matches_turn_record"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/matches/{match_id}/turns/last": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Undo Last Turn */
        delete: operations["matches_turn_undo"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/matches/{match_id}/watch-link": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Watch Link
         * @description The token of the match's watch link, or null when it is not shared.
         */
        get: operations["watch_link_get"];
        put?: never;
        /**
         * Create Watch Link
         * @description Share the match. Answers with the existing link when there is one.
         */
        post: operations["watch_link_create"];
        /**
         * Delete Watch Link
         * @description Stop sharing. The old link never works again; sharing later makes a new one.
         */
        delete: operations["watch_link_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/matches/{match_id}/watch-link/darts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Set Watch Darts
         * @description The darts of the turn in progress, for watchers only. They do not count until the turn is recorded.
         */
        put: operations["watch_darts"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Me */
        get: operations["me"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Change My Password
         * @description Change your own password. Needs the current one; you stay signed in.
         */
        post: operations["me_password_change"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/me/player": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Update My Player */
        patch: operations["me_player_update"];
        trace?: never;
    };
    "/api/v1/players": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Players
         * @description Active players by display name. Staff can add `includeInactive=true` to also get deactivated ones.
         */
        get: operations["players_list"];
        put?: never;
        /**
         * Create Player
         * @description Add a player. With `username` and `password` the player can sign in (staff only).
         */
        post: operations["players_create"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/players/{player_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Player */
        get: operations["players_detail"];
        put?: never;
        post?: never;
        /**
         * Delete Player
         * @description Delete a player who has no matches (staff only).
         */
        delete: operations["players_delete"];
        options?: never;
        head?: never;
        /**
         * Update Player
         * @description Change names and the favourite double.
         *
         *     Staff can edit anyone; everybody can edit themselves and players without sign-in.
         */
        patch: operations["players_update"];
        trace?: never;
    };
    "/api/v1/players/{player_id}/active": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Set Player Active
         * @description Deactivate or reactivate a player (staff only). Their matches and statistics stay.
         */
        put: operations["players_active_set"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/players/{player_id}/avatar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Set Player Avatar
         * @description Upload a picture (multipart field `file`, JPEG, PNG, GIF or WebP, up to 5 MB).
         */
        post: operations["players_avatar_set"];
        /** Remove Player Avatar */
        delete: operations["players_avatar_remove"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/players/{player_id}/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Set Player Login
         * @description Let a player without sign-in sign in from now on (staff only).
         */
        post: operations["players_login_set"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/players/{player_id}/password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Set Player Password
         * @description Set a new password for another player (staff only, never for a superuser).
         */
        put: operations["players_password_set"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/players/{player_id}/profile": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Player Profile
         * @description A player with account details and what you may do with them.
         */
        get: operations["players_profile"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/stats/head-to-head": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Head To Head
         * @description Finished matches both players threw in: matches and legs won by each, and each one's average there.
         *
         *     In Cricket `avg` is marks per round, in Around the Clock the hit rate in percent.
         */
        get: operations["stats_head_to_head"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/stats/players/{player_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Player Stats
         * @description X01 totals over finished matches, plus the last 20 matches. `from` and `to` bound the time a leg ended.
         */
        get: operations["stats_player"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/stats/players/{player_id}/atc": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Player Atc Stats
         * @description Around the Clock totals over finished matches, the hit rate per number, and the last 20 matches.
         */
        get: operations["stats_player_atc"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/stats/players/{player_id}/cricket": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Player Cricket Stats
         * @description Cricket totals over finished matches, plus the last 20 matches.
         */
        get: operations["stats_player_cricket"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/stats/players/{player_id}/hits": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Player Hits
         * @description How often each field was hit, most first. Only darts entered one by one; a miss is segment 0.
         */
        get: operations["stats_player_hits"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/stats/players/{player_id}/trend": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Player Trend
         * @description One point per match, week or month, oldest first (at most the latest 200). `n` is the legs behind it.
         *
         *     `mpr` is about Cricket, `hitRate` about Around the Clock, the others about X01.
         */
        get: operations["stats_player_trend"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/training/players/{player_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Player Training
         * @description The finished training sessions of a player, and how often each double hits in X01 matches.
         */
        get: operations["training_player"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/training/sessions/{session_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * Save Session
         * @description Store a finished session. The client picks the id, so sending it again is safe.
         */
        put: operations["training_save"];
        post?: never;
        /**
         * Delete Session
         * @description Delete a session (its player, whoever recorded it, or staff). One that does not exist is fine too.
         */
        delete: operations["training_delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/watch/{token}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Watch Match
         * @description The match behind a watch link; needs no account. 204 when nothing changed since version `since`.
         */
        get: operations["watch"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** AchievementHolderOut */
        AchievementHolderOut: {
            /** Level */
            level: number;
            /** Playerid */
            playerId: number;
        };
        /**
         * AchievementOut
         * @description An achievement and how far one player is with it.
         */
        AchievementOut: {
            /** Earned */
            earned: string[];
            /** Glyph */
            glyph: string;
            /** Goals */
            goals: number[];
            /** Group */
            group: string;
            /** Holders */
            holders: components["schemas"]["AchievementHolderOut"][];
            /** Key */
            key: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "count" | "best" | "least";
            /** Level */
            level: number;
            /** Matchid */
            matchId?: number | null;
            /** Name */
            name: string;
            /** Texts */
            texts: string[];
            /** Value */
            value?: number | null;
        };
        /**
         * AtcMatchConfig
         * @description Around the Clock: what a hit is worth, and whether the bull comes after 20.
         */
        AtcMatchConfig: {
            /**
             * Advance
             * @enum {string}
             */
            advance: "one" | "multiplier" | "doubles";
            /** Bull */
            bull: boolean;
            /** Legstowin */
            legsToWin: number;
            /** Setstowin */
            setsToWin: number | null;
        };
        /**
         * AtcNumberOut
         * @description Darts thrown at a number (25 is the bull) and how many of them hit.
         */
        AtcNumberOut: {
            /** Darts */
            darts: number;
            /** Hits */
            hits: number;
            /** Number */
            number: number;
        };
        /**
         * AtcStatsOut
         * @description `hitRate` is the percentage of darts that hit; `recent` carries it as `avg`.
         */
        AtcStatsOut: {
            /** Bestleg */
            bestLeg?: number | null;
            /** Bestturn */
            bestTurn: number;
            /** Darts */
            darts: number;
            /** Hitrate */
            hitRate?: number | null;
            /** Hits */
            hits: number;
            /** Legsplayed */
            legsPlayed: number;
            /** Legswon */
            legsWon: number;
            /** Matchesplayed */
            matchesPlayed: number;
            /** Matcheswon */
            matchesWon: number;
            /** Numbers */
            numbers: components["schemas"]["AtcNumberOut"][];
            /** Perfectturns */
            perfectTurns: number;
            /** Playerid */
            playerId: number;
            /** Recent */
            recent: components["schemas"]["RecentMatchOut"][];
        };
        /**
         * AwardOut
         * @description A level of an achievement that a player reached in a match.
         */
        AwardOut: {
            /**
             * At
             * Format: date-time
             */
            at: string;
            /** Avatarurl */
            avatarUrl?: string | null;
            /** Displayname */
            displayName: string;
            /** Glyph */
            glyph: string;
            /** Group */
            group: string;
            /** Holders */
            holders: number;
            /** Key */
            key: string;
            /** Level */
            level: number;
            /** Levels */
            levels: number;
            /** Matchid */
            matchId: number;
            /** Name */
            name: string;
            /** Playerid */
            playerId: number;
            /** Text */
            text: string;
        };
        /** ComputerIn */
        ComputerIn: {
            /** Average */
            average: number;
        };
        /** CricketMatchConfig */
        CricketMatchConfig: {
            /** Legstowin */
            legsToWin: number;
            /**
             * Scoring
             * @enum {string}
             */
            scoring: "standard" | "cutthroat" | "none";
            /** Setstowin */
            setsToWin: number | null;
        };
        /**
         * CricketStatsOut
         * @description `mpr` is marks per round of three darts; `recent` carries it as `avg`.
         */
        CricketStatsOut: {
            /** Bestleg */
            bestLeg?: number | null;
            /** Bestturn */
            bestTurn: number;
            /** Count5 */
            count5: number;
            /** Count9 */
            count9: number;
            /** Darts */
            darts: number;
            /** Legsplayed */
            legsPlayed: number;
            /** Legswon */
            legsWon: number;
            /** Marks */
            marks: number;
            /** Matchesplayed */
            matchesPlayed: number;
            /** Matcheswon */
            matchesWon: number;
            /** Mpr */
            mpr?: number | null;
            /** Playerid */
            playerId: number;
            /** Recent */
            recent: components["schemas"]["RecentMatchOut"][];
        };
        /** CsrfOut */
        CsrfOut: {
            /** Csrftoken */
            csrfToken: string;
        };
        /** Dart */
        Dart: {
            /** Multiplier */
            multiplier: number;
            /** Segment */
            segment: number;
        };
        /**
         * DoubleRateOut
         * @description Darts thrown at a double in X01 matches (25 is the bull) and how many of them hit.
         */
        DoubleRateOut: {
            /** Darts */
            darts: number;
            /** Hits */
            hits: number;
            /** Number */
            number: number;
        };
        /** ErrorOut */
        ErrorOut: {
            /** Detail */
            detail: string;
        };
        /** FieldHitsOut */
        FieldHitsOut: {
            /** Multiplier */
            multiplier: number;
            /** N */
            n: number;
            /** Segment */
            segment: number;
        };
        /** HeadToHeadOut */
        HeadToHeadOut: {
            a: components["schemas"]["HeadToHeadSideOut"];
            b: components["schemas"]["HeadToHeadSideOut"];
            /** Matches */
            matches: number;
        };
        /** HeadToHeadSideOut */
        HeadToHeadSideOut: {
            /** Avg */
            avg?: number | null;
            /** Legswon */
            legsWon: number;
            /** Matcheswon */
            matchesWon: number;
            /** Playerid */
            playerId: number;
        };
        /** LeagueCreateIn */
        LeagueCreateIn: {
            /** Managerids */
            managerIds?: number[] | null;
            /** Name */
            name?: string | null;
            /** Playerids */
            playerIds?: number[] | null;
        };
        /** LeagueOut */
        LeagueOut: {
            /** Id */
            id: number;
            /** Ismanager */
            isManager: boolean;
            /** Managerids */
            managerIds: number[];
            /** Name */
            name: string;
            /** Playerids */
            playerIds: number[];
        };
        /** LeagueUpdateIn */
        LeagueUpdateIn: {
            /** Managerids */
            managerIds?: number[] | null;
            /** Name */
            name?: string | null;
            /** Playerids */
            playerIds?: number[] | null;
        };
        /** LegOut */
        LegOut: {
            /** Id */
            id: number;
            /** Index */
            index: number;
            /** Ord */
            ord: number;
            /** Setno */
            setNo?: number | null;
            /** Starterseat */
            starterSeat: number;
            /** Turns */
            turns: components["schemas"]["TurnOut"][];
            /** Winnerseat */
            winnerSeat?: number | null;
        };
        /** LoginIn */
        LoginIn: {
            /** Password */
            password: string;
            /** Username */
            username: string;
        };
        /** MatchConfig */
        MatchConfig: {
            /**
             * Inrule
             * @enum {string}
             */
            inRule: "straight" | "double";
            /** Legstowin */
            legsToWin: number;
            /**
             * Outrule
             * @enum {string}
             */
            outRule: "straight" | "double" | "master";
            /** Setstowin */
            setsToWin: number | null;
            /** Start */
            start: number;
        };
        /** MatchConflictOut */
        MatchConflictOut: {
            /** Detail */
            detail: string;
            match: components["schemas"]["MatchOut"];
        };
        /** MatchCreateIn */
        MatchCreateIn: {
            /** Config */
            config: components["schemas"]["MatchConfig"] | components["schemas"]["CricketMatchConfig"] | components["schemas"]["AtcMatchConfig"];
            /** Leagueid */
            leagueId?: number | null;
            /**
             * Mode
             * @enum {string}
             */
            mode: "x01" | "cricket" | "atc";
            /** Playerids */
            playerIds: number[];
            /** Rematchof */
            rematchOf?: number | null;
        };
        /** MatchLeagueOut */
        MatchLeagueOut: {
            /** Id */
            id: number;
            /** Name */
            name: string;
        };
        /** MatchOut */
        MatchOut: {
            /** Config */
            config: components["schemas"]["MatchConfig"] | components["schemas"]["CricketMatchConfig"] | components["schemas"]["AtcMatchConfig"];
            /**
             * Createdat
             * Format: date-time
             */
            createdAt: string;
            /** Createdbyid */
            createdById?: number | null;
            /** Finishedat */
            finishedAt?: string | null;
            /** Id */
            id: number;
            league?: components["schemas"]["MatchLeagueOut"] | null;
            /** Legs */
            legs: components["schemas"]["LegOut"][];
            /**
             * Mode
             * @enum {string}
             */
            mode: "x01" | "cricket" | "atc";
            /** Players */
            players: components["schemas"]["MatchPlayerOut"][];
            /**
             * Status
             * @enum {string}
             */
            status: "live" | "done" | "aborted";
            /** Winnerplayerid */
            winnerPlayerId?: number | null;
        };
        /** MatchPlayerOut */
        MatchPlayerOut: {
            /** Avatarurl */
            avatarUrl?: string | null;
            /** Computeraverage */
            computerAverage?: number | null;
            /** Displayname */
            displayName: string;
            /** Favouritedouble */
            favouriteDouble?: (20 | 16) | null;
            /** Legswon */
            legsWon: number;
            /** Playerid */
            playerId: number;
            /** Seat */
            seat: number;
            /** Setswon */
            setsWon: number;
        };
        /** MatchSummaryOut */
        MatchSummaryOut: {
            /** Config */
            config: components["schemas"]["MatchConfig"] | components["schemas"]["CricketMatchConfig"] | components["schemas"]["AtcMatchConfig"];
            /**
             * Createdat
             * Format: date-time
             */
            createdAt: string;
            /** Createdbyid */
            createdById?: number | null;
            /** Finishedat */
            finishedAt?: string | null;
            /** Id */
            id: number;
            league?: components["schemas"]["MatchLeagueOut"] | null;
            /**
             * Mode
             * @enum {string}
             */
            mode: "x01" | "cricket" | "atc";
            /** Players */
            players: components["schemas"]["MatchPlayerOut"][];
            /**
             * Status
             * @enum {string}
             */
            status: "live" | "done" | "aborted";
            /** Winnerplayerid */
            winnerPlayerId?: number | null;
        };
        /** MeOut */
        MeOut: {
            /** Firstname */
            firstName: string;
            /** Id */
            id: number;
            /** Isstaff */
            isStaff: boolean;
            /** Lastname */
            lastName: string;
            player?: components["schemas"]["PlayerOut"] | null;
            /** Username */
            username: string;
        };
        /** PasswordChangeIn */
        PasswordChangeIn: {
            /** Currentpassword */
            currentPassword?: string | null;
            /** Newpassword */
            newPassword?: string | null;
        };
        /** PlayerActiveIn */
        PlayerActiveIn: {
            /** Isactive */
            isActive?: boolean | null;
        };
        /** PlayerCreateIn */
        PlayerCreateIn: {
            /** Firstname */
            firstName?: string | null;
            /** Lastname */
            lastName?: string | null;
            /** Nickname */
            nickname?: string | null;
            /** Password */
            password?: string | null;
            /** Username */
            username?: string | null;
        };
        /**
         * PlayerDetailOut
         * @description A player with the account details and what the signed-in user may do with them.
         */
        PlayerDetailOut: {
            /** Avatarurl */
            avatarUrl?: string | null;
            /** Canchangeavatar */
            canChangeAvatar: boolean;
            /** Candeactivate */
            canDeactivate: boolean;
            /** Candelete */
            canDelete: boolean;
            /** Canedit */
            canEdit: boolean;
            /** Cansetlogin */
            canSetLogin: boolean;
            /** Cansetpassword */
            canSetPassword: boolean;
            /** Displayname */
            displayName: string;
            /** Favouritedouble */
            favouriteDouble?: (20 | 16) | null;
            /** Firstname */
            firstName: string;
            /** Haslogin */
            hasLogin: boolean;
            /** Id */
            id: number;
            /** Isactive */
            isActive: boolean;
            /** Isself */
            isSelf: boolean;
            /** Lastname */
            lastName: string;
            /** Nickname */
            nickname?: string | null;
            /** Username */
            username?: string | null;
        };
        /** PlayerLoginIn */
        PlayerLoginIn: {
            /** Password */
            password?: string | null;
            /** Username */
            username?: string | null;
        };
        /** PlayerOut */
        PlayerOut: {
            /** Avatarurl */
            avatarUrl?: string | null;
            /** Computeraverage */
            computerAverage?: number | null;
            /** Displayname */
            displayName: string;
            /** Favouritedouble */
            favouriteDouble?: (20 | 16) | null;
            /** Id */
            id: number;
            /**
             * Isactive
             * @default true
             */
            isActive: boolean;
            /** Nickname */
            nickname?: string | null;
        };
        /** PlayerPasswordIn */
        PlayerPasswordIn: {
            /** Password */
            password?: string | null;
        };
        /** PlayerPatchIn */
        PlayerPatchIn: {
            /** Nickname */
            nickname?: string | null;
        };
        /** PlayerStatsOut */
        PlayerStatsOut: {
            /** Avg */
            avg?: number | null;
            /** Bestleg */
            bestLeg?: number | null;
            /** Busts */
            busts: number;
            /** Checkoutpct */
            checkoutPct?: number | null;
            /** Count100 */
            count100: number;
            /** Count140 */
            count140: number;
            /** Count180 */
            count180: number;
            /** Darts */
            darts: number;
            /** First9Avg */
            first9Avg?: number | null;
            /** Highestcheckout */
            highestCheckout?: number | null;
            /** Highestturn */
            highestTurn: number;
            /** Legsplayed */
            legsPlayed: number;
            /** Legswon */
            legsWon: number;
            /** Matchesplayed */
            matchesPlayed: number;
            /** Matcheswon */
            matchesWon: number;
            /** Playerid */
            playerId: number;
            /** Recent */
            recent: components["schemas"]["RecentMatchOut"][];
            /** Scoreonlylegs */
            scoreOnlyLegs: number;
        };
        /** PlayerUpdateIn */
        PlayerUpdateIn: {
            /** Favouritedouble */
            favouriteDouble?: number | null;
            /** Firstname */
            firstName?: string | null;
            /** Lastname */
            lastName?: string | null;
            /** Nickname */
            nickname?: string | null;
        };
        /** RecentMatchOut */
        RecentMatchOut: {
            /** Avg */
            avg?: number | null;
            /** Legswon */
            legsWon: number;
            /** Matchid */
            matchId: number;
            /** Opponentids */
            opponentIds: number[];
            /**
             * Playedat
             * Format: date-time
             */
            playedAt: string;
            /**
             * Scoreonly
             * @default false
             */
            scoreOnly: boolean;
            /** Won */
            won: boolean;
        };
        /** StatsFilter */
        StatsFilter: {
            /** From */
            from?: string | null;
            /** Leagueid */
            leagueId?: number | null;
            /** To */
            to?: string | null;
        };
        /** TrainingDart */
        TrainingDart: {
            /** Multiplier */
            multiplier: number;
            /** Segment */
            segment: number;
        };
        /**
         * TrainingIn
         * @description `level` and `finishes` belong to the checkout trainer, `target` and `ring` to 100 darts.
         */
        TrainingIn: {
            /** Darts */
            darts: components["schemas"]["TrainingDart"][];
            /**
             * Drill
             * @enum {string}
             */
            drill: "bobs27" | "checkout" | "number";
            /**
             * Finishedat
             * Format: date-time
             */
            finishedAt: string;
            /** Finishes */
            finishes?: number[];
            /** Level */
            level?: ("40" | "80" | "120" | "170") | null;
            /** Playerid */
            playerId: number;
            /**
             * Ring
             * @default any
             * @enum {string}
             */
            ring: "any" | "double" | "treble";
            /** Target */
            target?: number | null;
        };
        /**
         * TrainingOut
         * @description `sessions` has the latest 500, newest first.
         */
        TrainingOut: {
            /** Doubles */
            doubles: components["schemas"]["DoubleRateOut"][];
            /** Playerid */
            playerId: number;
            /** Sessions */
            sessions: components["schemas"]["TrainingSessionOut"][];
        };
        /**
         * TrainingSessionOut
         * @description `variant` says what can be compared: the level of the checkout trainer, or a field like `D16`.
         */
        TrainingSessionOut: {
            /** Candelete */
            canDelete: boolean;
            /** Darts */
            darts: number;
            /**
             * Drill
             * @enum {string}
             */
            drill: "bobs27" | "checkout" | "number";
            /**
             * Finishedat
             * Format: date-time
             */
            finishedAt: string;
            /** Hits */
            hits: number;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Score */
            score: number;
            /** Variant */
            variant: string;
        };
        /** TrendPointOut */
        TrendPointOut: {
            /** N */
            n: number;
            /**
             * T
             * Format: date-time
             */
            t: string;
            /** Value */
            value: number;
        };
        /** TurnIn */
        TurnIn: {
            /** Clientts */
            clientTs?: string | null;
            /** Darts */
            darts?: components["schemas"]["Dart"][] | null;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Legindex */
            legIndex: number;
            /** Seat */
            seat: number;
            /** Total */
            total?: number | null;
        };
        /** TurnOut */
        TurnOut: {
            /** Darts */
            darts: components["schemas"]["Dart"][];
            /** Dartsused */
            dartsUsed: number;
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Isbust */
            isBust: boolean;
            /** Ischeckout */
            isCheckout: boolean;
            /** Marks */
            marks?: number | null;
            /** Ord */
            ord: number;
            /** Remainingafter */
            remainingAfter: number;
            /** Seat */
            seat: number;
            /** Total */
            total: number;
        };
        /** WatchDartsIn */
        WatchDartsIn: {
            /** Darts */
            darts: components["schemas"]["Dart"][];
            /** Turnnumber */
            turnNumber: number;
        };
        /** WatchLinkOut */
        WatchLinkOut: {
            /** Token */
            token?: string | null;
        };
        /** WatchOut */
        WatchOut: {
            /** Awards */
            awards: components["schemas"]["AwardOut"][];
            /** Darts */
            darts: components["schemas"]["Dart"][];
            match: components["schemas"]["MatchOut"];
            /** Version */
            version: string;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    achievements_latest: {
        parameters: {
            query?: {
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AwardOut"][];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    achievements_of_player: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AchievementOut"][];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    auth_csrf: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CsrfOut"];
                };
            };
        };
    };
    auth_login: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LoginIn"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeOut"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    auth_logout: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    computers_list: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerOut"][];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    computers_create: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ComputerIn"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    leagues_list: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LeagueOut"][];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    leagues_create: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LeagueCreateIn"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LeagueOut"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    leagues_detail: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                league_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LeagueOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    leagues_delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                league_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    leagues_update: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                league_id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LeagueUpdateIn"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LeagueOut"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    matches_list: {
        parameters: {
            query?: {
                status?: ("live" | "done" | "aborted") | null;
                playerId?: number | null;
                leagueId?: number | null;
                limit?: number;
                before?: string | null;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchSummaryOut"][];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    matches_create: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MatchCreateIn"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchOut"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    matches_detail: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                match_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    matches_delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                match_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    matches_abort: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                match_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchConflictOut"];
                };
            };
        };
    };
    achievements_of_match: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                match_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AwardOut"][];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    matches_turn_record: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                match_id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TurnIn"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchOut"];
                };
            };
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchConflictOut"];
                };
            };
            /** @description Unprocessable Content */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    matches_turn_undo: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                match_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MatchConflictOut"];
                };
            };
        };
    };
    watch_link_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                match_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WatchLinkOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    watch_link_create: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                match_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WatchLinkOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    watch_link_delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                match_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    watch_darts: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                match_id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WatchDartsIn"];
            };
        };
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Unprocessable Content */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    me: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    me_password_change: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PasswordChangeIn"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MeOut"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    me_player_update: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlayerPatchIn"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    players_list: {
        parameters: {
            query?: {
                includeInactive?: boolean;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerOut"][];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    players_create: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlayerCreateIn"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerDetailOut"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    players_detail: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    players_delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    players_update: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlayerUpdateIn"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerDetailOut"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    players_active_set: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlayerActiveIn"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerDetailOut"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    players_avatar_set: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "multipart/form-data": {
                    /**
                     * File
                     * Format: binary
                     */
                    file?: string;
                };
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerDetailOut"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    players_avatar_remove: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerDetailOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    players_login_set: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlayerLoginIn"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerDetailOut"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    players_password_set: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PlayerPasswordIn"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerDetailOut"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    players_profile: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerDetailOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    stats_head_to_head: {
        parameters: {
            query: {
                a: number;
                b: number;
                mode?: "x01" | "cricket" | "atc";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HeadToHeadOut"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    stats_player: {
        parameters: {
            query?: {
                leagueId?: number | null;
                from?: string | null;
                to?: string | null;
            };
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlayerStatsOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    stats_player_atc: {
        parameters: {
            query?: {
                leagueId?: number | null;
                from?: string | null;
                to?: string | null;
            };
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AtcStatsOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    stats_player_cricket: {
        parameters: {
            query?: {
                leagueId?: number | null;
                from?: string | null;
                to?: string | null;
            };
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CricketStatsOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    stats_player_hits: {
        parameters: {
            query?: {
                leagueId?: number | null;
                from?: string | null;
                to?: string | null;
                mode?: "x01" | "cricket";
            };
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FieldHitsOut"][];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    stats_player_trend: {
        parameters: {
            query?: {
                leagueId?: number | null;
                from?: string | null;
                to?: string | null;
                metric?: "avg" | "first9" | "checkoutPct" | "mpr" | "hitRate";
                bucket?: "match" | "week" | "month";
            };
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TrendPointOut"][];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    training_player: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                player_id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TrainingOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    training_save: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                session_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TrainingIn"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TrainingSessionOut"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    training_delete: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                session_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
    watch: {
        parameters: {
            query?: {
                since?: string;
            };
            header?: never;
            path: {
                token: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["WatchOut"];
                };
            };
            /** @description No Content */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorOut"];
                };
            };
        };
    };
}
