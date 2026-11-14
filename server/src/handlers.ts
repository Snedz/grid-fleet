// Nakama's JavaScript VM reads function names from the AST of InitModule.
// These handlers stay top-level function declarations and call GridFleetRules,
// the esbuild bundle of src/match.js (which imports src/engine.js).
// Do not inline the handlers or wrap this file in a module.

declare const GridFleetRules: {
    OP_PLACE_FLEET: number;
    OP_FIRE: number;
    OP_STATE: number;
    OP_REJECT: number;
    OP_GAME_OVER: number;
    LEADERBOARD_ID: string;
    MATCH_NAME: string;
    TICK_RATE: number;
    createMatch(invited: string[] | null): nkruntime.MatchState;
    joinAttempt(state: nkruntime.MatchState, userId: string): { accept: boolean; rejectMessage?: string };
    onJoin(state: nkruntime.MatchState, userId: string, username: string, presence: nkruntime.Presence | null, tick: number): { ok: boolean };
    onLeave(state: nkruntime.MatchState, userId: string, tick: number): void;
    applyMessage(state: nkruntime.MatchState, userId: string, op: number, payload: any, tick: number): { ok: boolean; error?: string };
    advance(state: nkruntime.MatchState, tick: number): { end: boolean };
    viewFor(state: nkruntime.MatchState, userId: string, tick: number): any;
    takeAnnouncements(state: nkruntime.MatchState): any[];
    scoreWrite(state: nkruntime.MatchState): { userId: string; username: string; score: number } | null;
};

function invitedFrom(params: { [key: string]: any } | null): string[] | null {
    if (!params || typeof params.invited !== "string" || params.invited.length === 0) return null;
    return params.invited.split(",");
}

function publish(dispatcher: nkruntime.MatchDispatcher, nk: nkruntime.Nakama, logger: nkruntime.Logger, state: nkruntime.MatchState, tick: number): void {
    var ids: string[] = state.order;
    var i: number;
    for (i = 0; i < ids.length; i++) {
        var player = state.players[ids[i]];
        if (!player || !player.presence) continue;
        var view = GridFleetRules.viewFor(state, ids[i], tick);
        dispatcher.broadcastMessage(GridFleetRules.OP_STATE, JSON.stringify(view), [player.presence], null, true);
    }
    var notes = GridFleetRules.takeAnnouncements(state);
    for (i = 0; i < notes.length; i++) {
        if (notes[i].type !== "game_over") continue;
        dispatcher.broadcastMessage(GridFleetRules.OP_GAME_OVER, JSON.stringify(notes[i]), null, null, true);
        var score = GridFleetRules.scoreWrite(state);
        if (!score) continue;
        try {
            nk.leaderboardRecordWrite(GridFleetRules.LEADERBOARD_ID, score.userId, score.username, score.score, 0, { reason: notes[i].reason });
        } catch (writeError) {
            logger.error("grid fleet leaderboard write failed: " + String(writeError));
        }
    }
}

function reject(dispatcher: nkruntime.MatchDispatcher, presence: nkruntime.Presence, error: string): void {
    dispatcher.broadcastMessage(GridFleetRules.OP_REJECT, JSON.stringify({ error: error }), [presence], null, true);
}

function matchInit(ctx: nkruntime.Context, logger: nkruntime.Logger, nk: nkruntime.Nakama, params: { [key: string]: any }): { state: nkruntime.MatchState; tickRate: number; label: string } {
    return {
        state: GridFleetRules.createMatch(invitedFrom(params)),
        tickRate: GridFleetRules.TICK_RATE,
        label: GridFleetRules.MATCH_NAME
    };
}

function matchJoinAttempt(ctx: nkruntime.Context, logger: nkruntime.Logger, nk: nkruntime.Nakama, dispatcher: nkruntime.MatchDispatcher, tick: number, state: nkruntime.MatchState, presence: nkruntime.Presence, metadata: { [key: string]: any }): { state: nkruntime.MatchState; accept: boolean; rejectMessage?: string } {
    var decision = GridFleetRules.joinAttempt(state, presence.userId);
    var result: { state: nkruntime.MatchState; accept: boolean; rejectMessage?: string } = {
        state: state,
        accept: decision.accept
    };
    if (!decision.accept && decision.rejectMessage) result.rejectMessage = decision.rejectMessage;
    return result;
}

