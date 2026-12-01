// Tiny spreadsheet evaluator, built from the spec up (SPEC.md, version 1).
// Reads MAKEFUN_INPUT_DIR (default /input) / <id>/workbook.txt and writes
// MAKEFUN_OUTPUT_DIR (default /output) / <id>/values.txt.
// Node 22+ (type-strippable TypeScript, no build step).

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// ---------------------------------------------------------------- values
type Val =
  | { t: 'n'; v: number }
  | { t: 's'; v: string }
  | { t: 'b'; v: boolean }
  | { t: 'e'; v: string }
  | { t: 'z' }; // blank

const BLANK: Val = { t: 'z' };
const num = (v: number): Val => ({ t: 'n', v: v === 0 ? 0 : v });
const str = (v: string): Val => ({ t: 's', v });
const bool = (v: boolean): Val => ({ t: 'b', v });
const err = (v: string): Val => ({ t: 'e', v });

// ---------------------------------------------------------------- refs
const colNum = (letter: string): number => letter.charCodeAt(0) - 65; // A -> 0
const keyOf = (c: number, r: number): string => c + ',' + r;
const refOf = (c: number, r: number): string => String.fromCharCode(65 + c) + r;

// ---------------------------------------------------------------- AST
type Node =
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'bool'; v: boolean }
  | { k: 'name' } // a bare word, or a call to an unknown function: #NAME?
  | { k: 'ref'; c: number; r: number }
  | { k: 'range'; c1: number; r1: number; c2: number; r2: number }
  | { k: 'call'; name: string; args: Node[] }
  | { k: 'un'; op: string; a: Node }
  | { k: 'pct'; a: Node }
  | { k: 'bin'; op: string; l: Node; r: Node };

// ---------------------------------------------------------------- tokenizer
type Tok =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 'word'; v: string }
  | { t: 'op'; v: string };

function tokenize(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === ' ') { i++; continue; }
    if (ch >= '0' && ch <= '9') {
      let j = i;
      while (j < s.length && s[j] >= '0' && s[j] <= '9') j++;
      if (s[j] === '.') {
        j++;
        while (j < s.length && s[j] >= '0' && s[j] <= '9') j++;
      }
      out.push({ t: 'num', v: Number(s.slice(i, j)) });
      i = j;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      let v = '';
      while (j < s.length) {
        if (s[j] === '"') {
          if (s[j + 1] === '"') { v += '"'; j += 2; }
          else { j++; break; }
        } else { v += s[j]; j++; }
      }
      out.push({ t: 'str', v });
      i = j;
      continue;
    }
    if ((ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') || ch === '$') {
      let j = i;
      while (j < s.length && /[A-Za-z0-9$]/.test(s[j])) j++;
      out.push({ t: 'word', v: s.slice(i, j) });
      i = j;
      continue;
    }
    if (ch === '<' && s[i + 1] === '>') { out.push({ t: 'op', v: '<>' }); i += 2; continue; }
    if (ch === '<' && s[i + 1] === '=') { out.push({ t: 'op', v: '<=' }); i += 2; continue; }
    if (ch === '>' && s[i + 1] === '=') { out.push({ t: 'op', v: '>=' }); i += 2; continue; }
    if ('=<>+-*/^%(),:&'.includes(ch)) { out.push({ t: 'op', v: ch }); i++; continue; }
    throw new Error('bad char ' + ch);
  }
  return out;
}

// ---------------------------------------------------------------- parser
// precedence (loosest -> tightest): comparison, &, +-, */, ^ (left assoc),
// postfix %, prefix +/-, primary.
class Parser {
  toks: Tok[];
  pos = 0;
  constructor(toks: Tok[]) { this.toks = toks; }
  peek(): Tok | undefined { return this.toks[this.pos]; }
  next(): Tok | undefined { return this.toks[this.pos++]; }
  isOp(v: string): boolean {
    const t = this.peek();
    return !!t && t.t === 'op' && t.v === v;
  }
  eatOp(v: string): boolean {
    if (this.isOp(v)) { this.pos++; return true; }
    return false;
  }
  expectOp(v: string): void {
    if (!this.eatOp(v)) throw new Error('expected ' + v);
  }

