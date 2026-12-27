import { createFairRoundSeed, FairRng } from './provablyFair';
import { GameEngineConfig, GameId } from '../types/casino';

export type EngineType =
  | 'cascade_slot'
  | 'reel_slot'
  | 'table_shoe'
  | 'wheel'
  | 'crash_curve'
  | 'grid_mines'
  | 'arcade';

export interface GameEngineMeta {
  gameId: GameId;
  provider: 'JILI Studio' | 'Rvision Originals' | 'Live Table';
  engineType: EngineType;
  volatility: 'Low' | 'Medium' | 'High';
  defaultRtp: number;
  defaultMinBet: number;
  defaultMaxBet: number;
  maxMultiplier: string;
}

export const GAME_ENGINE_REGISTRY: Record<GameId, GameEngineMeta> = {
  super_ace: {
    gameId: 'super_ace',
    provider: 'JILI Studio',
    engineType: 'cascade_slot',
    volatility: 'Medium',
    defaultRtp: 97.0,
    defaultMinBet: 1,
    defaultMaxBet: 1000,
    maxMultiplier: '1,500×',
  },
  fortune_gems: {
    gameId: 'fortune_gems',
    provider: 'JILI Studio',
    engineType: 'reel_slot',
    volatility: 'Low',
    defaultRtp: 97.0,
    defaultMinBet: 5,
    defaultMaxBet: 1000,
    maxMultiplier: '375×',
  },
  money_coming: {
    gameId: 'money_coming',
    provider: 'JILI Studio',
    engineType: 'reel_slot',
    volatility: 'Medium',
    defaultRtp: 96.5,
    defaultMinBet: 5,
    defaultMaxBet: 500,
    maxMultiplier: '10,000×',
  },
  boxing_king: {
    gameId: 'boxing_king',
    provider: 'JILI Studio',
    engineType: 'cascade_slot',
    volatility: 'High',
    defaultRtp: 97.0,
    defaultMinBet: 5,
    defaultMaxBet: 500,
    maxMultiplier: '2,000×',
  },
  golden_empire: {
    gameId: 'golden_empire',
    provider: 'JILI Studio',
    engineType: 'cascade_slot',
    volatility: 'High',
    defaultRtp: 96.8,
    defaultMinBet: 5,
    defaultMaxBet: 500,
    maxMultiplier: '2,000×',
  },
  mahjong_ways: {
    gameId: 'mahjong_ways',
    provider: 'Rvision Originals',
    engineType: 'cascade_slot',
    volatility: 'Medium',
    defaultRtp: 96.9,
    defaultMinBet: 5,
    defaultMaxBet: 500,
    maxMultiplier: '2,500×',
  },
  mines: {
    gameId: 'mines',
    provider: 'JILI Studio',
    engineType: 'grid_mines',
    volatility: 'High',
    defaultRtp: 96.0,
    defaultMinBet: 10,
    defaultMaxBet: 500,
    maxMultiplier: '500×+',
  },
  crash: {
    gameId: 'crash',
    provider: 'JILI Studio',
    engineType: 'crash_curve',
    volatility: 'High',
    defaultRtp: 96.0,
    defaultMinBet: 10,
    defaultMaxBet: 1000,
    maxMultiplier: '100×',
  },
  limbo: {
    gameId: 'limbo',
    provider: 'JILI Studio',
    engineType: 'arcade',
    volatility: 'High',
    defaultRtp: 96.0,
    defaultMinBet: 10,
    defaultMaxBet: 1000,
    maxMultiplier: '1,000×',
  },
  color_game: {
    gameId: 'color_game',
    provider: 'JILI Studio',
    engineType: 'arcade',
    volatility: 'Low',
    defaultRtp: 96.2,
    defaultMinBet: 5,
    defaultMaxBet: 500,
    maxMultiplier: '3×',
  },
  fishing: {
    gameId: 'fishing',
    provider: 'JILI Studio',
    engineType: 'arcade',
    volatility: 'Medium',
    defaultRtp: 96.5,
    defaultMinBet: 5,
    defaultMaxBet: 250,
    maxMultiplier: '60×',
  },
  baccarat: {
    gameId: 'baccarat',
    provider: 'Live Table',
    engineType: 'table_shoe',
    volatility: 'Low',
    defaultRtp: 98.9,
    defaultMinBet: 10,
    defaultMaxBet: 2000,
    maxMultiplier: '8×',
  },
  dragon_tiger: {
    gameId: 'dragon_tiger',
    provider: 'Live Table',
    engineType: 'table_shoe',
    volatility: 'Low',
    defaultRtp: 96.3,
    defaultMinBet: 10,
    defaultMaxBet: 2000,
    maxMultiplier: '50×',
  },
  blackjack: {
    gameId: 'blackjack',
    provider: 'Live Table',
    engineType: 'table_shoe',
    volatility: 'Low',
    defaultRtp: 99.4,
    defaultMinBet: 10,
    defaultMaxBet: 2000,
    maxMultiplier: '2.5×',
  },
  roulette: {
    gameId: 'roulette',
    provider: 'Live Table',
    engineType: 'wheel',
    volatility: 'Medium',
    defaultRtp: 97.3,
    defaultMinBet: 5,
    defaultMaxBet: 1000,
    maxMultiplier: '35×',
  },
  highlow: {
    gameId: 'highlow',
    provider: 'Rvision Originals',
    engineType: 'table_shoe',
    volatility: 'Medium',
    defaultRtp: 97.5,
    defaultMinBet: 10,
    defaultMaxBet: 500,
    maxMultiplier: 'Streak',
  },
};

export const ALL_GAME_IDS = Object.keys(GAME_ENGINE_REGISTRY) as GameId[];

export function getDefaultGameConfigs(): Record<GameId, GameEngineConfig> {
  const result = {} as Record<GameId, GameEngineConfig>;
  for (const gid of ALL_GAME_IDS) {
    const meta = GAME_ENGINE_REGISTRY[gid];
    result[gid] = {
      gameId: gid,
      enabled: true,
      minBet: meta.defaultMinBet,
      maxBet: meta.defaultMaxBet,
      rtpDisplay: meta.defaultRtp,
    };
  }
  return result;
}

export interface EngineDiagnosticResult {
  roundsTested: number;
  mean: number;
  min: number;
  max: number;
  buckets: number[]; // 10 decile buckets
  passed: boolean;
  durationMs: number;
  sampleHash: string;
}

export async function runFairRngDiagnostics(rounds = 200): Promise<EngineDiagnosticResult> {
  const t0 = performance.now();
  const fair = await createFairRoundSeed('engine_self_test', Math.floor(Date.now() % 10000));
  const rng = new FairRng(fair.serverSeed, fair.clientSeed, fair.nonce);
  const buckets = Array(10).fill(0);
  let sum = 0;
  let min = 1;
  let max = 0;

  for (let i = 0; i < rounds; i++) {
    const v = await rng.nextFloat();
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
    const b = Math.min(9, Math.floor(v * 10));
    buckets[b] += 1;
  }

  const mean = sum / rounds;
  const passed = mean > 0.38 && mean < 0.62 && min < 0.15 && max > 0.85;
  return {
    roundsTested: rounds,
    mean,
    min,
    max,
    buckets,
    passed,
    durationMs: Math.round(performance.now() - t0),
    sampleHash: fair.serverSeedHash,
  };
}
