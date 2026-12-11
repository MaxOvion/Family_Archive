import type { Person } from '../types';

/**
 * Простой layout-движок семейного древа.
 *
 * Алгоритм (4 шага):
 * 1. Поколения — BFS: родители на −1, дети на +1, супруги на том же уровне.
 * 2. Размещение — сортируем по поколению и дате рождения.
 *    Супруги ставим рядом: если A spouse_id = B и B ещё не размещён — ставим B сразу за A.
 * 3. Координаты — x = индекс в поколении × (cardW + hGap), y = поколение × (cardH + vGap).
 * 4. Связи — супруги: горизонтальная линия; родители→дети: ступенчатая.
 */

export const DEFAULT_CARD_W = 178;
export const DEFAULT_CARD_H = 116;

export interface TreeLayoutOptions {
  cardW?: number;
  cardH?: number;
  hGap?: number;
  vGap?: number;
  spouseGap?: number;
  focusId?: number | null;
}

export interface LayoutNode {
  id: number;
  person: Person;
  x: number;
  y: number;
  w: number;
  h: number;
  generation: number;
  blockKey: string;
}

export type LinkKind = 'spouse' | 'descent' | 'extra' | 'step';

export interface LayoutLink {
  id: string;
  d: string;
  kind: LinkKind;
  from: number;
  to: number;
}

export interface GenerationLabel {
  generation: number;
  y: number;
  labelKey: string | null;
}

export interface TreeLayout {
  nodes: LayoutNode[];
  links: LayoutLink[];
  labels: GenerationLabel[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  width: number;
  height: number;
  nodeById: Map<number, LayoutNode>;
}

const ids = (v: unknown): number[] =>
  (Array.isArray(v) ? v.filter((x) => typeof x === 'number') : []);
const time = (iso?: string | null): number => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? 0 : t;
};

const GEN_KEYS: Record<number, string> = {
  [-3]: 'tree.genM3',
  [-2]: 'tree.genM2',
  [-1]: 'tree.genM1',
  [0]: 'tree.gen0',
  [1]: 'tree.gen1',
  [2]: 'tree.gen2',
  [3]: 'tree.genP3',
};

export const genLabelKey = (rel: number): string => GEN_KEYS[rel] ?? '';

/* ============================ Главный экспорт ============================ */