function matchJoin(ctx: nkruntime.Context, logger: nkruntime.Logger, nk: nkruntime.Nakama, dispatcher: nkruntime.MatchDispatcher, tick: number, state: nkruntime.MatchState, presences: nkruntime.Presence[]): { state: nkruntime.MatchState } | null {
    var i: number;
    for (i = 0; i < presences.length; i++) {
        GridFleetRules.onJoin(state, presences[i].userId, presences[i].username, presences[i], tick);
    }
    publish(dispatcher, nk, logger, state, tick);
    return { state: state };
}

function matchLeave(ctx: nkruntime.Context, logger: nkruntime.Logger, nk: nkruntime.Nakama, dispatcher: nkruntime.MatchDispatcher, tick: number, state: nkruntime.MatchState, presences: nkruntime.Presence[]): { state: nkruntime.MatchState } | null {
    var i: number;
    for (i = 0; i < presences.length; i++) GridFleetRules.onLeave(state, presences[i].userId, tick);
    publish(dispatcher, nk, logger, state, tick);
    return { state: state };
}

function matchLoop(ctx: nkruntime.Context, logger: nkruntime.Logger, nk: nkruntime.Nakama, dispatcher: nkruntime.MatchDispatcher, tick: number, state: nkruntime.MatchState, messages: nkruntime.MatchMessage[]): { state: nkruntime.MatchState } | null {
    var i: number;
    for (i = 0; i < messages.length; i++) {
        var message = messages[i];
        var payload: any = null;
        try {
            payload = JSON.parse(nk.binaryToString(message.data));
        } catch (parseError) {
            reject(dispatcher, message.sender, "bad message");
            continue;
        }
        var applied = GridFleetRules.applyMessage(state, message.sender.userId, message.opCode, payload, tick);
        if (!applied.ok) reject(dispatcher, message.sender, applied.error || "rejected");
    }
    var step = GridFleetRules.advance(state, tick);
    publish(dispatcher, nk, logger, state, tick);
    if (step.end) return null;
    return { state: state };
}

function matchTerminate(ctx: nkruntime.Context, logger: nkruntime.Logger, nk: nkruntime.Nakama, dispatcher: nkruntime.MatchDispatcher, tick: number, state: nkruntime.MatchState, graceSeconds: number): { state: nkruntime.MatchState } | null {
    return { state: state };
}

function matchSignal(ctx: nkruntime.Context, logger: nkruntime.Logger, nk: nkruntime.Nakama, dispatcher: nkruntime.MatchDispatcher, tick: number, state: nkruntime.MatchState, data: string): { state: nkruntime.MatchState; data?: string } | null {
    return { state: state, data: data };
}

function matchmakerMatched(ctx: nkruntime.Context, logger: nkruntime.Logger, nk: nkruntime.Nakama, matches: nkruntime.MatchmakerResult[]): string {
    if (!matches || matches.length !== 2) {
        throw new Error("grid fleet requires exactly 2 players");
    }
    var first = matches[0].presence && matches[0].presence.userId;
    var second = matches[1].presence && matches[1].presence.userId;
    if (!first || !second) throw new Error("grid fleet matchmaker missing user id");
    logger.info("grid fleet matched " + first + " " + second);
    return nk.matchCreate(GridFleetRules.MATCH_NAME, { invited: first + "," + second });
}

function InitModule(ctx: nkruntime.Context, logger: nkruntime.Logger, nk: nkruntime.Nakama, initializer: nkruntime.Initializer): void {
    logger.info("Grid Fleet module loaded");
    try {
        nk.leaderboardCreate(GridFleetRules.LEADERBOARD_ID, true, "desc", "incr", null, { game: "grid_fleet" });
    } catch (createError) {
        logger.info("grid fleet leaderboard ready: " + String(createError));
    }
    initializer.registerMatch("grid_fleet", {
        matchInit: matchInit,
        matchJoinAttempt: matchJoinAttempt,
        matchJoin: matchJoin,
        matchLeave: matchLeave,
        matchLoop: matchLoop,
        matchTerminate: matchTerminate,
        matchSignal: matchSignal
    });
    initializer.registerMatchmakerMatched(matchmakerMatched);
}
