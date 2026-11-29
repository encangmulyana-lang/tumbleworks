// levels.js — the three levels: what the player must do, what they may spend,
// and how a level is won or lost.

import { WORLD_W, GROUND_Y } from './physics.js';
import { spawnStar, spawnTarget } from './parts.js';

const M = window.Matter;
const { Bodies } = M;

export const LEVELS = [
  {
    id: 0,
    name: '1 · Reach the Star',
    goal: 'Build a tower that touches the star',
    budget: 14,
    budgetLabel: 'parts',
    hint: 'Beams are long and light. Brace the base wide, then go up.',
  },
  {
    id: 1,
    name: '2 · Knock \'Em Down',
    goal: 'Knock all 5 gold targets off the platform',
    budget: 8,
    budgetLabel: 'shots',
    hint: 'Click anywhere to fire the cannon. Bombs explode on impact.',
  },
  {
    id: 2,
    name: '3 · Free Build',
    goal: 'No goal — build whatever you like',
    budget: Infinity,
    budgetLabel: 'parts',
    hint: 'Unlimited parts. Try a balloon lift, or flip gravity with F.',
  },
];

/**
 * Build a level's static scenery into the world and return its runtime state.
 * `world` is the PhysicsWorld; `hooks` carries callbacks the game wires up
 * (onStarTouch, onTargetDown).
 */
export function loadLevel(world, levelId, hooks) {
  world.clearAll();
  const level = LEVELS[levelId];
  const state = {
    levelId,
    level,
    partsLeft: level.budget,
    ballsLeft: levelId === 1 ? 6 : 0,
    bombsLeft: levelId === 1 ? 2 : 0,
    targets: [],
    targetsDown: 0,
    starTouchedAt: 0,
    starTouched: false,
    startedAt: Date.now(),
    won: false,
    lost: false,
    cannon: null,
    star: null,
  };

  if (levelId === 0) {
    const star = spawnStar(WORLD_W / 2, 118);
    world.addBody(star);
    state.star = star;
  }

  if (levelId === 1) {
    // A wooden platform on two legs, holding a pyramid of gold targets.
    const platform = Bodies.rectangle(660, 430, 300, 24, {
      isStatic: true,
      friction: 0.7,
      label: 'platform',
    });
    platform.plugin = { kind: 'platform', player: false, color: '#8a5a22', dark: '#5a3d1e', w: 300, h: 24, r: 0, hit: 0 };
    const legL = Bodies.rectangle(540, 535, 22, 210, { isStatic: true, label: 'leg' });
    legL.plugin = { kind: 'platform', player: false, color: '#8a5a22', dark: '#5a3d1e', w: 22, h: 210, r: 0, hit: 0 };
    const legR = Bodies.rectangle(780, 535, 22, 210, { isStatic: true, label: 'leg' });
    legR.plugin = { kind: 'platform', player: false, color: '#8a5a22', dark: '#5a3d1e', w: 22, h: 210, r: 0, hit: 0 };
    world.addBody(platform);
    world.addBody(legL);
    world.addBody(legR);
    const spots = [
      [600, 397], [660, 397], [720, 397],
      [630, 355], [690, 355],
      [660, 313],
    ];
    // A pyramid of five: three on the bottom row, two on top of them.
    const chosen = [spots[0], spots[1], spots[2], spots[3], spots[4]];
    for (const [x, y] of chosen) {
      const t = spawnTarget(x, y);
      world.addBody(t);
      state.targets.push(t);
    }
    state.cannon = { x: 92, y: 588 };
  }

  if (levelId === 2) {
    // Free build starts with a small welcome tower so the bench is not empty.
    const welcome = [
      ['crate', 300, GROUND_Y - 24, 0],
      ['crate', 346, GROUND_Y - 24, 0],
      ['beam', 323, GROUND_Y - 68, 0],
      ['ball', 323, GROUND_Y - 110, 0],
    ];
    state.welcome = welcome;
  }

  return state;
}

/** A target counts as down when it has fallen off the platform. */
export function targetIsDown(target) {
  return target.position.y > 480 || target.position.x < 480 || target.position.x > 840;
}

/** Score for a finished level: base + leftover budget + speed bonus. */
export function levelScore(state) {
  const seconds = (Date.now() - state.startedAt) / 1000;
  const speedBonus = Math.max(0, Math.round(60 - seconds));
  const leftover = state.levelId === 1
    ? (state.ballsLeft + state.bombsLeft) * 15
    : (Number.isFinite(state.partsLeft) ? state.partsLeft * 10 : 0);
  return 100 + leftover + speedBonus;
}

/** True when the player has spent everything and the goal is still unmet. */
export function isOutOfBudget(state) {
  if (state.levelId === 1) return state.ballsLeft <= 0 && state.bombsLeft <= 0;
  return Number.isFinite(state.partsLeft) && state.partsLeft <= 0;
}
