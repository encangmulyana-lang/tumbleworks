// main.js — Tumbleworks: game state, the loop, placement, the cannon, win/lose
// flow, HUD wiring and the ?preset= scenes used for screenshots.

import { PhysicsWorld, makeRope, WORLD_W, WORLD_H, GROUND_Y } from './physics.js';
import { PARTS, spawnPart, spawnShot } from './parts.js';
import { LEVELS, loadLevel, targetIsDown, levelScore, isOutOfBudget } from './levels.js';
import { Renderer } from './render.js';
import { Toolbar } from './toolbar.js';
import { InputHandler } from './input.js';
import { SoundBank } from './audio.js';
import { ParticleField, FloatTexts } from './effects.js';

const M = window.Matter;
const { Body, Composite } = M;

const $ = (id) => document.getElementById(id);

class Tumbleworks {
  constructor() {
    this.canvas = $('game');
    this.world = new PhysicsWorld();
    this.renderer = new Renderer(this.canvas);
    this.sounds = new SoundBank();
    this.particles = new ParticleField();
    this.floatTexts = new FloatTexts();
    this.toolbar = new Toolbar(document, {
      onSelectPart: (key) => this.onSelectPart(key),
      onSelectTool: (tool) => this.onSelectTool(tool),
      onAction: (action) => this.onAction(action),
    });
    this.input = new InputHandler(this.canvas, this);
    this.state = 'title'; // title | playing | paused | won | lost
    this.levelId = 0;
    this.levelState = null;
    this.totalScore = 0;
    this.ghostAngle = 0;
    this.ghost = null;
    this.placed = []; // undo stack: { body?, constraint? }
    this.ropes = [];
    this.ropeStart = null;
    this.aimPoint = null;
    this.starTouchSince = 0;
    this.elapsedPaused = 0;
    this._wireHud();
    this._wireOverlays();
    this.world.onImpact((info) => this._onImpact(info));
    this.world.onSensor((sensor, other) => this._onSensor(sensor, other));
    this.toolbar.selectPart('beam');
    this._applyPreset();
    // Debug handle, only with ?debug=1: lets a test script inspect the world.
    if (new URLSearchParams(window.location.search).has('debug')) {
      window.__tumble = this;
    }
    requestAnimationFrame((t) => this._loop(t));
  }

  // ---------- wiring ----------

  _wireHud() {
    $('btnPause').addEventListener('click', () => this.togglePause());
    $('btnSound').addEventListener('click', () => {
      const muted = !this.sounds.muted;
      this.sounds.setMuted(muted);
      $('btnSound').textContent = muted ? 'Sound: off' : 'Sound: on';
    });
    $('btnRestart').addEventListener('click', () => this.startLevel(this.levelId));
    $('btnHelp').addEventListener('click', () => {
      $('helpOverlay').classList.remove('hidden');
    });
    $('btnCloseHelp').addEventListener('click', () => {
      $('helpOverlay').classList.add('hidden');
    });
  }

  _wireOverlays() {
    const picks = document.querySelectorAll('.level-pick button');
    picks.forEach((btn) => {
      btn.addEventListener('click', () => {
        picks.forEach((b) => b.classList.remove('picked'));
        btn.classList.add('picked');
        this.levelId = Number(btn.dataset.level);
        this.sounds.click();
      });
    });
    picks[0].classList.add('picked');
    $('btnPlay').addEventListener('click', () => {
      this.sounds.unlock();
      this.sounds.click();
      $('titleOverlay').classList.add('hidden');
      this.startLevel(this.levelId);
    });
    $('btnNext').addEventListener('click', () => {
      $('winOverlay').classList.add('hidden');
      this.startLevel(Math.min(LEVELS.length - 1, this.levelId + 1));
    });
    $('btnReplay').addEventListener('click', () => {
      $('winOverlay').classList.add('hidden');
      this.startLevel(this.levelId);
    });
    $('btnRetry').addEventListener('click', () => {
      $('loseOverlay').classList.add('hidden');
      this.startLevel(this.levelId);
    });
    $('btnFreebuild').addEventListener('click', () => {
      $('loseOverlay').classList.add('hidden');
      this.startLevel(2);
    });
  }

  // ---------- level flow ----------

