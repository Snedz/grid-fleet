import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  calculateDuelOutcome,
  scoreDuel,
  type DuelScoringInput,
  type DuelScore,
} from '../src/duel_scoring.ts';

type GoldenVector = {
  name: string;
  input: DuelScoringInput;
  expected: DuelScore;
};

type GoldenVectorFile = {
  version: number;
  formula: string;
  vectors: GoldenVector[];
};

const here = dirname(fileURLToPath(import.meta.url));
const vectorsPath = join(here, 'duel_vectors.json');
const vectors = JSON.parse(readFileSync(vectorsPath, 'utf8')) as GoldenVectorFile;

describe('duel scoring golden vectors', () => {
  it('validates the golden vector file', () => {
    expect(vectors.version).toBe(1);
    expect(vectors.formula).toBe('power * 2 + stamina + luck');
    expect(Array.isArray(vectors.vectors)).toBe(true);
    expect(vectors.vectors.length).toBeGreaterThan(0);
    expect(new Set(vectors.vectors.map((vector) => vector.name)).size).toBe(
      vectors.vectors.length,
    );

    for (const vector of vectors.vectors) {
      expect(vector.name).toBeTypeOf('string');
      expect(vector.input.luckSeed).toBeTypeOf('string');
      expect(vector.input.luckSeed).not.toBe('');
      expect(Number.isFinite(vector.input.challenger.power)).toBe(true);
      expect(Number.isFinite(vector.input.challenger.stamina)).toBe(true);
      expect(Number.isFinite(vector.input.defender.power)).toBe(true);
      expect(Number.isFinite(vector.input.defender.stamina)).toBe(true);
      expect(['challenger', 'defender', 'draw']).toContain(vector.expected.outcome);
    }
  });

  it.each(vectors.vectors)('matches $name', (vector) => {
    expect(scoreDuel(vector.input)).toEqual(vector.expected);
    expect(calculateDuelOutcome(vector.input)).toBe(vector.expected.outcome);
  });
});

describe('duel scoring behavior', () => {
  it('is deterministic and does not mutate its input', () => {
    const input = Object.freeze({
      challenger: Object.freeze({ power: 12, stamina: 18 }),
      defender: Object.freeze({ power: 9, stamina: 30 }),
      luckSeed: 'repeatable',
    });
    const before = JSON.stringify(input);

    expect(scoreDuel(input)).toEqual(scoreDuel(input));
    expect(JSON.stringify(input)).toBe(before);
  });

  it('rejects invalid stats and seeds', () => {
    expect(() =>
      scoreDuel({
        challenger: { power: -1, stamina: 10 },
        defender: { power: 10, stamina: 10 },
        luckSeed: 1,
      }),
    ).toThrow(/challenger\.power/);
    expect(() =>
      scoreDuel({
        challenger: { power: 10, stamina: 10 },
        defender: { power: 10, stamina: Number.NaN },
        luckSeed: 1,
      }),
    ).toThrow(/defender\.stamina/);
    expect(() =>
      scoreDuel({
        challenger: { power: 10, stamina: 10 },
        defender: { power: 10, stamina: 10 },
        luckSeed: ' ',
      }),
    ).toThrow(/luckSeed/);
  });

  it('has no wallet or network surface', () => {
    const source = readFileSync(join(here, '../src/duel_scoring.ts'), 'utf8');
    for (const banned of ['wallet', 'near', 'fetch', 'XMLHttpRequest', 'signTransaction']) {
      expect(source.toLowerCase()).not.toContain(banned.toLowerCase());
    }
  });
});
