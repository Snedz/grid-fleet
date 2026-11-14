// Structural types for the Nakama JavaScript runtime calls this module makes.
// The names match heroiclabs/nakama-common (Apache-2.0). This file is not a copy
// of that declaration file.

declare namespace nkruntime {
    interface Context {
        userId?: string;
    }
    interface Logger {
        info(message: string, ...args: any[]): void;
        error(message: string, ...args: any[]): void;
    }
    interface Presence {
        userId: string;
        sessionId: string;
        username: string;
        node: string;
    }
    interface MatchMessage {
        sender: Presence;
        opCode: number;
        data: any;
    }
    interface MatchDispatcher {
        broadcastMessage(opCode: number, data: string | null, presences: Presence[] | null, sender: Presence | null, reliable?: boolean): void;
    }
    interface MatchState {
        [key: string]: any;
    }
    interface MatchmakerResult {
        presence: Presence;
        properties?: { [key: string]: string };
    }
    interface Nakama {
        matchCreate(module: string, params: { [key: string]: any }): string;
        binaryToString(data: any): string;
        leaderboardCreate(id: string, authoritative: boolean, sortOrder: string, operator: string, resetSchedule: string | null, metadata: { [key: string]: any } | null): void;
        leaderboardRecordWrite(id: string, ownerId: string, username: string, score: number, subscore: number, metadata?: { [key: string]: any }): void;
    }
    interface Initializer {
        registerMatch(name: string, handlers: {
            matchInit: Function;
            matchJoinAttempt: Function;
            matchJoin: Function;
            matchLeave: Function;
            matchLoop: Function;
            matchTerminate: Function;
            matchSignal: Function;
        }): void;
        registerMatchmakerMatched(fn: Function): void;
    }
}