  parse(): Node {
    const n = this.parseCmp();
    if (this.pos !== this.toks.length) throw new Error('trailing tokens');
    return n;
  }
  parseCmp(): Node {
    let l = this.parseConcat();
    for (;;) {
      const t = this.peek();
      if (t && t.t === 'op' && ['=', '<>', '<', '>', '<=', '>='].includes(t.v)) {
        this.pos++;
        const r = this.parseConcat();
        l = { k: 'bin', op: t.v, l, r };
      } else return l;
    }
  }
  parseConcat(): Node {
    let l = this.parseAdd();
    while (this.eatOp('&')) {
      const r = this.parseAdd();
      l = { k: 'bin', op: '&', l, r };
    }
    return l;
  }
  parseAdd(): Node {
    let l = this.parseMul();
    for (;;) {
      const t = this.peek();
      if (t && t.t === 'op' && (t.v === '+' || t.v === '-')) {
        this.pos++;
        const r = this.parseMul();
        l = { k: 'bin', op: t.v, l, r };
      } else return l;
    }
  }
  parseMul(): Node {
    let l = this.parsePow();
    for (;;) {
      const t = this.peek();
      if (t && t.t === 'op' && (t.v === '*' || t.v === '/')) {
        this.pos++;
        const r = this.parsePow();
        l = { k: 'bin', op: t.v, l, r };
      } else return l;
    }
  }
  parsePow(): Node {
    let l = this.parseSigned();
    while (this.eatOp('^')) {
      const r = this.parseSigned();
      l = { k: 'bin', op: '^', l, r };
    }
    return l;
  }
  parseSigned(): Node {
    const t = this.peek();
    if (t && t.t === 'op' && (t.v === '-' || t.v === '+')) {
      this.pos++;
      return { k: 'un', op: t.v, a: this.parseSigned() };
    }
    return this.parsePct();
  }
  parsePct(): Node {
    let e = this.parsePrimary();
    while (this.eatOp('%')) e = { k: 'pct', a: e };
    return e;
  }
  parseRefWord(w: string): { c: number; r: number } | null {
    const m = /^(\$?)([A-Z])(\$?)(\d+)$/.exec(w.toUpperCase());
    if (!m) return null;
    return { c: colNum(m[2]), r: Number(m[4]) };
  }
  parsePrimary(): Node {
    const t = this.next();
    if (!t) throw new Error('unexpected end');
    if (t.t === 'num') return { k: 'num', v: t.v };
    if (t.t === 'str') return { k: 'str', v: t.v };
    if (t.t === 'op' && t.v === '(') {
      const e = this.parseCmp();
      this.expectOp(')');
      return e;
    }
    if (t.t === 'word') {
      const w = t.v.toUpperCase();
      if (this.isOp('(')) {
        this.pos++;
        const args: Node[] = [];
        if (!this.isOp(')')) {
          for (;;) {
            args.push(this.parseCmp());
            if (this.eatOp(',')) continue;
            break;
          }
        }
        this.expectOp(')');
        return { k: 'call', name: w, args };
      }
      if (w === 'TRUE') return { k: 'bool', v: true };
      if (w === 'FALSE') return { k: 'bool', v: false };
      const ref = this.parseRefWord(t.v);
      if (ref) {
        if (this.isOp(':')) {
          this.pos++;
          const t2 = this.next();
          if (!t2 || t2.t !== 'word') throw new Error('bad range');
          const ref2 = this.parseRefWord(t2.v);
          if (!ref2) throw new Error('bad range');
          return {
            k: 'range',
            c1: Math.min(ref.c, ref2.c), r1: Math.min(ref.r, ref2.r),
            c2: Math.max(ref.c, ref2.c), r2: Math.max(ref.r, ref2.r),
          };
        }
        return { k: 'ref', c: ref.c, r: ref.r };
      }
      return { k: 'name' };
    }
    throw new Error('unexpected token');
  }
}

function parseFormula(text: string): Node {
  return new Parser(tokenize(text)).parse();
}

// ---------------------------------------------------------------- coercion
const NUM_TEXT_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?%?$/;

