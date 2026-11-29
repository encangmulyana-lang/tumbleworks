// effects.js — dust, wood chips, confetti, sparks, screen shake and floating
// score text. Pure canvas drawing; no assets.

export class ParticleField {
  constructor() {
    this.particles = [];
    this.shake = 0;
  }

  burst(x, y, count, opts = {}) {
    const colors = opts.colors || ['#d8b98a', '#c9a06a', '#a87c4a'];
    const speed = opts.speed || 140;
    const size = opts.size || 5;
    const life = opts.life || 0.7;
    const gravity = opts.gravity === undefined ? 500 : opts.gravity;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - speed * 0.25,
        size: size * (0.5 + Math.random()),
        life: life * (0.6 + Math.random() * 0.6),
        age: 0,
        color: colors[(Math.random() * colors.length) | 0],
        spin: (Math.random() - 0.5) * 10,
        angle: Math.random() * Math.PI,
        shape: opts.shape || 'dot',
        gravity,
      });
    }
  }

  dust(x, y, strength) {
    this.burst(x, y, Math.round(4 + strength * 10), {
      colors: ['#d8c49a', '#cbb184', '#b89a6e'],
      speed: 60 + strength * 90,
      size: 4,
      life: 0.8,
      gravity: 120,
    });
  }

  chips(x, y, count) {
    this.burst(x, y, count, {
      colors: ['#b07a45', '#8a5a22', '#d9a05f'],
      speed: 200,
      size: 4,
      life: 0.9,
      shape: 'chip',
    });
  }

  sparks(x, y, count) {
    this.burst(x, y, count, {
      colors: ['#ffd166', '#ff9f1c', '#fff3b0'],
      speed: 320,
      size: 3,
      life: 0.35,
      gravity: 200,
      shape: 'spark',
    });
  }

  confetti(x, y, count) {
    this.burst(x, y, count, {
      colors: ['#ef8354', '#ffd166', '#4cc9f0', '#80ed99', '#f72585'],
      speed: 260,
      size: 6,
      life: 1.6,
      gravity: 260,
      shape: 'chip',
    });
  }

  addShake(amount) {
    this.shake = Math.min(18, this.shake + amount);
  }

  update(dt) {
    this.shake = Math.max(0, this.shake - dt * 26);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.vx *= 1 - 0.6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
    }
  }

  draw(ctx) {
    for (const p of this.particles) {
      const alpha = 1 - p.age / p.life;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      if (p.shape === 'chip') {
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      } else if (p.shape === 'spark') {
        ctx.fillRect(-p.size, -1, p.size * 2, 2);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  shakeOffset() {
    if (this.shake <= 0.1) return { x: 0, y: 0 };
    const s = this.shake;
    return {
      x: (Math.random() - 0.5) * s,
      y: (Math.random() - 0.5) * s,
    };
  }
}

// Floating "+100" style score popups.
export class FloatTexts {
  constructor() {
    this.items = [];
  }

  add(x, y, text, color = '#d95f2b') {
    this.items.push({ x, y, text, color, age: 0, life: 1.2 });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const t = this.items[i];
      t.age += dt;
      t.y -= 42 * dt;
      if (t.age >= t.life) this.items.splice(i, 1);
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '900 22px "Trebuchet MS", Verdana, sans-serif';
    for (const t of this.items) {
      const alpha = 1 - t.age / t.life;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,243,221,0.9)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }
}
