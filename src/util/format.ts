// 숫자·좌표 표시 도우미 (마인크래프트 API를 쓰지 않아요)

/** 1234567 → "1,234,567" */
export function comma(n: number): string {
  const s = String(Math.trunc(Math.abs(n)));
  const out = s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return n < 0 ? "-" + out : out;
}

/** 1234 → "1,234원" */
export function won(n: number): string {
  return comma(n) + "원";
}

const DIM_NAMES: Record<string, string> = {
  "minecraft:overworld": "오버월드",
  overworld: "오버월드",
  "minecraft:nether": "네더",
  nether: "네더",
  "minecraft:the_end": "엔드",
  the_end: "엔드",
};

/** 차원 ID → 한글 이름 */
export function dimName(id: string): string {
  return DIM_NAMES[id] ?? id;
}

/** 좌표를 정수 블록 좌표로 "(x, y, z)" */
export function xyz(v: { x: number; y: number; z: number }): string {
  return `(${Math.floor(v.x)}, ${Math.floor(v.y)}, ${Math.floor(v.z)})`;
}

/** 반올림해서 정수로 (부동소수 오차를 조금 보정) */
export function roundWon(v: number): number {
  return Math.round(v + 1e-9);
}
