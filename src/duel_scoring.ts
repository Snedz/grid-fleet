export const DUEL_SCORING_VERSION = 1 as const;
export const POWER_WEIGHT = 2 as const;
export const MAX_LUCK = 20 as const;

export type DuelStats = Readonly<{
  power: number;
  stamina: number;
}>;

export type DuelSide = 'challenger' | 'defender';
export type DuelOutcome = DuelSide | 'draw';
export type LuckSeed = string | number;

export type DuelScoringInput = Readonly<{
  challenger: DuelStats;
  defender: DuelStats;
  luckSeed: LuckSeed;
}>;

export type DuelParticipantScore = Readonly<{
  power: number;
  stamina: number;
  luck: number;
  total: number;
}>;

export type DuelScore = Readonly<{
  version: typeof DUEL_SCORING_VERSION;
  challenger: DuelParticipantScore;
  defender: DuelParticipantScore;
  outcome: DuelOutcome;
}>;

function validateStats(stats: DuelStats, side: DuelSide): void {
  if (!Number.isFinite(stats.power) || stats.power < 0) {
    throw new TypeError(`${side}.power must be a finite non-negative number`);
  }
  if (!Number.isFinite(stats.stamina) || stats.stamina < 0) {
    throw new TypeError(`${side}.stamina must be a finite non-negative number`);
  }
}

function normalizeLuckSeed(seed: LuckSeed): string {
  if (typeof seed === 'number') {
    if (!Number.isFinite(seed)) {
      throw new TypeError('luckSeed must be a finite number or a non-empty string');
    }
    return String(seed);
  }
  if (typeof seed === 'string' && seed.trim() !== '') {
    return seed;
  }
  throw new TypeError('luckSeed must be a finite number or a non-empty string');
}

function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function deriveDuelLuck(seed: LuckSeed, side: DuelSide): number {
  const normalizedSeed = normalizeLuckSeed(seed);
  return fnv1a(`${normalizedSeed}:${side}`) % (MAX_LUCK + 1);
}

function participantScore(stats: DuelStats, luck: number): DuelParticipantScore {
  return {
    power: stats.power,
    stamina: stats.stamina,
    luck,
    total: stats.power * POWER_WEIGHT + stats.stamina + luck,
  };
}

export function scoreDuel(input: DuelScoringInput): DuelScore {
  validateStats(input.challenger, 'challenger');
  validateStats(input.defender, 'defender');

  const challenger = participantScore(
    input.challenger,
    deriveDuelLuck(input.luckSeed, 'challenger'),
  );
  const defender = participantScore(
    input.defender,
    deriveDuelLuck(input.luckSeed, 'defender'),
  );
  const outcome: DuelOutcome =
    challenger.total > defender.total
      ? 'challenger'
      : challenger.total < defender.total
        ? 'defender'
        : 'draw';

  return {
    version: DUEL_SCORING_VERSION,
    challenger,
    defender,
    outcome,
  };
}

export function calculateDuelOutcome(input: DuelScoringInput): DuelOutcome {
  return scoreDuel(input).outcome;
}