function toNumber(v: Val): Val {
  if (v.t === 'n') return v;
  if (v.t === 'b') return num(v.v ? 1 : 0);
  if (v.t === 'z') return num(0);
  if (v.t === 'e') return v;
  const s = v.v.replace(/^ +| +$/g, '');
  if (!NUM_TEXT_RE.test(s)) return err('#VALUE!');
  let n = Number(s.endsWith('%') ? s.slice(0, -1) : s);
  if (s.endsWith('%')) n /= 100;
  return num(n);
}

function toText(v: Val): Val {
  if (v.t === 's') return v;
  if (v.t === 'z') return str('');
  if (v.t === 'b') return str(v.v ? 'TRUE' : 'FALSE');
  if (v.t === 'e') return v;
  return str(String(Number(v.v.toPrecision(15))));
}

function toBoolean(v: Val): Val {
  if (v.t === 'b') return v;
  if (v.t === 'n') return bool(v.v !== 0);
  if (v.t === 'z') return bool(false);
  if (v.t === 'e') return v;
  const s = v.v.toLowerCase();
  if (s === 'true') return bool(true);
  if (s === 'false') return bool(false);
  return err('#VALUE!');
}

function toInt(v: Val): Val {
  const n = toNumber(v);
  if (n.t !== 'n') return n;
  return num(Math.trunc(n.v));
}

function rankOf(v: Val): number {
  return v.t === 'n' ? 0 : v.t === 's' ? 1 : 2; // number < text < boolean
}

function zeroOf(t: string): Val {
  return t === 'n' ? num(0) : t === 's' ? str('') : bool(false);
}

// Compare two non-error values; blanks take the other side's type.
function cmpVals(a: Val, b: Val): number {
  let x = a;
  let y = b;
  if (x.t === 'z' && y.t === 'z') return 0;
  if (x.t === 'z') x = zeroOf(y.t);
  if (y.t === 'z') y = zeroOf(x.t);
  const rx = rankOf(x);
  const ry = rankOf(y);
  if (rx !== ry) return rx < ry ? -1 : 1;
  if (x.t === 'n' && y.t === 'n') return x.v < y.v ? -1 : x.v > y.v ? 1 : 0;
  if (x.t === 's' && y.t === 's') {
    const xl = x.v.toLowerCase();
    const yl = y.v.toLowerCase();
    return xl < yl ? -1 : xl > yl ? 1 : 0;
  }
  if (x.t === 'b' && y.t === 'b') return x.v === y.v ? 0 : x.v ? 1 : -1;
  return 0;
}

// ---------------------------------------------------------------- dates
// Howard Hinnant's civil algorithms (proleptic Gregorian).
function daysFromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
function civilFromDays(z0: number): [number, number, number] {
  const z = z0 + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  let y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  return [y + (m <= 2 ? 1 : 0), m, d];
}
const D0 = daysFromCivil(1899, 12, 30); // serial = days since here + 1 (Excel's phantom 1900-02-29)

// ---------------------------------------------------------------- workbook
type Cell =
  | { kind: 'lit'; v: Val }
  | { kind: 'formula'; ast: Node };

interface WB {
  order: string[]; // formula cell refs in workbook order
  cells: Map<string, Cell>;
}

function parseCellContent(content: string): Cell {
  if (content.startsWith('=')) {
    let ast: Node;
    try {
      ast = parseFormula(content.slice(1));
    } catch {
      ast = { k: 'name' };
    }
    return { kind: 'formula', ast };
  }
  if (content.startsWith("'")) return { kind: 'lit', v: str(content.slice(1)) };
  if (content === 'TRUE') return { kind: 'lit', v: bool(true) };
  if (content === 'FALSE') return { kind: 'lit', v: bool(false) };
  if (/^-?\d+(\.\d+)?$/.test(content)) return { kind: 'lit', v: num(Number(content)) };
  return { kind: 'lit', v: str(content) };
}

function parseWorkbook(text: string): WB {
  const cells = new Map<string, Cell>();
  const order: string[] = [];
  for (const line of text.split('\n')) {
    if (line === '') continue;
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const ref = line.slice(0, tab);
    const content = line.slice(tab + 1);
    cells.set(ref, parseCellContent(content));
    if (content.startsWith('=')) order.push(ref);
  }
  return { order, cells };
}