export function buildLayout(
  persons: Person[],
  options: TreeLayoutOptions = {},
): TreeLayout {
  const cardW = options.cardW ?? DEFAULT_CARD_W;
  const cardH = options.cardH ?? DEFAULT_CARD_H;
  const hGap = options.hGap ?? 48;
  const vGap = options.vGap ?? 96;
  const spouseGap = options.spouseGap ?? 30;

  const list = persons.filter((p) => p && typeof p.id === 'number');
  const byId = new Map<number, Person>(list.map((p) => [p.id, p]));

  // Получить биологических родителей, которые есть в базе.
  const parentsOf = (p: Person): number[] =>
    [...new Set(ids(p.parent_ids))].filter((id) => id !== p.id && byId.has(id));

  // Супруг — двусторонняя или односторонняя ссылка.
  const spouseOf = (p: Person): number | null => {
    const s = p.spouse_id;
    if (typeof s !== 'number' || s === p.id || !byId.has(s)) return null;
    return s;
  };

  // childrenMap: родитель → [список детей].
  const childrenMap = new Map<number, number[]>();
  for (const p of list) {
    for (const pid of parentsOf(p)) {
      const arr = childrenMap.get(pid) ?? [];
      arr.push(p.id);
      childrenMap.set(pid, arr);
    }
  }

  // === Шаг 1: поколения через BFS ===
  const generation = new Map<number, number>();

  // Запускаем BFS от фокуса (если есть) или от первого человека.
  const focusId =
    typeof options.focusId === 'number' && byId.has(options.focusId)
      ? options.focusId
      : null;

  const seeds = [...list].sort((a, b) => {
    const af = a.id === focusId ? 0 : 1;
    const bf = b.id === focusId ? 0 : 1;
    if (af !== bf) return af - bf;
    return time(a.birth_date) - time(b.birth_date);
  });

  for (const seed of seeds) {
    if (generation.has(seed.id)) continue;
    const touched: number[] = [seed.id];
    generation.set(seed.id, 0);

    for (let head = 0; head < touched.length; head++) {
      const id = touched[head];
      const p = byId.get(id)!;
      const g = generation.get(id)!;

      for (const pid of parentsOf(p)) {
        if (!generation.has(pid)) {
          generation.set(pid, g - 1);
          touched.push(pid);
        }
      }
      for (const cid of childrenMap.get(id) ?? []) {
        if (!generation.has(cid)) {
          generation.set(cid, g + 1);
          touched.push(cid);
        }
      }
      const sp = spouseOf(p);
      if (sp != null && !generation.has(sp)) {
        generation.set(sp, g);
        touched.push(sp);
      }
    }

    // Поднимаем минимальное поколение каждого компонента к 0.
    let min = 0;
    for (const id of touched) min = Math.min(min, generation.get(id)!);
    if (min !== 0) for (const id of touched) generation.set(id, generation.get(id)! - min);
  }

  // === Шаг 2: размещение ===
  // Порядок внутри поколения задаётся родителями: идём по верхнему ряду слева
  // направо и ставим детей каждого родителя подряд — так дети оказываются под
  // своими родителями, а не перемешаны по дате рождения.
  const placed = new Set<number>();
  const putWithSpouse = (row: Person[], p: Person) => {
    if (placed.has(p.id)) return;
    const g = generation.get(p.id) ?? 0;
    placed.add(p.id);
    row.push(p);
    const sp = spouseOf(p);
    // Супруг ставим сразу за человеком, но только если он в том же поколении.
    if (sp != null && !placed.has(sp) && (generation.get(sp) ?? 0) === g) {
      placed.add(sp);
      row.push(byId.get(sp)!);
    }
  };

  const gens = [...new Set(list.map((p) => generation.get(p.id) ?? 0))].sort((a, b) => a - b);
  const rows = new Map<number, Person[]>();

  for (const g of gens) {
    const row: Person[] = [];

    // 1. Дети уже размещённых родителей — в порядке самих родителей.
    for (const pg of gens) {
      if (pg >= g) break;
      for (const parent of rows.get(pg) ?? []) {
        const kids = (childrenMap.get(parent.id) ?? [])
          .map((kid) => byId.get(kid)!)
          .filter((kid) => kid && !placed.has(kid.id) && (generation.get(kid.id) ?? 0) === g)
          .sort((a, b) => time(a.birth_date) - time(b.birth_date));
        for (const kid of kids) putWithSpouse(row, kid);
      }
    }

    // 2. Остальные в этом поколении (без родителей в базе) — по дате рождения.
    list
      .filter((p) => (generation.get(p.id) ?? 0) === g)
      .sort((a, b) => time(a.birth_date) - time(b.birth_date))
      .forEach((p) => putWithSpouse(row, p));

    rows.set(g, row);
  }

  const ordered: Person[] = [];
  for (const g of gens) ordered.push(...(rows.get(g) ?? []));

  // === Шаг 3: координаты ===
  const nodes: LayoutNode[] = [];
  const nodeById = new Map<number, LayoutNode>();
  const genGroups = rows;

  // Расстояния внутри ряда: супруги стоят ближе друг к другу (spouseGap),
  // остальные — через обычный hGap. Ширина ряда = сумма карточек + промежутков.
  const gapBefore = (group: Person[], i: number): number => {
    if (i === 0) return 0;
    const prev = group[i - 1];
    const cur = group[i];
    return spouseOf(prev) === cur.id || spouseOf(cur) === prev.id ? spouseGap : hGap;
  };
  const genWidth = (group: Person[]): number =>
    group.reduce((sum, _p, i) => sum + cardW + gapBefore(group, i), 0);

  // Находим максимальную ширину среди всех поколений.
  let maxGenWidth = 0;
  for (const [, group] of genGroups) {
    maxGenWidth = Math.max(maxGenWidth, genWidth(group));
  }

  for (const [g, group] of genGroups) {
    const shift = (maxGenWidth - genWidth(group)) / 2;
    let x = shift;
    for (let i = 0; i < group.length; i++) {
      const p = group[i];
      x += gapBefore(group, i);
      const y = g * (cardH + vGap);

      const node: LayoutNode = {
        id: p.id,
        person: p,
        x,
        y,
        w: cardW,
        h: cardH,
        generation: g,
        blockKey: `${p.id}`,
      };
      nodes.push(node);
      nodeById.set(p.id, node);
      x += cardW;
    }
  }

  // === Шаг 4: связи ===
  const links: LayoutLink[] = [];
  const step = (x1: number, y1: number, x2: number, y2: number) => {
    const mid = y1 + (y2 - y1) / 2;
    return `M ${x1} ${y1} V ${mid} H ${x2} V ${y2}`;
  };

  // Супруги — горизонтальная линия.
  const spouseLinked = new Set<string>();
  for (const p of ordered) {
    const sp = spouseOf(p);
    if (sp == null) continue;
    const key = `${Math.min(p.id, sp)}-${Math.max(p.id, sp)}`;
    if (spouseLinked.has(key)) continue;
    spouseLinked.add(key);
    const na = nodeById.get(p.id)!;
    const nb = nodeById.get(sp)!;
    // Супруги могут стоять в любом порядке — рисуем линию слева направо.
    const left = na.x <= nb.x ? na : nb;
    const right = na.x <= nb.x ? nb : na;
    links.push({
      id: `spouse-${key}`,
      kind: 'spouse',
      from: p.id,
      to: sp,
      d: `M ${left.x + cardW} ${left.y + cardH / 2} H ${right.x}`,
    });
  }

  // Родители → дети.
  for (const p of ordered) {
    const par = parentsOf(p);
    if (!par.length) continue;
    const childNode = nodeById.get(p.id)!;
    const cx = childNode.x + cardW / 2;
    const cy = childNode.y;

    // Первый родитель — основная линия (descent).
    const firstParent = nodeById.get(par[0]);
    if (firstParent) {
      const px = firstParent.x + cardW / 2;
      const py = firstParent.y + cardH;
      links.push({
        id: `descent-${firstParent.id}-${p.id}`,
        kind: 'descent',
        from: firstParent.id,
        to: p.id,
        d: step(px, py, cx, cy),
      });
    }

    // Дополнительные родители (разведённые) — extra.
    for (let i = 1; i < par.length; i++) {
      const pn = nodeById.get(par[i]);
      if (!pn) continue;
      links.push({
        id: `extra-${par[i]}-${p.id}`,
        kind: 'extra',
        from: par[i],
        to: p.id,
        d: step(pn.x + cardW / 2, pn.y + cardH, cx, cy),
      });
    }
  }

  // Отчим/мачеха: супруг биологического родителя, но не биологический родитель.
  for (const p of ordered) {
    const par = parentsOf(p);
    for (const pid of par) {
      const parentPerson = byId.get(pid)!;
      const stepSpouse = spouseOf(parentPerson);
      if (stepSpouse == null) continue;
      if (par.includes(stepSpouse)) continue; // биологический родитель.
      const stepNode = nodeById.get(stepSpouse);
      if (!stepNode) continue;
      const childNode = nodeById.get(p.id)!;
      links.push({
        id: `step-${stepSpouse}-${p.id}`,
        kind: 'step',
        from: stepSpouse,
        to: p.id,
        d: step(
          stepNode.x + cardW / 2,
          stepNode.y + cardH,
          childNode.x + cardW / 2,
          childNode.y,
        ),
      });
    }
  }

  // === Шаг 5: границы и подписи ===
  let minX = 0,
    maxX = 0,
    maxY = 0,
    maxGen = 0;
  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    maxX = Math.max(maxX, n.x + n.w);
    maxY = Math.max(maxY, n.y + n.h);
    maxGen = Math.max(maxGen, n.generation);
  }

  const focusGen = focusId != null ? generation.get(focusId) ?? 0 : null;
  const labels: GenerationLabel[] = [];
  for (let g = 0; g <= maxGen; g++) {
    const rel = focusGen != null ? g - focusGen : null;
    const labelKey = rel != null ? genLabelKey(rel) : '';
    labels.push({
      generation: g,
      y: g * (cardH + vGap),
      labelKey: labelKey || null,
    });
  }

  const padX = 64;
  const padTop = 44;
  const padBottom = 56;
  const bounds = {
    minX: minX - padX,
    minY: -padTop,
    maxX: maxX + padX,
    maxY: maxY + padBottom,
  };

  return {
    nodes,
    links,
    labels,
    bounds,
    width: bounds.maxX - bounds.minX,
    height: bounds.maxY - bounds.minY,
    nodeById,
  };
}

/* ============================ Подсветка родственников ============================ */

export function relatedIds(persons: Person[], id: number): Set<number> {
  const result = new Set<number>();
  const me = persons.find((p) => p.id === id);
  if (!me) return result;

  // Родители.
  for (const pid of ids(me.parent_ids)) result.add(pid);

  // Дети.
  for (const p of persons) {
    if (ids(p.parent_ids).includes(id)) result.add(p.id);
  }

  // Супруги.
  if (typeof me.spouse_id === 'number') result.add(me.spouse_id);
  for (const p of persons) {
    if (p.id !== id && p.spouse_id === id) result.add(p.id);
  }

  // Братья/сёстры — общие родители.
  const parentSet = new Set(ids(me.parent_ids));
  for (const p of persons) {
    if (p.id !== id && ids(p.parent_ids).some((pid) => parentSet.has(pid))) result.add(p.id);
  }

  // Отчим/мачеха.
  for (const pid of parentSet) {
    const parent = persons.find((p) => p.id === pid);
    const stepId = parent && typeof parent.spouse_id === 'number'
      ? parent.spouse_id
      : null;
    if (stepId != null && stepId !== id && !parentSet.has(stepId)) result.add(stepId);
  }

  result.delete(id);
  return result;
}
