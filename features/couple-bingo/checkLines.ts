// 12개 라인: 가로 5줄 + 세로 5줄 + 대각선 2줄 (BR-5)
export const LINES: number[][] = [
  [0, 1, 2, 3, 4],
  [5, 6, 7, 8, 9],
  [10, 11, 12, 13, 14],
  [15, 16, 17, 18, 19],
  [20, 21, 22, 23, 24],
  [0, 5, 10, 15, 20],
  [1, 6, 11, 16, 21],
  [2, 7, 12, 17, 22],
  [3, 8, 13, 18, 23],
  [4, 9, 14, 19, 24],
  [0, 6, 12, 18, 24],
  [4, 8, 12, 16, 20],
];
export const CELLS = 25;

type Checked = Record<string, unknown>;

export function checkLines(checkedItems: Checked): number[] {
  return LINES.reduce<number[]>((acc, cells, lineIdx) => {
    if (cells.every(c => String(c) in checkedItems)) acc.push(lineIdx);
    return acc;
  }, []);
}

export function getBingoCells(completedLines: number[]): Set<number> {
  const cells = new Set<number>();
  completedLines.forEach(l => LINES[l]!.forEach(c => cells.add(c)));
  return cells;
}

const NTH = ['첫째', '둘째', '셋째', '넷째', '다섯째'];
const lineName = (line: number) => (line < 5 ? `${NTH[line]} 줄` : line < 10 ? `세로 ${NTH[line - 5]} 줄` : '대각선 줄');

/** BR-10: 이 칸을 하면 가장 가까워지는 줄. 그 줄에 아직 아무것도 없으면 null */
export function nearestLine(checkedItems: Checked, index: number): string | null {
  const best = LINES
    .map((cells, line) => ({ line, left: cells.includes(index) ? cells.filter(c => c !== index && !(String(c) in checkedItems)).length : CELLS }))
    .reduce((a, b) => (b.left < a.left ? b : a));
  if (best.left >= 4) return null;
  return best.left === 0 ? `하면 ${lineName(best.line)}이 완성돼요` : `하면 ${lineName(best.line)}이 ${best.left}칸 남아요`;
}