function refKey(ref: string): string {
  const m = /^([A-Z])(\d+)$/.exec(ref);
  if (!m) return ref;
  return keyOf(colNum(m[1]), Number(m[2]));
}

// Collect every cell a formula names (any ref/range, any argument).
function collectRefs(n: Node, out: Set<string>): void {
  switch (n.k) {
    case 'ref':
      out.add(keyOf(n.c, n.r));
      break;
    case 'range':
      for (let r = n.r1; r <= n.r2; r++)
        for (let c = n.c1; c <= n.c2; c++) out.add(keyOf(c, r));
      break;
    case 'call':
      for (const a of n.args) collectRefs(a, out);
      break;
    case 'un':
    case 'pct':
      collectRefs(n.a, out);
      break;
    case 'bin':
      collectRefs(n.l, out);
      collectRefs(n.r, out);
      break;
    default:
      break;
  }
}

// ---------------------------------------------------------------- evaluator
class Evaluator {
  cells: Map<string, Cell>;
  onCycle = new Set<string>();
  memo = new Map<string, Val>();

  constructor(wb: WB) {
    this.cells = wb.cells;
    // Reference graph: formula cell -> formula cells it names.
    const formulaKeys: string[] = [];
    const edges = new Map<string, Set<string>>();
    for (const [ref, cell] of wb.cells) {
      if (cell.kind !== 'formula') continue;
      const k = refKey(ref);
      formulaKeys.push(k);
      const named = new Set<string>();
      collectRefs(cell.ast, named);
      const targets = new Set<string>();
      for (const t of named) {
        const c = this.cells.get(refOf(Number(t.split(',')[0]), Number(t.split(',')[1])));
        if (c && c.kind === 'formula') targets.add(t);
      }
      edges.set(k, targets);
    }
    // A cell is on a cycle iff it can reach itself.
    for (const f of formulaKeys) {
      const seen = new Set<string>();
      const stack = [...(edges.get(f) ?? [])];
      let cyc = false;
      while (stack.length > 0) {
        const x = stack.pop()!;
        if (x === f) { cyc = true; break; }
        if (seen.has(x)) continue;
        seen.add(x);
        for (const y of edges.get(x) ?? []) stack.push(y);
      }
      if (cyc) this.onCycle.add(f);
    }
  }

  cellValue(c: number, r: number): Val {
    const cell = this.cells.get(refOf(c, r));
    if (!cell) return BLANK;
    if (cell.kind === 'lit') return cell.v;
    const k = keyOf(c, r);
    if (this.onCycle.has(k)) return err('#CIRC!');
    const m = this.memo.get(k);
    if (m !== undefined) return m;
    const v = this.evalNode(cell.ast);
    this.memo.set(k, v);
    return v;
  }

  // Cells of a ref/range node, row-major; null when the node is not a reference.
  refCells(n: Node): Val[] | null {
    if (n.k === 'ref') return [this.cellValue(n.c, n.r)];
    if (n.k === 'range') {
      const out: Val[] = [];
      for (let r = n.r1; r <= n.r2; r++)
        for (let c = n.c1; c <= n.c2; c++) out.push(this.cellValue(c, r));
      return out;
    }
    return null;
  }

  evalNode(n: Node): Val {
    switch (n.k) {
      case 'num': return num(n.v);
      case 'str': return str(n.v);
      case 'bool': return bool(n.v);
      case 'name': return err('#NAME?');
      case 'ref': return this.cellValue(n.c, n.r);
      case 'range': return err('#VALUE!');
      case 'pct': {
        const v = toNumber(this.evalNode(n.a));
        if (v.t !== 'n') return v;
        const out = v.v / 100;
        if (!Number.isFinite(out)) return err('#NUM!');
        return num(out);
      }
      case 'un': {
        const v = this.evalNode(n.a);
        if (n.op === '+') return v;
        const nv = toNumber(v);
        if (nv.t !== 'n') return nv;
        const out = -nv.v;
        if (!Number.isFinite(out)) return err('#NUM!');
        return num(out);
      }
      case 'bin': return this.evalBin(n);
      case 'call': return this.evalCall(n);
    }
  }

