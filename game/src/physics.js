// physics.js — the matter.js world: engine, static bounds, gravity flipping,
// balloon lift, bomb explosions and collision-impact reporting.

const M = window.Matter;
const { Engine, Bodies, Body, Composite, Constraint, Events, Query } = M;

export const WORLD_W = 960;
export const WORLD_H = 700;
export const GROUND_Y = 640;

export class PhysicsWorld {
  constructor() {
    this.engine = Engine.create({ enableSleeping: true });
    this.engine.gravity.y = 1;
    this.engine.positionIterations = 8;
    this.engine.velocityIterations = 6;
    this.world = this.engine.world;
    this.gravityFlipped = false;
    this.impactListeners = [];
    this.sensorListeners = [];
    this._buildBounds();
    Events.on(this.engine, 'collisionStart', (event) => this._onCollisions(event));
    Events.on(this.engine, 'beforeUpdate', () => this._applyBalloonLift());
  }

  _buildBounds() {
    const ground = Bodies.rectangle(WORLD_W / 2, GROUND_Y + 30, WORLD_W + 400, 60, {
      isStatic: true,
      friction: 0.9,
      label: 'ground',
    });
    ground.plugin = { kind: 'ground' };
    const leftWall = Bodies.rectangle(-30, WORLD_H / 2, 60, WORLD_H * 3, {
      isStatic: true,
      friction: 0.2,
      label: 'wall',
    });
    leftWall.plugin = { kind: 'wall' };
    const rightWall = Bodies.rectangle(WORLD_W + 30, WORLD_H / 2, 60, WORLD_H * 3, {
      isStatic: true,
      friction: 0.2,
      label: 'wall',
    });
    rightWall.plugin = { kind: 'wall' };
    const ceiling = Bodies.rectangle(WORLD_W / 2, -40, WORLD_W + 400, 60, {
      isStatic: true,
      friction: 0.2,
      label: 'ceiling',
    });
    ceiling.plugin = { kind: 'ceiling' };
    Composite.add(this.world, [ground, leftWall, rightWall, ceiling]);
    this.ground = ground;
  }

  /** Bodies the player placed (not statics, not sensors). */
  playerBodies() {
    return Composite.allBodies(this.world).filter(
      (b) => !b.isStatic && b.plugin && b.plugin.player === true,
    );
  }

  addBody(body) {
    Composite.add(this.world, body);
    return body;
  }

  addConstraint(constraint) {
    Composite.add(this.world, constraint);
    return constraint;
  }

  removeBody(body) {
    Composite.remove(this.world, body);
  }

  removeConstraint(constraint) {
    Composite.remove(this.world, constraint);
  }

  clearDynamic() {
    for (const body of Composite.allBodies(this.world)) {
      if (!body.isStatic) Composite.remove(this.world, body);
    }
    for (const c of Composite.allConstraints(this.world)) {
      Composite.remove(this.world, c);
    }
  }

  clearAll() {
    Composite.clear(this.world, false, true);
    this._buildBounds();
    this.gravityFlipped = false;
    this.engine.gravity.y = 1;
  }

  step(dtMs) {
    Engine.update(this.engine, dtMs);
  }

  flipGravity() {
    this.gravityFlipped = !this.gravityFlipped;
    this.engine.gravity.y = this.gravityFlipped ? -1 : 1;
    // Wake everything so the flip is felt at once.
    for (const body of Composite.allBodies(this.world)) {
      if (!body.isStatic) M.Sleeping.set(body, false);
    }
    return this.gravityFlipped;
  }

  bodyAt(x, y) {
    const found = Query.point(Composite.allBodies(this.world), { x, y });
    // Prefer the topmost player body; statics last.
    found.sort((a, b) => {
      const pa = a.plugin && a.plugin.player ? 0 : 1;
      const pb = b.plugin && b.plugin.player ? 0 : 1;
      return pa - pb;
    });
    return found[0] || null;
  }

  /** Radial blast: pushes bodies away from (x, y) and returns the bodies hit. */
  explode(x, y, radius, power) {
    // power = peak extra speed in px per tick. Applied as a direct velocity
    // change, NOT a force: matter-js clears every body's force at the end
    // of each Engine.update, so a force applied from a collision handler
    // (where bombs detonate) is wiped before the next tick ever sees it.
    const hit = [];
    for (const body of Composite.allBodies(this.world)) {
      if (body.isStatic || body.isSensor) continue;
      const dx = body.position.x - x;
      const dy = body.position.y - y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      if (dist > radius + 40) continue;
      const falloff = 1 - Math.min(1, dist / (radius + 40));
      const kick = power * falloff;
      Body.setVelocity(body, {
        x: body.velocity.x + (dx / dist) * kick,
        y: body.velocity.y + (dy / dist) * kick - kick * 0.3,
      });
      Body.setAngularVelocity(
        body,
        body.angularVelocity + (Math.random() - 0.5) * 0.35 * falloff,
      );
      M.Sleeping.set(body, false);
      if (body.plugin) body.plugin.hit = 1;
      hit.push(body);
    }
    return hit;
  }

  onImpact(fn) {
    this.impactListeners.push(fn);
  }

  onSensor(fn) {
    this.sensorListeners.push(fn);
  }

  _applyBalloonLift() {
    for (const body of Composite.allBodies(this.world)) {
      if (body.plugin && body.plugin.kind === 'balloon') {
        // Gentle constant lift, a little stronger than gravity, so balloons
        // rise slowly and bob instead of rocketing to the ceiling.
        Body.applyForce(body, body.position, { x: 0, y: -0.0016 * body.mass });
      }
    }
  }

  _onCollisions(event) {
    for (const pair of event.pairs) {
      const { bodyA, bodyB, collision } = pair;
      // Sensor touches (the star) go to the goal logic.
      if (bodyA.isSensor || bodyB.isSensor) {
        const sensor = bodyA.isSensor ? bodyA : bodyB;
        const other = bodyA.isSensor ? bodyB : bodyA;
        for (const fn of this.sensorListeners) fn(sensor, other);
        continue;
      }
      const rel = Math.hypot(
        bodyA.velocity.x - bodyB.velocity.x,
        bodyA.velocity.y - bodyB.velocity.y,
      );
      if (rel < 1.2) continue;
      const strength = Math.min(1, rel / 14);
      const point = collision.supports[0] || {
        x: (bodyA.position.x + bodyB.position.x) / 2,
        y: (bodyA.position.y + bodyB.position.y) / 2,
      };
      if (bodyA.plugin) bodyA.plugin.hit = Math.max(bodyA.plugin.hit || 0, strength);
      if (bodyB.plugin) bodyB.plugin.hit = Math.max(bodyB.plugin.hit || 0, strength);
      for (const fn of this.impactListeners) {
        fn({ bodyA, bodyB, point, strength, speed: rel });
      }
    }
  }
}

/** A rope between two bodies (or a body and a fixed point). */
export function makeRope(bodyA, pointA, bodyB, pointB) {
  const a = bodyA.position;
  const b = bodyB ? bodyB.position : pointB;
  const length = Math.max(20, Math.hypot(b.x - a.x, b.y - a.y));
  const rope = Constraint.create({
    bodyA,
    pointA,
    bodyB: bodyB || undefined,
    pointB: bodyB ? pointB : undefined,
    length,
    stiffness: 0.9,
    damping: 0.05,
  });
  rope.plugin = { kind: 'rope' };
  return rope;
}
