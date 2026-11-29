// input.js — mouse and keyboard play: ghost placement, dragging bodies with a
// live constraint, delete, rope tying, cannon aiming and all shortcuts.

import { WORLD_W, WORLD_H, GROUND_Y } from './physics.js';

const M = window.Matter;
const { Body, Composite, Constraint } = M;

export class InputHandler {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.mouse = { x: WORLD_W / 2, y: 300, inside: false };
    this.ghostAngle = 0;
    this.snapGrid = false;
    this.dragConstraint = null;
    this.dragBody = null;
    this.ropeStart = null;
    this._bind();
  }

  _bind() {
    const c = this.canvas;
    c.addEventListener('pointermove', (e) => this._onMove(e));
    c.addEventListener('pointerdown', (e) => this._onDown(e));
    c.addEventListener('pointerup', (e) => this._onUp(e));
    c.addEventListener('pointerleave', () => {
      this.mouse.inside = false;
      this.game.setGhost(null);
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this._onKey(e));
    window.addEventListener('blur', () => this._endDrag());
  }

  toWorld(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * WORLD_W,
      y: ((e.clientY - rect.top) / rect.height) * WORLD_H,
    };
  }

  _onMove(e) {
    const p = this.toWorld(e);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    this.mouse.inside = true;
    this.game.onPointerMove(p);
    if (this.dragConstraint) {
      this.dragConstraint.pointA.x = p.x;
      this.dragConstraint.pointA.y = p.y;
    }
  }

  _onDown(e) {
    this.game.sounds.unlock();
    const p = this.toWorld(e);
    if (e.button === 2) {
      this.game.deleteAt(p.x, p.y);
      return;
    }
    if (e.button !== 0) return;
    this.game.onPointerDown(p);
    const tool = this.game.currentTool();
    if (tool === 'move' || tool === null) {
      // Drag a body the pointer grabbed (move tool, or empty-handed grab
      // while placing — only when the pointer is on a body, not on empty space).
      const body = this.game.world.bodyAt(p.x, p.y);
      if (body && body.plugin && body.plugin.player && !body.isStatic) {
        const c = Constraint.create({
          pointA: { x: p.x, y: p.y },
          bodyB: body,
          pointB: { x: 0, y: 0 },
          stiffness: 0.1,
          damping: 0.08,
          length: 0,
        });
        this.dragConstraint = c;
        this.dragBody = body;
        this.game.world.addConstraint(c);
        M.Sleeping.set(body, false);
      }
    }
  }

  _onUp(e) {
    if (e.button !== 0) return;
    this._endDrag();
  }

  _endDrag() {
    if (this.dragConstraint) {
      this.game.world.removeConstraint(this.dragConstraint);
      this.dragConstraint = null;
      this.dragBody = null;
    }
  }

  _onKey(e) {
    const game = this.game;
    if (e.key === ' ' && !e.repeat) {
      e.preventDefault();
      game.togglePause();
      return;
    }
    if (e.ctrlKey && (e.key === 'z' || e.key === 'Z')) {
      e.preventDefault();
      game.undo();
      return;
    }
    if (e.key === 'Escape') {
      this.ropeStart = null;
      game.cancelPlacement();
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      this.ghostAngle += e.shiftKey ? -Math.PI / 12 : Math.PI / 12;
      game.setGhostAngle(this.ghostAngle);
      return;
    }
    if (e.key === 'f' || e.key === 'F') {
      game.flipGravity();
      return;
    }
    if (e.key === 'g' || e.key === 'G') {
      this.snapGrid = !this.snapGrid;
      game.setTip(this.snapGrid ? 'Grid snap on — parts land on a 20px grid.' : 'Grid snap off.');
      return;
    }
    if (e.key === 'c' || e.key === 'C') {
      game.clearBuilt();
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      game.toolbar.selectTool('move');
      return;
    }
    if (e.key === 'd' || e.key === 'D') {
      game.toolbar.selectTool('delete');
      return;
    }
    const num = parseInt(e.key, 10);
    if (num >= 1 && num <= 8) {
      const key = ['beam', 'plank', 'bar', 'ball', 'crate', 'balloon', 'rope', 'bomb'][num - 1];
      if (key) game.toolbar.selectPart(key);
    }
  }

  snapped(x, y) {
    if (!this.snapGrid) return { x, y };
    return { x: Math.round(x / 20) * 20, y: Math.round(y / 20) * 20 };
  }
}