  startLevel(levelId) {
    this.levelId = levelId;
    this.levelState = loadLevel(this.world, levelId, {});
    this.state = 'playing';
    this.placed = [];
    this.ropes = [];
    this.ropeStart = null;
    this.ghost = null;
    this.starTouchSince = 0;
    this.particles = new ParticleField();
    this.floatTexts = new FloatTexts();
    this.world.gravityFlipped = false;
    this.world.engine.gravity.y = 1;
    this.toolbar.setGravityFlipped(false);
    this.toolbar.setPaused(false);
    if (levelId === 2 && this.levelState.welcome) {
      for (const [key, x, y, angle] of this.levelState.welcome) {
        const body = spawnPart(key, x, y, angle);
        this.world.addBody(body);
        this.placed.push({ body });
      }
    }
    this._refreshHud();
    this.setTip(LEVELS[levelId].hint);
  }

  currentTool() {
    if (this.levelId === 1) return 'cannon';
    return this.toolbar.selectedTool;
  }

  // ---------- toolbar callbacks ----------

  onSelectPart(key) {
    this.sounds.click();
    this.ropeStart = null;
    this.ghost = null;
    this.setTip(PARTS[key].desc);
  }

  onSelectTool(tool) {
    this.sounds.click();
    this.ropeStart = null;
    this.ghost = null;
  }

  onAction(action) {
    if (action === 'undo') this.undo();
    else if (action === 'flip') this.flipGravity();
    else if (action === 'pause') this.togglePause();
    else if (action === 'clear') this.clearBuilt();
  }

  setTip(text) {
    this.toolbar.setTip(text);
  }

  // ---------- pointer play ----------

  onPointerMove(p) {
    this.aimPoint = p;
    const tool = this.currentTool();
    if (tool === 'cannon') {
      this.ghost = null;
      return;
    }
    if (this.toolbar.selectedTool) {
      this.ghost = null;
      return;
    }
    const key = this.toolbar.selectedPart;
    if (!key || this.state !== 'playing') {
      this.ghost = null;
      return;
    }
    const snapped = this.input.snapped(p.x, p.y);
    const part = PARTS[key];
    const valid = this._placementValid(part, snapped.x, snapped.y);
    this.ghost = { x: snapped.x, y: snapped.y, angle: this.ghostAngle, part, valid, visible: true };
  }

  onPointerDown(p) {
    if (this.state !== 'playing') return;
    const tool = this.currentTool();
    if (tool === 'cannon') {
      this._fireCannon(p);
      return;
    }
    if (this.toolbar.selectedTool === 'delete') {
      this.deleteAt(p.x, p.y);
      return;
    }
    if (this.toolbar.selectedTool === 'move') return; // drag handled by input
    const key = this.toolbar.selectedPart;
    if (!key) return;
    if (key === 'rope') {
      this._ropeClick(p);
      return;
    }
    if (key === 'bomb') {
      // Clicking a placed bomb detonates it; clicking empty space places one.
      const body = this.world.bodyAt(p.x, p.y);
      if (body && body.plugin && body.plugin.kind === 'bomb') {
        this._detonate(body);
        return;
      }
    }
    this._placePart(key, p);
  }

  _placementValid(part, x, y) {
    const halfW = (part.w || part.r * 2 || 40) / 2;
    const halfH = (part.h || part.r * 2 || 40) / 2;
    if (x - halfW < 8 || x + halfW > WORLD_W - 8) return false;
    if (y - halfH < 8 || y + halfH > GROUND_Y - 4) return false;
    return true;
  }

  _placePart(key, p) {
    const state = this.levelState;
    if (Number.isFinite(state.partsLeft) && state.partsLeft <= 0) {
      this.setTip('Out of parts! Undo something or restart the level.');
      return;
    }
    const snapped = this.input.snapped(p.x, p.y);
    const part = PARTS[key];
    if (!this._placementValid(part, snapped.x, snapped.y)) {
      this.setTip('No room there — keep it on the bench.');
      return;
    }
    const body = spawnPart(key, snapped.x, snapped.y, this.ghostAngle);
    this.world.addBody(body);
    this.placed.push({ body });
    if (Number.isFinite(state.partsLeft)) state.partsLeft -= 1;
    this.sounds.place();
    this.particles.dust(snapped.x, snapped.y + (part.h || 20) / 2, 0.4);
    this._refreshHud();
    this._checkLose();
  }