  evalBin(n: { k: 'bin'; op: string; l: Node; r: Node }): Val {
    const l = this.evalNode(n.l);
    if (l.t === 'e') return l;
    const r = this.evalNode(n.r);
    if (r.t === 'e') return r;
    if (n.op === '&') {
      const lt = toText(l);
      if (lt.t !== 's') return lt;
      const rt = toText(r);
      if (rt.t !== 's') return rt;
      return str(lt.v + rt.v);
    }
    if (n.op === '=' || n.op === '<>' || n.op === '<' || n.op === '>' || n.op === '<=' || n.op === '>=') {
      const c = cmpVals(l, r);
      switch (n.op) {
        case '=': return bool(c === 0);
        case '<>': return bool(c !== 0);
        case '<': return bool(c < 0);
        case '>': return bool(c > 0);
        case '<=': return bool(c <= 0);
        default: return bool(c >= 0);
      }
    }
    const ln = toNumber(l);
    if (ln.t !== 'n') return ln;
    const rn = toNumber(r);
    if (rn.t !== 'n') return rn;
    let out: number;
    switch (n.op) {
      case '+': out = ln.v + rn.v; break;
      case '-': out = ln.v - rn.v; break;
      case '*': out = ln.v * rn.v; break;
      case '/':
        if (rn.v === 0) return err('#DIV/0!');
        out = ln.v / rn.v;
        break;
      case '^':
        if (ln.v === 0 && rn.v === 0) return err('#NUM!');
        if (ln.v === 0 && rn.v < 0) return err('#DIV/0!');
        out = Math.pow(ln.v, rn.v);
        if (Number.isNaN(out)) return err('#NUM!');
        break;
      default: return err('#VALUE!');
    }
    if (!Number.isFinite(out)) return err('#NUM!');
    return num(out);
  }

