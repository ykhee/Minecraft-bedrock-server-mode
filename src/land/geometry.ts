// 땅 모양 계산 (마인크래프트 API를 쓰지 않아요)
// 모든 좌표는 블록 좌표(정수)이고, 직사각형은 양 끝 칸을 포함해요.

export interface Rect {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

/** 두 꼭짓점으로 직사각형 만들기 (x1 ≤ x2, z1 ≤ z2 로 정리) */
export function makeRect(ax: number, az: number, bx: number, bz: number): Rect {
  return {
    x1: Math.min(ax, bx),
    z1: Math.min(az, bz),
    x2: Math.max(ax, bx),
    z2: Math.max(az, bz),
  };
}

export function rectWidth(r: Rect): number {
  return r.x2 - r.x1 + 1;
}

export function rectDepth(r: Rect): number {
  return r.z2 - r.z1 + 1;
}

/** 넓이 (양 끝 칸 포함) */
export function rectArea(r: Rect): number {
  return rectWidth(r) * rectDepth(r);
}

/** 여러 직사각형의 넓이 합 (합친 땅의 직사각형은 서로 겹치지 않아요) */
export function totalArea(rects: Rect[]): number {
  return rects.reduce((s, r) => s + rectArea(r), 0);
}

/** 블록 좌표 (x, z)가 직사각형 안에 있는지 */
export function rectContains(r: Rect, x: number, z: number): boolean {
  return x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2;
}

export function rectsContain(rects: Rect[], x: number, z: number): boolean {
  for (const r of rects) if (rectContains(r, x, z)) return true;
  return false;
}

/** 두 직사각형이 한 칸이라도 겹치는지 */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x1 <= b.x2 && b.x1 <= a.x2 && a.z1 <= b.z2 && b.z1 <= a.z2;
}

export function anyOverlap(a: Rect[], b: Rect[]): boolean {
  for (const ra of a) for (const rb of b) if (rectsOverlap(ra, rb)) return true;
  return false;
}

/**
 * 두 직사각형이 변을 맞대고 붙어 있는지 (겹치지 않고, 한 칸 이상 길이로 맞닿음).
 * 꼭짓점만 닿는 것은 붙은 것으로 보지 않아요.
 */
export function rectsTouch(a: Rect, b: Rect): boolean {
  if (rectsOverlap(a, b)) return false;
  const zOverlap = a.z1 <= b.z2 && b.z1 <= a.z2;
  const xOverlap = a.x1 <= b.x2 && b.x1 <= a.x2;
  if (zOverlap && (a.x2 + 1 === b.x1 || b.x2 + 1 === a.x1)) return true;
  if (xOverlap && (a.z2 + 1 === b.z1 || b.z2 + 1 === a.z1)) return true;
  return false;
}

/** 두 땅(직사각형 여러 개)이 붙어 있는지 */
export function landsTouch(a: Rect[], b: Rect[]): boolean {
  if (anyOverlap(a, b)) return false;
  for (const ra of a) for (const rb of b) if (rectsTouch(ra, rb)) return true;
  return false;
}

/** 땅 전체를 감싸는 직사각형 */
export function boundingRect(rects: Rect[]): Rect {
  return {
    x1: Math.min(...rects.map((r) => r.x1)),
    z1: Math.min(...rects.map((r) => r.z1)),
    x2: Math.max(...rects.map((r) => r.x2)),
    z2: Math.max(...rects.map((r) => r.z2)),
  };
}

/** 땅 경계 안쪽 칸과 그 바로 바깥 칸 */
export interface BorderCell {
  /** 땅 안쪽 칸 */
  x: number;
  z: number;
  /** 바로 바깥 칸 */
  ox: number;
  oz: number;
}

/**
 * 땅의 바깥 경계를 이루는 칸 목록.
 * 합친 땅에서 서로 맞닿은 안쪽 변은 경계가 아니라서 빠져요.
 */
export function borderCells(rects: Rect[]): BorderCell[] {
  const out: BorderCell[] = [];
  const push = (x: number, z: number, ox: number, oz: number) => {
    if (!rectsContain(rects, ox, oz)) out.push({ x, z, ox, oz });
  };
  for (const r of rects) {
    for (let x = r.x1; x <= r.x2; x++) {
      push(x, r.z1, x, r.z1 - 1);
      push(x, r.z2, x, r.z2 + 1);
    }
    for (let z = r.z1; z <= r.z2; z++) {
      push(r.x1, z, r.x1 - 1, z);
      push(r.x2, z, r.x2 + 1, z);
    }
  }
  return out;
}

