// toolbar.js — builds the build/spawn toolbar from the parts catalog and wires
// tool selection, actions and keyboard shortcuts. The game owns the state;
// this module only renders controls and reports clicks.

import { PARTS, PART_ORDER } from './parts.js';

export const TOOLS = {
  move: { key: 'move', name: 'Move', keyLabel: 'M', desc: 'Drag parts around.' },
  delete: { key: 'delete', name: 'Delete', keyLabel: 'D', desc: 'Click a part to remove it.' },
};

export const ACTIONS = [
  { key: 'undo', name: 'Undo', keyLabel: 'Ctrl+Z', desc: 'Take back the last placement.' },
  { key: 'flip', name: 'Flip gravity', keyLabel: 'F', desc: 'The whole world falls up.' },
  { key: 'pause', name: 'Pause / Play', keyLabel: 'Space', desc: 'Freeze the physics.' },
  { key: 'clear', name: 'Clear', keyLabel: 'C', desc: 'Remove everything you built.' },
];

export class Toolbar {
  constructor(root, callbacks) {
    this.root = root;
    this.cb = callbacks;
    this.selectedPart = 'beam';
    this.selectedTool = null; // null = placing the selected part
    this._buildPalette();
    this._buildTools();
    this._buildActions();
    this._buildGravity();
  }

  _swatchStyle(part) {
    if (part.kind === 'ball' || part.kind === 'balloon' || part.kind === 'bomb') {
      return `background:${part.color};border-radius:50%;width:22px;height:22px;`;
    }
    if (part.kind === 'rope') {
      return `background:repeating-linear-gradient(45deg, ${part.color} 0 4px, ${part.dark} 4px 8px);`;
    }
    return `background:${part.color};`;
  }

  _buildPalette() {
    const host = this.root.querySelector('#partPalette');
    for (const key of PART_ORDER) {
      const part = PARTS[key];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool-btn';
      btn.dataset.part = key;
      btn.innerHTML = `<span class="swatch" style="${this._swatchStyle(part)}"></span>${part.name}<span class="key">${part.keyLabel}</span>`;
      btn.title = part.desc;
      btn.addEventListener('click', () => this.selectPart(key));
      host.appendChild(btn);
    }
  }

  _buildTools() {
    const host = this.root.querySelector('#toolRow');
    for (const tool of Object.values(TOOLS)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool-btn';
      btn.dataset.tool = tool.key;
      btn.innerHTML = `${tool.name}<span class="key">${tool.keyLabel}</span>`;
      btn.title = tool.desc;
      btn.addEventListener('click', () => this.selectTool(tool.key));
      host.appendChild(btn);
    }
  }

  _buildActions() {
    const host = this.root.querySelector('#actionRow');
    for (const action of ACTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tool-btn';
      btn.dataset.action = action.key;
      btn.innerHTML = `${action.name}<span class="key">${action.keyLabel}</span>`;
      btn.title = action.desc;
      btn.addEventListener('click', () => this.cb.onAction(action.key));
      host.appendChild(btn);
    }
  }

  _buildGravity() {
    const host = this.root.querySelector('#gravityRow');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tool-btn full';
    btn.dataset.action = 'flip';
    btn.innerHTML = `Gravity: DOWN<span class="key">F to flip</span>`;
    btn.title = 'Flip the whole world upside down.';
    btn.addEventListener('click', () => this.cb.onAction('flip'));
    host.appendChild(btn);
    this.gravityButton = btn;
  }

  selectPart(key) {
    this.selectedPart = key;
    this.selectedTool = null;
    this._refresh();
    this.cb.onSelectPart(key);
  }

  selectTool(key) {
    this.selectedTool = this.selectedTool === key ? null : key;
    if (this.selectedTool) this.selectedPart = null;
    this._refresh();
    this.cb.onSelectTool(this.selectedTool);
  }

  /** Back to placing the current part after a one-off tool use. */
  backToPlacing() {
    this.selectedTool = null;
    if (!this.selectedPart) this.selectedPart = 'beam';
    this._refresh();
  }

  setGravityFlipped(flipped) {
    if (!this.gravityButton) return;
    this.gravityButton.innerHTML = flipped
      ? `Gravity: UP<span class="key">F to flip back</span>`
      : `Gravity: DOWN<span class="key">F to flip</span>`;
  }

  setPaused(paused) {
    const btn = this.root.querySelector('[data-action="pause"]');
    if (btn) btn.textContent = paused ? 'Play' : 'Pause / Play';
    const pauseBtn = this.root.querySelector('#btnPause');
    if (pauseBtn) pauseBtn.textContent = paused ? 'Play' : 'Pause';
  }

  /** Enable/disable part buttons by remaining budget. */
  setBudget(partsLeft, unlimited) {
    const host = this.root.querySelector('#partPalette');
    for (const btn of host.querySelectorAll('[data-part]')) {
      btn.disabled = !unlimited && partsLeft <= 0;
    }
  }

  setTip(text) {
    const tip = this.root.querySelector('#tipBox');
    if (tip) tip.textContent = text;
  }

  _refresh() {
    const host = this.root.querySelector('#partPalette');
    for (const btn of host.querySelectorAll('[data-part]')) {
      btn.classList.toggle('selected', btn.dataset.part === this.selectedPart);
    }
    const toolHost = this.root.querySelector('#toolRow');
    for (const btn of toolHost.querySelectorAll('[data-tool]')) {
      btn.classList.toggle('selected', btn.dataset.tool === this.selectedTool);
    }
    const tip = this.selectedTool === 'delete'
      ? 'Delete tool: click any part to remove it.'
      : this.selectedTool === 'move'
        ? 'Move tool: drag any part around.'
        : this.selectedPart
          ? `${PARTS[this.selectedPart].desc} Click the bench to place it. R rotates.`
          : 'Pick a part to place it.';
    this.setTip(tip);
  }
}