  // The lookup of a value in a list of cells (row-major) by type.
  // Returns the 0-based index found, or null.
  lookup(value: Val, cells: Val[], type: number): number | null {
    let cand: number | null = null;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (c.t === 'z' || c.t === 'e') continue;
      if (rankOf(c) !== rankOf(value)) continue;
      const cmp = cmpVals(c, value);
      if (type === 0) {
        if (cmp === 0) return i;
      } else if (type === 1) {
        if (cmp > 0) break;
        cand = i;
      } else {
        if (cmp < 0) break;
        cand = i;
      }
    }
    return cand;
  }

  rangeDims(n: { k: 'range'; c1: number; r1: number; c2: number; r2: number } | { k: 'ref'; c: number; r: number }): { minC: number; minR: number; w: number; h: number } {
    if (n.k === 'ref') return { minC: n.c, minR: n.r, w: 1, h: 1 };
    return { minC: n.c1, minR: n.r1, w: n.c2 - n.c1 + 1, h: n.r2 - n.r1 + 1 };
  }

  evalCall(n: { k: 'call'; name: string; args: Node[] }): Val {
    const name = n.name;
    const args = n.args;
    switch (name) {
      case 'SUM':
      case 'AVERAGE':
      case 'MIN':
      case 'MAX': {
        if (args.length < 1) return err('#VALUE!');
        const vals: number[] = [];
        for (const a of args) {
          const cells = this.refCells(a);
          if (cells) {
            for (const c of cells) {
              if (c.t === 'e') return c;
              if (c.t === 'n') vals.push(c.v);
            }
          } else {
            const v = this.evalNode(a);
            if (v.t === 'e') return v;
            const nv = toNumber(v);
            if (nv.t !== 'n') return nv;
            vals.push(nv.v);
          }
        }
        let s = 0;
        for (const x of vals) s += x;
        if (name === 'SUM') {
          if (!Number.isFinite(s)) return err('#NUM!');
          return num(s);
        }
        if (name === 'AVERAGE') {
          if (vals.length === 0) return err('#DIV/0!');
          if (!Number.isFinite(s)) return err('#NUM!');
          const r = s / vals.length;
          if (!Number.isFinite(r)) return err('#NUM!');
          return num(r);
        }
        if (vals.length === 0) return num(0);
        return num(name === 'MIN' ? Math.min(...vals) : Math.max(...vals));
      }
      case 'COUNT': {
        if (args.length < 1) return err('#VALUE!');
        let c = 0;
        for (const a of args) {
          const cells = this.refCells(a);
          if (cells) {
            for (const cell of cells) if (cell.t === 'n') c++;
          } else {
            const v = this.evalNode(a);
            if (v.t === 'n' || v.t === 'b') c++;
            else if (v.t === 's') {
              const nv = toNumber(v);
              if (nv.t === 'n') c++;
            }
          }
        }
        return num(c);
      }
      case 'IF': {
        if (args.length < 2 || args.length > 3) return err('#VALUE!');
        const cond = this.evalNode(args[0]);
        if (cond.t === 'e') return cond;
        const b = toBoolean(cond);
        if (b.t !== 'b') return b;
        if (b.v) return this.evalNode(args[1]);
        return args.length === 3 ? this.evalNode(args[2]) : bool(false);
      }
      case 'VLOOKUP': {
        if (args.length < 3 || args.length > 4) return err('#VALUE!');
        const v = this.evalNode(args[0]);
        if (v.t === 'e') return v;
        if (v.t === 'z') return err('#N/A');
        const table = args[1];
        if (table.k !== 'ref' && table.k !== 'range') return err('#VALUE!');
        const colV = this.evalNode(args[2]);
        if (colV.t === 'e') return colV;
        const colN = toInt(colV);
        if (colN.t !== 'n') return colN;
        let approx = true;
        if (args.length === 4) {
          const a = this.evalNode(args[3]);
          if (a.t === 'e') return a;
          const ab = toBoolean(a);
          if (ab.t !== 'b') return ab;
          approx = ab.v;
        }
        if (colN.v < 1) return err('#VALUE!');
        const { minC, minR, w, h } = this.rangeDims(table);
        if (colN.v > w) return err('#REF!');
        const firstCol: Val[] = [];
        for (let i = 0; i < h; i++) firstCol.push(this.cellValue(minC, minR + i));
        const pos = this.lookup(v, firstCol, approx ? 1 : 0);
        if (pos === null) return err('#N/A');
        return this.cellValue(minC + colN.v - 1, minR + pos);
      }
      case 'INDEX': {
        if (args.length < 2 || args.length > 3) return err('#VALUE!');
        const rng = args[0];
        if (rng.k !== 'ref' && rng.k !== 'range') return err('#VALUE!');
        const rowV = this.evalNode(args[1]);
        if (rowV.t === 'e') return rowV;
        const rowN = toInt(rowV);
        if (rowN.t !== 'n') return rowN;
        let rowI = rowN.v;
        let colI = 1;
        const { minC, minR, w, h } = this.rangeDims(rng);
        if (args.length === 2) {
          if (h === 1 && w > 1) { colI = rowI; rowI = 1; }
        } else {
          const colV = this.evalNode(args[2]);
          if (colV.t === 'e') return colV;
          const colN = toInt(colV);
          if (colN.t !== 'n') return colN;
          colI = colN.v;
        }
        if (rowI < 1 || colI < 1) return err('#VALUE!');
        if (rowI > h || colI > w) return err('#REF!');
        return this.cellValue(minC + colI - 1, minR + rowI - 1);
      }
      case 'MATCH': {
        if (args.length < 2 || args.length > 3) return err('#VALUE!');
        const v = this.evalNode(args[0]);
        if (v.t === 'e') return v;
        if (v.t === 'z') return err('#N/A');
        const rng = args[1];
        if (rng.k !== 'ref' && rng.k !== 'range') return err('#VALUE!');
        let type = 1;
        if (args.length === 3) {
          const t = this.evalNode(args[2]);
          if (t.t === 'e') return t;
          const tn = toInt(t);
          if (tn.t !== 'n') return tn;
          type = tn.v > 0 ? 1 : tn.v < 0 ? -1 : 0;
        }
        const { w, h } = this.rangeDims(rng);
        if (h > 1 && w > 1) return err('#N/A');
        const cells = this.refCells(rng)!;
        const pos = this.lookup(v, cells, type);
        if (pos === null) return err('#N/A');
        return num(pos + 1);
      }
      case 'CONCAT': {
        if (args.length < 1) return err('#VALUE!');
        let out = '';
        for (const a of args) {
          const cells = this.refCells(a);
          if (cells) {
            for (const c of cells) {
              if (c.t === 'e') return c;
              const t = toText(c);
              if (t.t !== 's') return t;
              out += t.v;
            }
          } else {
            const v = this.evalNode(a);
            if (v.t === 'e') return v;
            const t = toText(v);
            if (t.t !== 's') return t;
            out += t.v;
          }
        }
        return str(out);
      }
      case 'LEFT':
      case 'RIGHT': {
        if (args.length < 1 || args.length > 2) return err('#VALUE!');
        const t = this.evalNode(args[0]);
        if (t.t === 'e') return t;
        const tx = toText(t);
        if (tx.t !== 's') return tx;
        let n = 1;
        if (args.length === 2) {
          const nv = this.evalNode(args[1]);
          if (nv.t === 'e') return nv;
          const nn = toInt(nv);
          if (nn.t !== 'n') return nn;
          n = nn.v;
        }
        if (n < 0) return err('#VALUE!');
        if (name === 'LEFT') return str(tx.v.slice(0, n));
        return str(n === 0 ? '' : tx.v.slice(-n));
      }
      case 'LEN': {
        if (args.length !== 1) return err('#VALUE!');
        const t = this.evalNode(args[0]);
        if (t.t === 'e') return t;
        const tx = toText(t);
        if (tx.t !== 's') return tx;
        return num(tx.v.length);
      }
      case 'DATE': {
        if (args.length !== 3) return err('#VALUE!');
        const ints: number[] = [];
        for (const a of args) {
          const v = this.evalNode(a);
          if (v.t === 'e') return v;
          const iv = toInt(v);
          if (iv.t !== 'n') return iv;
          ints.push(iv.v);
        }
        const [y, m, d] = ints;
        if (y < 1900 || y > 9999) return err('#NUM!');
        const y2 = y + Math.floor((m - 1) / 12);
        const m2 = ((m - 1) % 12 + 12) % 12 + 1;
        const serial = daysFromCivil(y2, m2, 1) - D0 + (d - 1);
        if (serial < 61 || serial > 2958465) return err('#NUM!');
        return num(serial);
      }
      case 'YEAR':
      case 'MONTH':
      case 'DAY': {
        if (args.length !== 1) return err('#VALUE!');
        const v = this.evalNode(args[0]);
        if (v.t === 'e') return v;
        const nv = toNumber(v);
        if (nv.t !== 'n') return nv;
        const s = Math.floor(nv.v);
        if (s < 61 || s > 2958465) return err('#NUM!');
        const [y, m, d] = civilFromDays(D0 + s);
        return num(name === 'YEAR' ? y : name === 'MONTH' ? m : d);
      }
      default:
        return err('#NAME?');
    }
  }
}

// ---------------------------------------------------------------- output
function formatValue(v: Val): string {
  switch (v.t) {
    case 'n': return String(v.v);
    case 's': return JSON.stringify(v.v);
    case 'b': return v.v ? 'TRUE' : 'FALSE';
    case 'e': return v.v;
    case 'z': return '0';
  }
}

function evaluateWorkbook(text: string): string {
  const wb = parseWorkbook(text);
  const ev = new Evaluator(wb);
  const lines: string[] = [];
  for (const ref of wb.order) {
    const m = /^([A-Z])(\d+)$/.exec(ref);
    if (!m) continue;
    const v = ev.cellValue(colNum(m[1]), Number(m[2]));
    lines.push(ref + '\t' + formatValue(v));
  }
  return lines.map((l) => l + '\n').join('');
}

// ---------------------------------------------------------------- main
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const text = readFileSync(join(I, id, 'workbook.txt'), 'utf8');
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'values.txt'), evaluateWorkbook(text));
}
