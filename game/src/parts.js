// parts.js — the buildable parts catalog. Every part is a matter.js body with a
// `plugin` record describing how to draw it and how it behaves.

const M = window.Matter;
const { Bodies, Body } = M;

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const PARTS = {
  beam: {
    key: 'beam', name: 'Beam', kind: 'beam', w: 170, h: 22,
    color: '#b07a45', dark: '#8a5a22', keyLabel: '1',
    desc: 'Long wooden beam — the backbone of any tower.',
  },
  plank: {
    key: 'plank', name: 'Plank', kind: 'plank', w: 110, h: 16,
    color: '#c98f4e', dark: '#9c6b2f', keyLabel: '2',
    desc: 'Short wooden plank — floors, shelves, bracing.',
  },
  bar: {
    key: 'bar', name: 'Metal Bar', kind: 'bar', w: 150, h: 14,
    color: '#7d8ea3', dark: '#54657a', keyLabel: '3',
    desc: 'Heavy steel bar — holds things down, tips things over.',
  },
  ball: {
    key: 'ball', name: 'Rubber Ball', kind: 'ball', r: 24,
    color: '#e4572e', dark: '#b23a17', keyLabel: '4',
    desc: 'Bouncy ball — rolls, knocks things over, never sits still.',
  },
  crate: {
    key: 'crate', name: 'Crate', kind: 'crate', w: 46, h: 46,
    color: '#d9a05f', dark: '#a87c3f', keyLabel: '5',
    desc: 'Sturdy wooden crate — stack it, stand on it, drop it.',
  },
  balloon: {
    key: 'balloon', name: 'Balloon', kind: 'balloon', r: 26,
    color: '#ef8354', dark: '#c65a2e', keyLabel: '6',
    desc: 'Floats up. Tie things to it with rope and watch them fly.',
  },
  rope: {
    key: 'rope', name: 'Rope', kind: 'rope',
    color: '#e8d8a8', dark: '#b09a68', keyLabel: '7',
    desc: 'Tie two parts together. Click one part, then another.',
  },
  bomb: {
    key: 'bomb', name: 'Bomb', kind: 'bomb', r: 20,
    color: '#3a3f4a', dark: '#20232b', keyLabel: '8',
    desc: 'Click it to detonate — or let a hard landing set it off.',
  },
};

export const PART_ORDER = ['beam', 'plank', 'bar', 'ball', 'crate', 'balloon', 'rope', 'bomb'];

/** Spawn a part body at (x, y) rotated by `angle` radians. */
export function spawnPart(key, x, y, angle = 0) {
  const def = PARTS[key];
  if (!def) return null;
  const seed = ((Math.random() * 1e9) | 0) + 7;
  const rand = seededRandom(seed);
  const grain = [rand(), rand(), rand()];
  let body;
  const common = {
    friction: 0.55,
    frictionStatic: 0.9,
    restitution: key === 'ball' ? 0.62 : 0.12,
    density: 0.0011,
    angle,
  };
  if (key === 'ball' || key === 'balloon' || key === 'bomb') {
    body = Bodies.circle(x, y, def.r, {
      ...common,
      density: key === 'balloon' ? 0.00025 : key === 'bomb' ? 0.0016 : 0.0009,
      frictionAir: key === 'balloon' ? 0.03 : 0.008,
    });
  } else {
    body = Bodies.rectangle(x, y, def.w, def.h, {
      ...common,
      density: key === 'bar' ? 0.004 : 0.0011,
      chamfer: { radius: 3 },
    });
  }
  body.label = `tumble-${key}`;
  body.plugin = {
    kind: key,
    player: true,
    color: def.color,
    dark: def.dark,
    w: def.w || 0,
    h: def.h || 0,
    r: def.r || 0,
    grain,
    hit: 0,
    born: Date.now(),
  };
  return body;
}

/** A gold target crate for level 2 (not placeable by the player). */
export function spawnTarget(x, y) {
  const body = Bodies.rectangle(x, y, 42, 42, {
    friction: 0.6,
    restitution: 0.1,
    density: 0.001,
    chamfer: { radius: 4 },
  });
  body.label = 'tumble-target';
  body.plugin = {
    kind: 'target',
    player: false,
    color: '#ffd166',
    dark: '#c89b2e',
    w: 42,
    h: 42,
    r: 0,
    grain: [0.2, 0.5, 0.8],
    hit: 0,
    born: Date.now(),
  };
  return body;
}

/** The star goal for level 1: a static sensor that reports touches. */
export function spawnStar(x, y) {
  const star = Bodies.circle(x, y, 46, {
    isStatic: true,
    isSensor: true,
    label: 'tumble-star',
  });
  star.plugin = { kind: 'star', player: false, color: '#ffd166', dark: '#e0a100', r: 46, hit: 0 };
  return star;
}

/** A fired cannon ball / bomb for level 2 (not a toolbar part). */
export function spawnShot(kind, x, y, vx, vy) {
  const body = kind === 'bomb'
    ? Bodies.circle(x, y, 20, { friction: 0.3, restitution: 0.25, density: 0.0016 })
    : Bodies.circle(x, y, 24, { friction: 0.4, restitution: 0.6, density: 0.0009 });
  body.label = `tumble-shot-${kind}`;
  const def = PARTS[kind];
  body.plugin = {
    kind,
    player: true,
    shot: true,
    color: def.color,
    dark: def.dark,
    w: 0,
    h: 0,
    r: kind === 'bomb' ? 20 : 24,
    grain: [0.3, 0.6, 0.9],
    hit: 0,
    born: Date.now(),
  };
  Body.setVelocity(body, { x: vx, y: vy });
  return body;
}
