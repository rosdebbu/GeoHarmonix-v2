// Where the walkthrough finds its panel and puts its card.
export type Box = { left: number; top: number; width: number; height: number };
type Size = { width: number; height: number };

/** The first match that is really on screen: the page can hold hidden, zero-size copies of a panel. */
export function firstSized<T extends { getBoundingClientRect(): Size }>(
  elements: Iterable<T>,
): T | undefined {
  for (const element of elements) {
    const { width, height } = element.getBoundingClientRect();
    if (width > 0 && height > 0) return element;
  }
  return undefined;
}

export type Corner = 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';

/** The corner where the card hides the least of the highlighted panel; earlier corners win ties. */
export function cardCorner(
  target: Box,
  card: Size,
  view: Size,
  bottomGap: number,
  margin = 12,
): Corner {
  const left = margin;
  const right = view.width - margin - card.width;
  const top = margin;
  const bottom = view.height - bottomGap - card.height;
  const hidden = (x: number, y: number) =>
    Math.max(0, Math.min(x + card.width, target.left + target.width) - Math.max(x, target.left)) *
    Math.max(0, Math.min(y + card.height, target.top + target.height) - Math.max(y, target.top));

  const corners: [Corner, number][] = [
    ['bottom-left', hidden(left, bottom)],
    ['bottom-right', hidden(right, bottom)],
    ['top-left', hidden(left, top)],
    ['top-right', hidden(right, top)],
  ];
  return corners.reduce((best, next) => (next[1] < best[1] ? next : best))[0];
}