  _ropeClick(p) {
    const body = this.world.bodyAt(p.x, p.y);
    if (!body || !body.plugin || !body.plugin.player || body.isStatic) {
      this.setTip('Rope needs two parts. Click a part first.');
      return;
    }
    if (!this.ropeStart) {
      this.ropeStart = body;
      this.setTip('First end tied. Now click a second part.');
      this.sounds.click();
      return;
    }
    if (this.ropeStart === body) {
      this.setTip('That is the same part — pick a different one.');
      return;
    }
    const rope = makeRope(this.ropeStart, { x: 0, y: 0 }, body, { x: 0, y: 0 });
    this.world.addConstraint(rope);
    this.ropes.push(rope);
    this.placed.push({ constraint: rope });
    const state = this.levelState;
    if (Number.isFinite(state.partsLeft)) state.partsLeft -= 1;
    this.ropeStart = null;
    this.sounds.place();
    this._refreshHud();
    this._checkLose();
  }

  deleteAt(x, y) {
    const body = this.world.bodyAt(x, y);
    if (!body || !body.plugin || !body.plugin.player) return;
    if (body.plugin.kind === 'bomb' && this.state === 'playing') {
      this._detonate(body);
      return;
    }
    this._removeBody(body);
    this.sounds.click();
  }

  _removeBody(body, refund = true) {
    // Drop any ropes tied to it first.
    for (let i = this.ropes.length - 1; i >= 0; i--) {
      const rope = this.ropes[i];
      if (rope.bodyA === body || rope.bodyB === body) {
        this.world.removeConstraint(rope);
        this.ropes.splice(i, 1);
      }
    }
    this.world.removeBody(body);
    this.placed = this.placed.filter((e) => e.body !== body);
    const state = this.levelState;
    if (refund && state && Number.isFinite(state.partsLeft) && !body.plugin.shot) {
      state.partsLeft += 1;
    }
    this.particles.dust(body.position.x, body.position.y, 0.3);
    this._refreshHud();
  }

  _detonate(bomb) {
    const { x, y } = bomb.position;
    this._removeBody(bomb, false); // destroyed, not refunded
    this.world.explode(x, y, 260, 18);
    this.particles.burst(x, y, 26, { colors: ['#ff9f1c', '#ffd166', '#e4572e'], speed: 340, size: 6, life: 0.5, gravity: 300, shape: 'spark' });
    this.particles.dust(x, y, 1);
    this.particles.addShake(12);
    this.sounds.boom();
    this._checkLose();
  }

  _fireCannon(p) {
    const state = this.levelState;
    const useBomb = this.toolbar.selectedPart === 'bomb';
    if (useBomb && state.bombsLeft <= 0) {
      this.setTip('No bombs left — fire balls instead.');
      return;
    }
    if (!useBomb && state.ballsLeft <= 0) {
      this.setTip('No balls left. Try a bomb, or restart.');
      return;
    }
    const c = state.cannon;
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = 26;
    const shot = spawnShot(useBomb ? 'bomb' : 'ball', c.x, c.y - 10, (dx / dist) * speed, (dy / dist) * speed);
    this.world.addBody(shot);
    this.placed.push({ body: shot });
    if (useBomb) state.bombsLeft -= 1;
    else state.ballsLeft -= 1;
    this.sounds.boing(0.7);
    this.particles.sparks(c.x + 40, c.y - 8, 8);
    this._refreshHud();
    this._checkLose();
  }

  undo() {
    const entry = this.placed.pop();
    if (!entry) return;
    if (entry.body) {
      const state = this.levelState;
      const wasShot = entry.body.plugin && entry.body.plugin.shot;
      this.world.removeBody(entry.body);
      if (state && Number.isFinite(state.partsLeft) && !wasShot) state.partsLeft += 1;
      if (wasShot && state) {
        if (entry.body.plugin.kind === 'bomb') state.bombsLeft += 1;
        else state.ballsLeft += 1;
      }
    }
    if (entry.constraint) {
      this.world.removeConstraint(entry.constraint);
      this.ropes = this.ropes.filter((r) => r !== entry.constraint);
      const state = this.levelState;
      if (state && Number.isFinite(state.partsLeft)) state.partsLeft += 1;
    }
    this.sounds.click();
    this._refreshHud();
  }

  clearBuilt() {
    for (const entry of [...this.placed]) {
      if (entry.body) this.world.removeBody(entry.body);
      if (entry.constraint) this.world.removeConstraint(entry.constraint);
    }
    this.placed = [];
    this.ropes = [];
    const state = this.levelState;
    if (state) {
      state.partsLeft = state.level.budget;
      if (state.levelId === 1) {
        state.ballsLeft = 6;
        state.bombsLeft = 2;
      }
    }
    this.sounds.click();
    this._refreshHud();
  }

