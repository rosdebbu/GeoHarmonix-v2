import { describe, expect, test } from 'bun:test';
import { cardCorner, firstSized } from './tour-place';

const sized = (width: number, height: number) => ({
  getBoundingClientRect: () => ({ width, height }),
});
const card = { width: 384, height: 250 };
const view = { width: 1024, height: 768 };

describe('firstSized', () => {
  test('skips a hidden copy that comes first', () => {
    const real = sized(990, 520);
    expect(firstSized([sized(0, 0), real])).toBe(real);
    expect(firstSized([sized(0, 0)])).toBe(undefined);
  });
});

describe('cardCorner', () => {
  test('stays bottom-left when nothing is in the way', () => {
    expect(cardCorner({ left: 12, top: 60, width: 990, height: 120 }, card, view, 12)).toBe(
      'bottom-left',
    );
  });

  test('moves right when the panel is on the left', () => {
    expect(cardCorner({ left: 0, top: 100, width: 500, height: 660 }, card, view, 12)).toBe(
      'bottom-right',
    );
  });

  test('moves to the top when the panel fills the bottom', () => {
    expect(cardCorner({ left: 0, top: 400, width: 1024, height: 368 }, card, view, 12)).toBe(
      'top-left',
    );
  });
});
