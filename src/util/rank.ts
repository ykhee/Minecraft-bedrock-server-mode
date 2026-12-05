// 순위 매기기 (마인크래프트 API를 쓰지 않아요)

export interface RankInput {
  id: string;
  name: string;
  money: number;
}

/** 돈이 많은 순서, 같으면 이름 순서. 돈이 같으면 같은 등수예요 (1, 2, 2, 4) */
export function rankEntries<T extends RankInput>(entries: T[]): (T & { rank: number })[] {
  const sorted = [...entries].sort((a, b) => b.money - a.money || a.name.localeCompare(b.name));
  return sorted.map((e, i) => {
    let rank = i + 1;
    if (i > 0 && sorted[i - 1].money === e.money) {
      for (let j = i - 1; j >= 0 && sorted[j].money === e.money; j--) rank = j + 1;
    }
    return { ...e, rank };
  });
}
