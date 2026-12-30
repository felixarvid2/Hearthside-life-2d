import { inkPattern, pigment } from '../../life/square/ink';

// A stroke, fill, resize or imported swatch forms a single undo step.
export class PatternBoard {
  cells: string[];
  undoStack: string[] = [];
  redoStack: string[] = [];
  brush = '1';
  mirror = false;
  fill = false;
  private colour = '1';
  private previous = -1;
  constructor(pattern = '') {
    this.cells = (inkPattern.test(pattern) ? pattern : '0'.repeat(256)).split('');
  }
  get n() {
    return Math.sqrt(this.cells.length);
  }
  get pattern() {
    return this.cells.join('');
  }
  private checkpoint() {
    const before = this.pattern;
    if (before !== this.undoStack.at(-1)) this.undoStack.push(before);
    if (this.undoStack.length > 80) this.undoStack.shift();
    this.redoStack.length = 0;
  }
  replace(pattern: string) {
    if (inkPattern.test(pattern) && this.pattern !== pattern) {
      this.checkpoint();
      this.cells = pattern.split('');
    }
  }
  rollback(redo = false) {
    const from = redo ? this.redoStack : this.undoStack,
      to = redo ? this.undoStack : this.redoStack;
    const target = from.pop();
    if (target) {
      to.push(this.pattern);
      this.cells = target.split('');
    }
  }
  resize(n: number) {
    const m = this.n;
    if (m === n || ![8, 16, 24, 32].includes(n)) return;
    const bits = [];
    for (let i = 0; i < n * n; i++) {
      const a = i % n,
        b = Math.floor(i / n);
      let best = '0',
        count = 0;
      const hist: Record<string, number> = {};
      for (let y = Math.floor((b * m) / n); y < Math.ceil(((b + 1) * m) / n); y++)
        for (let x = Math.floor((a * m) / n); x < Math.ceil(((a + 1) * m) / n); x++) {
          const c = this.cells[y * m + x];
          hist[c] = (hist[c] || 0) + 1;
          if (c !== '0' && hist[c] > count) {
            best = c;
            count = hist[c];
          }
        }
      bits.push(best);
    }
    this.replace(bits.join(''));
  }
  rotate() {
    const n = this.n;
    this.replace(this.cells.map((_, i) => this.cells[(n - 1 - (i % n)) * n + Math.floor(i / n)]).join(''));
  }
  reflect(i: number) {
    return i - 2 * (i % this.n) + this.n - 1;
  }
  private bucket(i: number) {
    const n = this.n,
      old = this.cells[i],
      todo = [i];
    if (old === this.colour) return;
    while (todo.length) {
      const k = todo.pop()!;
      if (this.cells[k] !== old) continue;
      this.cells[k] = this.colour;
      if (k % n > 0) todo.push(k - 1);
      if (k % n < n - 1) todo.push(k + 1);
      if (k >= n) todo.push(k - n);
      if (k + n < this.cells.length) todo.push(k + n);
    }
  }
  begin(i: number) {
    if (!this.cells[i]) return;
    this.checkpoint();
    this.colour = this.cells[i] === this.brush ? '0' : this.brush;
    this.previous = i;
    if (this.fill) {
      this.bucket(i);
      if (this.mirror) this.bucket(this.reflect(i));
    } else this.extend(i);
  }
  extend(i: number) {
    if (this.fill || this.previous === -1 || !this.cells[i]) return;
    const n = this.n,
      k = this.previous,
      x = k % n,
      y = Math.floor(k / n),
      dx = (i % n) - x,
      dy = Math.floor(i / n) - y;
    const steps = Math.max(1, Math.abs(dx), Math.abs(dy));
    for (let j = 0; j <= steps; j++) {
      const p = Math.round(y + (dy * j) / steps) * n + Math.round(x + (dx * j) / steps);
      this.cells[p] = this.colour;
      if (this.mirror) this.cells[this.reflect(p)] = this.colour;
    }
    this.previous = i;
  }
  stop() {
    this.previous = -1;
  }
}
export function designCanvas(pattern: string) {
  const n = Math.sqrt(pattern.length);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  for (let i = 0; i < pattern.length; i++) {
    const color = pigment[parseInt(pattern[i], 16)];
    if (color) {
      g.fillStyle = color;
      g.fillRect(i % n, Math.floor(i / n), 1, 1);
    }
  }
  return c;
}

const cut = (rows: string[]) => rows.map((a) => a.replace(/\./g, '0')).join('');
export const sampler = [
  cut(['...11...', '..1ef1..', '..1de1..', '11deed11', '1dee9de1', '.1dee11.', '..1e1...', '...1....']),
  cut(['........', '..44.44.', '.4554554', '.4595554', '..45554.', '...454..', '....4...', '........']),
  cut(['..88....', '.897....', '897.....', '877....8', '887...89', '.888888.', '..7887..', '........']),
  cut(['...66...', '..6556..', '.656656.', '..6446..', '...b....', 'bb.b..bb', '.babaab.', '...b....']),
  cut(['...8....', '..898...', '..898...', '8899988.', '..898...', '..898...', '...8....', '........']),
];
