// render.js — all canvas drawing: workshop backdrop, textured parts, ropes,
// the ghost preview, stress glow, the star and the cannon. No images; every
// texture is drawn with canvas paths.

import { WORLD_W, WORLD_H, GROUND_Y } from './physics.js';

function starPath(ctx, x, y, rOuter, rInner, points = 5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
  }

  draw(state) {
    const ctx = this.ctx;
    this.time += 1 / 60;
    ctx.save();
    ctx.clearRect(0, 0, WORLD_W, WORLD_H);
    this._drawBackdrop(ctx, state);
    this._drawRopes(ctx, state);
    this._drawBodies(ctx, state);
    this._drawStar(ctx, state);
    this._drawCannon(ctx, state);
    this._drawGhost(ctx, state);
    ctx.restore();
  }

  _drawBackdrop(ctx, state) {
    // Warm plaster wall.
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, '#fbeecb');
    sky.addColorStop(0.55, '#f6dfae');
    sky.addColorStop(1, '#eec98f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Sun glow, top right.
    const glow = ctx.createRadialGradient(830, 90, 10, 830, 90, 260);
    glow.addColorStop(0, 'rgba(255, 214, 120, 0.55)');
    glow.addColorStop(1, 'rgba(255, 214, 120, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(560, -40, 400, 360);

    // Distant shelves on the wall.
    ctx.fillStyle = 'rgba(138, 90, 34, 0.16)';
    ctx.fillRect(40, 150, 150, 10);
    ctx.fillRect(60, 120, 34, 30);
    ctx.fillRect(110, 128, 26, 22);
    ctx.fillRect(760, 210, 150, 10);
    ctx.fillRect(780, 182, 30, 28);
    ctx.fillRect(830, 176, 40, 34);

    // Faint build grid.
    ctx.strokeStyle = 'rgba(138, 90, 34, 0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 40; x < WORLD_W; x += 40) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, GROUND_Y);
    }
    for (let y = 40; y < GROUND_Y; y += 40) {
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_W, y);
    }
    ctx.stroke();

    // Gravity direction hint.
    ctx.save();
    ctx.font = '700 12px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = 'rgba(90, 61, 30, 0.45)';
    ctx.textAlign = 'left';
    ctx.fillText(state.gravityFlipped ? 'GRAVITY: UP  (press F to flip back)' : 'GRAVITY: DOWN  (press F to flip)', 14, 24);
    ctx.restore();

    // The workbench: thick wooden floor with plank seams and a front edge.
    const bench = ctx.createLinearGradient(0, GROUND_Y, 0, WORLD_H);
    bench.addColorStop(0, '#a9763f');
    bench.addColorStop(1, '#7c4f22');
    ctx.fillStyle = bench;
    ctx.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
    ctx.strokeStyle = 'rgba(60, 35, 10, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(WORLD_W, GROUND_Y);
    for (let x = 120; x < WORLD_W; x += 120) {
      ctx.moveTo(x, GROUND_Y + 6);
      ctx.lineTo(x, WORLD_H);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 230, 180, 0.25)';
    ctx.fillRect(0, GROUND_Y, WORLD_W, 4);
  }

  _drawRopes(ctx, state) {
    for (const rope of state.ropes) {
      const a = rope.bodyA ? rope.bodyA.position : null;
      const b = rope.bodyB ? rope.bodyB.position : null;
      if (!a || !b) continue;
      const ax = a.x + (rope.pointA ? rope.pointA.x : 0);
      const ay = a.y + (rope.pointA ? rope.pointA.y : 0);
      const bx = b.x + (rope.pointB ? rope.pointB.x : 0);
      const by = b.y + (rope.pointB ? rope.pointB.y : 0);
      ctx.save();
      ctx.strokeStyle = '#e8d8a8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      const sag = Math.min(14, Math.hypot(bx - ax, by - ay) * 0.08);
      ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag, bx, by);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawBodies(ctx, state) {
    for (const body of state.bodies) {
      const p = body.plugin;
      if (!p) continue;
      if (p.kind === 'star') continue; // drawn separately, with glow
      ctx.save();
      ctx.translate(body.position.x, body.position.y);
      ctx.rotate(body.angle);
      this._drawPart(ctx, body, p);
      ctx.restore();
      // Stress glow: a body that just took a hit flashes warm red.
      if (p.hit && p.hit > 0.05) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.55, p.hit * 0.5);
        ctx.translate(body.position.x, body.position.y);
        ctx.rotate(body.angle);
        ctx.fillStyle = '#ff5a1f';
        this._partShape(ctx, body, p);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  _partShape(ctx, body, p) {
    if (p.kind === 'ball' || p.kind === 'balloon' || p.kind === 'bomb') {
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
    } else {
      roundRectPath(ctx, -p.w / 2, -p.h / 2, p.w, p.h, 4);
    }
  }

  _drawPart(ctx, body, p) {
    const hit = p.hit || 0;
    switch (p.kind) {
      case 'beam':
      case 'plank':
      case 'crate':
        this._drawWood(ctx, p, hit);
        break;
      case 'bar':
      case 'platform':
        this._drawMetal(ctx, p);
        break;
      case 'ball':
        this._drawBall(ctx, p);
        break;
      case 'balloon':
        this._drawBalloon(ctx, p);
        break;
      case 'bomb':
        this._drawBomb(ctx, p);
        break;
      case 'target':
        this._drawTarget(ctx, p);
        break;
      case 'ground':
      case 'wall':
      case 'ceiling':
        break;
      default:
        ctx.fillStyle = p.color;
        this._partShape(ctx, body, p);
        ctx.fill();
    }
    if (p.kind === 'crate' || p.kind === 'target') {
      // Cross planks on crates.
      ctx.save();
      ctx.strokeStyle = 'rgba(90, 55, 15, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-p.w / 2 + 4, -p.h / 2 + 4);
      ctx.lineTo(p.w / 2 - 4, p.h / 2 - 4);
      ctx.moveTo(p.w / 2 - 4, -p.h / 2 + 4);
      ctx.lineTo(-p.w / 2 + 4, p.h / 2 - 4);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawWood(ctx, p, hit) {
    ctx.fillStyle = p.color;
    this._partShape(ctx, { position: { x: 0, y: 0 } }, p);
    ctx.fill();
    // Wood grain: three wavy lines seeded per part.
    ctx.save();
    ctx.strokeStyle = 'rgba(90, 55, 15, 0.35)';
    ctx.lineWidth = 1.5;
    const w = p.w;
    const h = p.h;
    for (let i = 0; i < 3; i++) {
      const g = p.grain ? p.grain[i] : 0.5;
      const y = -h / 2 + (h * (i + 0.5)) / 3 + (g - 0.5) * 4;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 5, y);
      ctx.bezierCurveTo(-w / 6, y + (g - 0.5) * 6, w / 6, y - (g - 0.5) * 6, w / 2 - 5, y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = p.dark;
    ctx.lineWidth = 2;
    this._partShape(ctx, { position: { x: 0, y: 0 } }, p);
    ctx.stroke();
  }

  _drawMetal(ctx, p) {
    const grad = ctx.createLinearGradient(0, -p.h / 2, 0, p.h / 2);
    grad.addColorStop(0, '#9fb0c3');
    grad.addColorStop(0.5, p.color);
    grad.addColorStop(1, '#5d6f84');
    ctx.fillStyle = grad;
    this._partShape(ctx, { position: { x: 0, y: 0 } }, p);
    ctx.fill();
    ctx.strokeStyle = p.dark;
    ctx.lineWidth = 2;
    this._partShape(ctx, { position: { x: 0, y: 0 } }, p);
    ctx.stroke();
    // Rivets.
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    const n = Math.max(2, Math.floor(p.w / 40));
    for (let i = 0; i < n; i++) {
      const x = -p.w / 2 + 12 + (i * (p.w - 24)) / Math.max(1, n - 1);
      ctx.beginPath();
      ctx.arc(x, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawBall(ctx, p) {
    const grad = ctx.createRadialGradient(-p.r * 0.35, -p.r * 0.4, p.r * 0.1, 0, 0, p.r);
    grad.addColorStop(0, '#ff8a5c');
    grad.addColorStop(0.6, p.color);
    grad.addColorStop(1, p.dark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, p.r * 0.62, Math.PI * 1.15, Math.PI * 1.75);
    ctx.stroke();
  }

  _drawBalloon(ctx, p) {
    const grad = ctx.createRadialGradient(-p.r * 0.3, -p.r * 0.4, p.r * 0.1, 0, 0, p.r * 1.05);
    grad.addColorStop(0, '#ffb08a');
    grad.addColorStop(0.55, p.color);
    grad.addColorStop(1, '#d95f2b');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, p.r, 0, Math.PI * 2);
    ctx.fill();
    // Little knot at the bottom.
    ctx.fillStyle = p.dark;
    ctx.beginPath();
    ctx.moveTo(-5, p.r - 2);
    ctx.lineTo(5, p.r - 2);
    ctx.lineTo(0, p.r + 7);
    ctx.closePath();
    ctx.fill();
    // String.
    ctx.strokeStyle = 'rgba(90, 55, 15, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, p.r + 7);
    ctx.quadraticCurveTo(6, p.r + 18, -3, p.r + 30);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(-p.r * 0.35, -p.r * 0.4, p.r * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawBomb(ctx, p) {
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(0, 0, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#14161c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, p.r, 0, Math.PI * 2);
    ctx.stroke();
    // Fuse.
    ctx.strokeStyle = '#8a6b45';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -p.r + 2);
    ctx.quadraticCurveTo(8, -p.r - 8, 14, -p.r - 6);
    ctx.stroke();
    // Spark, flickering with time.
    const flicker = 0.6 + 0.4 * Math.sin(this.time * 17);
    ctx.fillStyle = `rgba(255, 209, 102, ${flicker})`;
    ctx.beginPath();
    ctx.arc(15, -p.r - 7, 4 + flicker * 2, 0, Math.PI * 2);
    ctx.fill();
    // Skull-ish highlight.
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(-6, -5, 3, 0, Math.PI * 2);
    ctx.arc(6, -5, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawTarget(ctx, p) {
    ctx.fillStyle = p.color;
    this._partShape(ctx, { position: { x: 0, y: 0 } }, p);
    ctx.fill();
    ctx.strokeStyle = p.dark;
    ctx.lineWidth = 2;
    this._partShape(ctx, { position: { x: 0, y: 0 } }, p);
    ctx.stroke();
    ctx.fillStyle = '#8a5a22';
    starPath(ctx, 0, 0, 11, 5);
    ctx.fill();
  }

  _drawStar(ctx, state) {
    const star = state.starBody;
    if (!star) return;
    const pulse = 1 + 0.08 * Math.sin(this.time * 3);
    const r = 46 * pulse;
    ctx.save();
    ctx.translate(star.position.x, star.position.y);
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, r + 26);
    glow.addColorStop(0, 'rgba(255, 209, 102, 0.75)');
    glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r + 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    starPath(ctx, 0, 0, r, r * 0.45);
    ctx.fill();
    ctx.strokeStyle = '#e0a100';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    starPath(ctx, -6, -8, 10, 4.5);
    ctx.fill();
    ctx.restore();
  }

  _drawCannon(ctx, state) {
    const cannon = state.cannonPos;
    if (!cannon) return;
    const aim = state.aimPoint;
    ctx.save();
    // Aim guide.
    if (aim && state.tool === 'cannon') {
      ctx.strokeStyle = 'rgba(90, 61, 30, 0.5)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(cannon.x, cannon.y);
      ctx.lineTo(aim.x, aim.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Cannon base and barrel.
    ctx.translate(cannon.x, cannon.y);
    const angle = aim
      ? Math.atan2(aim.y - cannon.y, aim.x - cannon.x)
      : -Math.PI / 4;
    ctx.rotate(angle);
    ctx.fillStyle = '#54657a';
    roundRectPath(ctx, 0, -13, 52, 26, 8);
    ctx.fill();
    ctx.strokeStyle = '#2e3948';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#7d8ea3';
    ctx.beginPath();
    ctx.arc(44, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.rotate(-angle);
    ctx.fillStyle = '#8a5a22';
    ctx.beginPath();
    ctx.arc(0, 8, 26, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#5a3d1e';
    ctx.fillRect(-30, 6, 60, 8);
    ctx.restore();
  }

  _drawGhost(ctx, state) {
    const ghost = state.ghost;
    if (!ghost || !ghost.visible) return;
    ctx.save();
    ctx.globalAlpha = ghost.valid ? 0.65 : 0.35;
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(ghost.angle);
    const p = ghost.part;
    ctx.fillStyle = ghost.valid ? p.color : '#d94f2b';
    if (p.kind === 'ball' || p.kind === 'balloon' || p.kind === 'bomb') {
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      roundRectPath(ctx, -p.w / 2, -p.h / 2, p.w, p.h, 4);
      ctx.fill();
    }
    ctx.strokeStyle = ghost.valid ? '#2e7d32' : '#b71c1c';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    if (p.kind === 'ball' || p.kind === 'balloon' || p.kind === 'bomb') {
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 4, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      roundRectPath(ctx, -p.w / 2 - 4, -p.h / 2 - 4, p.w + 8, p.h + 8, 6);
      ctx.stroke();
    }
    ctx.restore();
  }
}
