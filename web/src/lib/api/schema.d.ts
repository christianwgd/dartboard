export interface paths {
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
        post?: never;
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
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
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
        delete?: never;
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
        /** List Players */
        get: operations["players_list"];
        put?: never;
        post?: never;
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
         * @description Totals over finished matches, plus the last 20 matches. `from` and `to` bound the time a leg ended.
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
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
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
        /** ErrorOut */
        ErrorOut: {
            /** Detail */
            detail: string;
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
            config: components["schemas"]["MatchConfig"];
            /** Leagueid */
            leagueId?: number | null;
            /**
             * Mode
             * @constant
             */
            mode: "x01";
            /** Playerids */
            playerIds: number[];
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
            config: components["schemas"]["MatchConfig"];
            /**
             * Createdat
             * Format: date-time
             */
            createdAt: string;
            /** Finishedat */
            finishedAt?: string | null;
            /** Id */
            id: number;
            league?: components["schemas"]["MatchLeagueOut"] | null;
            /** Legs */
            legs: components["schemas"]["LegOut"][];
            /**
             * Mode
             * @constant
             */
            mode: "x01";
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
            /** Displayname */
            displayName: string;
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
            config: components["schemas"]["MatchConfig"];
            /**
             * Createdat
             * Format: date-time
             */
            createdAt: string;
            /** Finishedat */
            finishedAt?: string | null;
            /** Id */
            id: number;
            league?: components["schemas"]["MatchLeagueOut"] | null;
            /**
             * Mode
             * @constant
             */
            mode: "x01";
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
        /** PlayerOut */
        PlayerOut: {
            /** Avatarurl */
            avatarUrl?: string | null;
            /** Displayname */
            displayName: string;
            /** Id */
            id: number;
            /** Nickname */
            nickname?: string | null;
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
            /** Scoreonly */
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
            /** Ord */
            ord: number;
            /** Remainingafter */
            remainingAfter: number;
            /** Seat */
            seat: number;
            /** Total */
            total: number;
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
    stats_head_to_head: {
        parameters: {
            query: {
                a: number;
                b: number;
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
    stats_player_trend: {
        parameters: {
            query?: {
                leagueId?: number | null;
                from?: string | null;
                to?: string | null;
                metric?: "avg" | "first9" | "checkoutPct";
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
}