  flipGravity() {
    if (this.state !== 'playing') return;
    const flipped = this.world.flipGravity();
    this.toolbar.setGravityFlipped(flipped);
    this.sounds.flip();
    this.setTip(flipped ? 'Gravity is UP! Everything falls to the ceiling.' : 'Gravity is back DOWN.');
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.toolbar.setPaused(true);
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.toolbar.setPaused(false);
    }
  }

  cancelPlacement() {
    this.ropeStart = null;
    this.ghost = null;
  }

  setGhostAngle(angle) {
    this.ghostAngle = angle;
  }

  setGhost(ghost) {
    this.ghost = ghost;
  }

  // ---------- physics callbacks ----------

  _onImpact({ bodyA, bodyB, point, strength, speed }) {
    if (this.state !== 'playing') return;
    // Sound by material.
    const kinds = [bodyA.plugin && bodyA.plugin.kind, bodyB.plugin && bodyB.plugin.kind];
    if (kinds.includes('bar')) this.sounds.clang(strength);
    else if (kinds.includes('ball')) this.sounds.boing(strength * 0.7);
    else this.sounds.thud(strength);
    // Dust and chips on real hits.
    this.particles.dust(point.x, point.y, strength);
    if (strength > 0.55) {
      this.particles.chips(point.x, point.y, 5);
      this.particles.addShake(strength * 7);
    }
    // A bomb that lands hard goes off.
    for (const body of [bodyA, bodyB]) {
      if (body.plugin && body.plugin.kind === 'bomb' && speed > 9) {
        this._detonate(body);
        break;
      }
    }
    // Balloon pops on a hard hit.
    for (const body of [bodyA, bodyB]) {
      if (body.plugin && body.plugin.kind === 'balloon' && speed > 11) {
        this._popBalloon(body);
        break;
      }
    }
  }

  _popBalloon(body) {
    const { x, y } = body.position;
    this._removeBody(body, false); // popped, not refunded
    this.particles.burst(x, y, 14, { colors: ['#ef8354', '#ffd166', '#fff3b0'], speed: 220, size: 5, life: 0.5, shape: 'spark' });
    this.sounds.pop();
  }

  _onSensor(sensor, other) {
    if (this.state !== 'playing') return;
    if (sensor.plugin && sensor.plugin.kind === 'star') {
      // The loop watches for a sustained touch and calls _winLevel; the
      // sensor event alone only marks the first contact.
      if (other.plugin && other.plugin.player && !this.starTouchSince) {
        this.starTouchSince = Date.now();
      }
    }
  }

  // ---------- win / lose ----------

  _winLevel() {
    const state = this.levelState;
    if (!state || state.won) return;
    state.won = true;
    this.state = 'won';
    const gained = levelScore(state);
    this.totalScore += gained;
    $('winScore').textContent = gained;
    $('winTotal').textContent = this.totalScore;
    const star = state.star;
    const cx = star ? star.position.x : WORLD_W / 2;
    const cy = star ? star.position.y : 140;
    this.particles.confetti(cx, cy, 90);
    this.particles.confetti(WORLD_W / 2, 300, 60);
    this.floatTexts.add(cx, cy - 60, `+${gained}`, '#2e7d32');
    this.sounds.chime();
    const nextBtn = $('btnNext');
    nextBtn.style.display = this.levelId >= LEVELS.length - 1 ? 'none' : '';
    nextBtn.textContent = this.levelId >= LEVELS.length - 1 ? '' : 'Next level';
    $('winOverlay').classList.remove('hidden');
    this._refreshHud();
  }

  _loseLevel(reason) {
    const state = this.levelState;
    if (!state || state.lost || state.won) return;
    state.lost = true;
    this.state = 'lost';
    $('loseText').textContent = reason;
    this.sounds.sad();
    $('loseOverlay').classList.remove('hidden');
  }

  _checkLose() {
    const state = this.levelState;
    if (!state || state.won || state.lost || this.state !== 'playing') return;
    if (state.levelId === 2) return; // free build never loses
    if (state.levelId === 0) {
      if (isOutOfBudget(state)) {
        // Give the tower a moment to settle before calling it.
        setTimeout(() => {
          if (this.state === 'playing' && !state.won) {
            this._loseLevel('You ran out of parts and the star is still out of reach.');
          }
        }, 1200);
      }
      return;
    }
    if (state.levelId === 1) {
      // Targets still standing and nothing left to fire with?
      const remaining = state.targets.filter((t) => !targetIsDown(t));
      if (remaining.length === 0) {
        this._winLevel();
        return;
      }
      if (isOutOfBudget(state)) {
        setTimeout(() => {
          if (this.state === 'playing' && !state.won) {
            const left = state.targets.filter((t) => !targetIsDown(t)).length;
            this._loseLevel(`${left} target${left === 1 ? '' : 's'} still standing, and the cannon is empty.`);
          }
        }, 2500);
      }
    }
  }

  _checkTargets() {
    const state = this.levelState;
    if (!state || state.levelId !== 1 || state.won || this.state !== 'playing') return;
    const down = state.targets.filter((t) => targetIsDown(t)).length;
    if (down > state.targetsDown) {
      const gained = (down - state.targetsDown) * 25;
      state.targetsDown = down;
      this.totalScore += gained;
      const t = state.targets.find((x) => targetIsDown(x));
      if (t) this.floatTexts.add(t.position.x, t.position.y - 30, `+${gained}`, '#2e7d32');
      this.sounds.chime();
      this._refreshHud();
      if (down >= state.targets.length) this._winLevel();
    }
  }

  // ---------- HUD ----------

  _refreshHud() {
    const state = this.levelState;
    if (!state) return;
    $('hudLevel').textContent = state.level.name;
    $('hudGoal').textContent = state.level.goal;
    $('hudScore').textContent = this.totalScore;
    if (state.levelId === 1) {
      $('hudParts').textContent = `${state.ballsLeft} balls · ${state.bombsLeft} bombs`;
    } else if (Number.isFinite(state.partsLeft)) {
      $('hudParts').textContent = `${state.partsLeft}`;
    } else {
      $('hudParts').textContent = '∞';
    }
    const unlimited = !Number.isFinite(state.partsLeft);
    this.toolbar.setBudget(state.levelId === 1 ? state.ballsLeft + state.bombsLeft : state.partsLeft, unlimited || state.levelId === 1);
  }

  // ---------- screenshot presets ----------

  _applyPreset() {
    const params = new URLSearchParams(window.location.search);
    const preset = params.get('preset');
    if (!preset) return;
    $('titleOverlay').classList.add('hidden');
    if (preset === 'tower') {
      this.startLevel(0);
      const tower = [
        ['beam', 330, 620, 0], ['beam', 630, 620, 0],
        ['crate', 300, 598, 0], ['crate', 660, 598, 0],
        ['beam', 480, 580, 0],
        ['crate', 430, 535, 0], ['crate', 530, 535, 0],
        ['beam', 480, 495, 0],
        ['crate', 440, 450, 0], ['crate', 520, 450, 0],
        ['beam', 480, 408, 0],
        ['crate', 450, 365, 0], ['crate', 510, 365, 0],
        ['beam', 480, 322, 0],
        ['plank', 480, 290, 0],
      ];
      for (const [key, x, y, angle] of tower) {
        const body = spawnPart(key, x, y, angle);
        this.world.addBody(body);
        this.placed.push({ body });
      }
      this.levelState.partsLeft = 0;
      const ball = spawnPart('ball', 700, 180, 0);
      Body.setVelocity(ball, { x: -3, y: 2 });
      this.world.addBody(ball);
      this.placed.push({ body: ball });
      this._refreshHud();
    } else if (preset === 'collapse') {
      this.startLevel(1);
      this.toolbar.selectPart('bomb');
      // One bomb fired from the cannon (shows the cannon in action), plus
      // two bombs dropped right onto the target stack so the blast lands.
      this._fireCannonAt(660, 340);
      const drop1 = spawnPart('bomb', 600, 170, 0);
      Body.setVelocity(drop1, { x: 2, y: 9 });
      this.world.addBody(drop1);
      this.placed.push({ body: drop1 });
      const drop2 = spawnPart('bomb', 720, 120, 0);
      Body.setVelocity(drop2, { x: -2, y: 9 });
      this.world.addBody(drop2);
      this.placed.push({ body: drop2 });
      const ball = spawnShot('ball', 300, 200, 14, 2);
      this.world.addBody(ball);
      this.placed.push({ body: ball });
      this._refreshHud();
    } else if (preset === 'win') {
      this.startLevel(0);
      const tower = [
        ['beam', 330, 620, 0], ['beam', 630, 620, 0],
        ['beam', 480, 585, 0], ['beam', 480, 540, 0],
        ['crate', 430, 500, 0], ['crate', 530, 500, 0],
        ['beam', 480, 462, 0], ['beam', 480, 420, 0],
        ['bar', 480, 380, 0], ['beam', 480, 340, 0],
        ['plank', 480, 300, 0],
        ['beam', 480, 210, 0], ['beam', 480, 168, 0],
      ];
      for (const [key, x, y, angle] of tower) {
        const body = spawnPart(key, x, y, angle);
        this.world.addBody(body);
        this.placed.push({ body });
      }
      this.levelState.partsLeft = 0;
      this._refreshHud();
      setTimeout(() => this._winLevel(), 600);
    } else if (preset === 'freebuild') {
      this.startLevel(2);
      const build = [
        ['beam', 300, 620, 0], ['beam', 660, 620, 0],
        ['crate', 320, 590, 0], ['crate', 640, 590, 0],
        ['beam', 480, 555, 0], ['plank', 380, 520, 0.2], ['plank', 580, 520, -0.2],
        ['bar', 480, 480, 0], ['ball', 480, 440, 0],
        ['balloon', 700, 420, 0], ['balloon', 260, 420, 0],
      ];
      for (const [key, x, y, angle] of build) {
        const body = spawnPart(key, x, y, angle);
        this.world.addBody(body);
        this.placed.push({ body });
      }
      // Tie a crate to a balloon with a rope, mid-lift.
      const balloon = this.world.playerBodies().find((b) => b.plugin.kind === 'balloon');
      const crate = this.world.playerBodies().find((b) => b.plugin.kind === 'crate');
      if (balloon && crate) {
        const rope = makeRope(balloon, { x: 0, y: 10 }, crate, { x: 0, y: -10 });
        this.world.addConstraint(rope);
        this.ropes.push(rope);
      }
      this._refreshHud();
    }
  }

  _fireCannonAt(x, y) {
    const state = this.levelState;
    if (!state || state.levelId !== 1) return;
    const c = state.cannon;
    const dx = x - c.x;
    const dy = y - c.y;
    const dist = Math.hypot(dx, dy) || 1;
    const shot = spawnShot('bomb', c.x, c.y - 10, (dx / dist) * 26, (dy / dist) * 26);
    this.world.addBody(shot);
    this.placed.push({ body: shot });
    state.bombsLeft = Math.max(0, state.bombsLeft - 1);
  }

  // ---------- main loop ----------

  _loop(t) {
    requestAnimationFrame((nt) => this._loop(nt));
    const dt = 1000 / 60;
    if (this.state === 'playing') {
      this.world.step(dt);
      this._checkTargets();
      // Decay the stress glow.
      for (const body of Composite.allBodies(this.world.world)) {
        if (body.plugin && body.plugin.hit) {
          body.plugin.hit = Math.max(0, body.plugin.hit - dt / 900);
        }
      }
      // Star touch needs a sustained touch, not a brush: win after 400 ms
      // of continuous contact, and forget the touch when contact breaks.
      if (this.levelState && this.levelState.star && this.state === 'playing') {
        const star = this.levelState.star;
        const touching = this.world.playerBodies().some((b) => {
          const dx = b.position.x - star.position.x;
          const dy = b.position.y - star.position.y;
          return Math.hypot(dx, dy) < 46 + (b.circleRadius || 30);
        });
        if (touching) {
          if (!this.starTouchSince) this.starTouchSince = Date.now();
          else if (Date.now() - this.starTouchSince > 400) this._winLevel();
        } else {
          this.starTouchSince = 0;
        }
      }
    }
    this.particles.update(dt / 1000);
    this.floatTexts.update(dt / 1000);

    const ctx = this.renderer.ctx;
    ctx.save();
    const shake = this.particles.shakeOffset();
    ctx.translate(shake.x, shake.y);
    this.renderer.draw({
      bodies: Composite.allBodies(this.world.world),
      ropes: this.ropes,
      starBody: this.levelState ? this.levelState.star : null,
      cannonPos: this.levelState && this.levelState.cannon ? this.levelState.cannon : null,
      aimPoint: this.state === 'playing' && this.currentTool() === 'cannon' ? this.aimPoint : null,
      tool: this.currentTool(),
      ghost: this.state === 'playing' ? this.ghost : null,
      gravityFlipped: this.world.gravityFlipped,
    });
    ctx.restore();
  }
}

new Tumbleworks();
