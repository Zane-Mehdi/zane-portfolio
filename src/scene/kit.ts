import type { BufferGeometry } from 'three';
import { createFigure, type Kit } from './figure';
import type { Team } from './physics';

export const COLORS = {
  turf: '#12734a',
  chalk: '#f4f7f1',
  ink: '#0c1f17',
  night: '#0b1020',
  blue: '#1043c0',
  yellow: '#ffc629',
  coral: '#ff6b4a',
};

export type Kits = Record<Team, Kit>;

const KITS: Kits = {
  home: { shirt: COLORS.blue, shorts: COLORS.blue, socks: '#ffffff', base: COLORS.blue, rim: '#ffffff' },
  away: { shirt: COLORS.yellow, shorts: COLORS.ink, socks: COLORS.yellow, base: COLORS.yellow, rim: COLORS.ink },
};

const cricketKit = (color: string): Kit => ({
  shirt: color,
  shorts: color,
  socks: color,
  trousers: color,
  base: '#ffffff',
  rim: color,
});

const LOOKS = [
  ['#8d5a3b', '#1a1210'],
  ['#e0ac83', '#4a2c17'],
  ['#5b3825', '#120c0a'],
  ['#c98f63', '#241510'],
];

export type Squad = Record<Team, BufferGeometry[]>;

/** Lower detail suits a full team seen from a distance. */
export function createSquad(kits = KITS, detail = 0.6): Squad {
  return {
    home: LOOKS.map(([skin, hair]) => createFigure(kits.home, skin, hair, detail)),
    away: LOOKS.map(([skin, hair]) => createFigure(kits.away, skin, hair, detail)),
  };
}

/** Spreads the looks through a team without an obvious pattern. */
export const pickLook = (squad: Squad, team: Team, i: number) => squad[team][(i * 7 + 1) % LOOKS.length];

/** Cricketers wear long trousers and a cap in the team colour. */
export const createCricketer = (color: string, look: number) =>
  createFigure(cricketKit(color), LOOKS[look % LOOKS.length][0], color, 0.6);