/** 직사각형 둘레를 따라 일정 간격의 점 (입자 표시용, 블록 가장자리 좌표) */
export function outlinePoints(r: Rect, maxPoints = 400): { x: number; z: number }[] {
  const x1 = r.x1;
  const x2 = r.x2 + 1;
  const z1 = r.z1;
  const z2 = r.z2 + 1;
  const perimeter = 2 * (x2 - x1) + 2 * (z2 - z1);
  const step = Math.max(0.5, perimeter / maxPoints);
  const pts: { x: number; z: number }[] = [];
  for (let x = x1; x <= x2 + 1e-9; x += step) {
    pts.push({ x, z: z1 }, { x, z: z2 });
  }
  for (let z = z1 + step; z < z2 - 1e-9; z += step) {
    pts.push({ x: x1, z }, { x: x2, z });
  }
  return pts;
}

/**
 * 직사각형 둘레 중 (cx, cz)에서 radius 안에 있는 부분만 1칸 간격의 점으로 (입자 표시용).
 * 큰 땅이라도 가까운 곳만 촘촘하게 보여줘요.
 */
export function outlinePointsNear(r: Rect, cx: number, cz: number, radius: number): { x: number; z: number }[] {
  const x1 = r.x1;
  const x2 = r.x2 + 1;
  const z1 = r.z1;
  const z2 = r.z2 + 1;
  const pts: { x: number; z: number }[] = [];
  const lo = (a: number, c: number) => Math.max(a, Math.ceil(c - radius));
  const hi = (b: number, c: number) => Math.min(b, Math.floor(c + radius));
  // 북쪽·남쪽 변 (z가 고정)
  for (const z of [z1, z2]) {
    if (Math.abs(z - cz) > radius) continue;
    for (let x = lo(x1, cx); x <= hi(x2, cx); x++) pts.push({ x, z });
  }
  // 서쪽·동쪽 변 (x가 고정, 꼭짓점은 위에서 넣었어요)
  for (const x of [x1, x2]) {
    if (Math.abs(x - cx) > radius) continue;
    for (let z = Math.max(z1 + 1, lo(z1, cz)); z <= Math.min(z2 - 1, hi(z2, cz)); z++) pts.push({ x, z });
  }
  return pts;
}

/**
 * 땅 안의 칸 (x, z)에서 가장 가까운 땅 밖 칸 (TNT 카트를 밖으로 내보낼 때).
 * 땅 밖이면 그대로 돌려줘요.
 */
export function nearestOutside(rects: Rect[], x: number, z: number): { x: number; z: number } {
  let best = { x, z };
  let bestD = Infinity;
  let frontier = [{ x, z }];
  // 합친 땅은 직사각형 여러 개라서, 밖으로 나갈 때까지 몇 번 반복해요.
  for (let step = 0; step < 8; step++) {
    const next: { x: number; z: number }[] = [];
    for (const p of frontier) {
      if (!rectsContain(rects, p.x, p.z)) {
        const d = Math.abs(p.x - x) + Math.abs(p.z - z);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
        continue;
      }
      for (const r of rects) {
        if (!rectContains(r, p.x, p.z)) continue;
        next.push({ x: r.x1 - 1, z: p.z }, { x: r.x2 + 1, z: p.z }, { x: p.x, z: r.z1 - 1 }, { x: p.x, z: r.z2 + 1 });
      }
    }
    if (bestD < Infinity && next.every((p) => Math.abs(p.x - x) + Math.abs(p.z - z) >= bestD)) break;
    frontier = next;
  }
  return best;
}

/**
 * 여러 직사각형으로 된 땅의 '바깥 경계' 점들 (cx, cz) 근처만.
 * 합친 땅의 안쪽 이음매는 빼요. 점은 블록 모서리 좌표예요.
 */
export function landOutlineNear(rects: Rect[], cx: number, cz: number, radius: number): { x: number; z: number }[] {
  const seen = new Set<string>();
  const out: { x: number; z: number }[] = [];
  for (const r of rects) {
    for (const p of outlinePointsNear(r, cx, cz, radius)) {
      const key = p.x + "," + p.z;
      if (seen.has(key)) continue;
      seen.add(key);
      // 점을 둘러싼 4칸 중 일부만 땅이면 바깥 경계예요.
      let inside = 0;
      for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (rectsContain(rects, p.x + dx, p.z + dz)) inside++;
      if (inside > 0 && inside < 4) out.push(p);
    }
  }
  return out;
}
