import { describe, expect, it } from 'vitest';
import type { LayoutItem, LayoutPage } from '@techshan/contracts/dashboard';
import {
  addItem,
  addPage,
  clampSpan,
  moveItem,
  nextSpan,
  removeItem,
  removePage,
  renamePage,
  setSpan,
  spanLabel,
} from '../src/features/panels/layout-helpers';

const item = (instanceId: string, span: LayoutItem['span'] = 4): LayoutItem => ({
  instanceId,
  widgetId: 'rates',
  span,
});
const items = [item('a'), item('b'), item('c')];

describe('span helpers', () => {
  it('clamps to the nearest allowed span', () => {
    expect(clampSpan(5)).toBe(4);
    expect(clampSpan(7)).toBe(6);
    expect(clampSpan(100)).toBe(12);
    expect(clampSpan(0)).toBe(3);
  });

  it('cycles spans in order and wraps', () => {
    expect(nextSpan(3)).toBe(4);
    expect(nextSpan(4)).toBe(6);
    expect(nextSpan(6)).toBe(8);
    expect(nextSpan(8)).toBe(12);
    expect(nextSpan(12)).toBe(3);
  });

  it('labels spans for the width button', () => {
    expect(spanLabel(3)).toBe('S');
    expect(spanLabel(4)).toBe('M');
    expect(spanLabel(6)).toBe('L');
    expect(spanLabel(8)).toBe('XL');
    expect(spanLabel(12)).toBe('Full');
  });
});

describe('item helpers', () => {
  it('moves items and stops at the edges without mutating the input', () => {
    expect(moveItem(items, 'b', -1).map((entry) => entry.instanceId)).toEqual(['b', 'a', 'c']);
    expect(moveItem(items, 'b', 1).map((entry) => entry.instanceId)).toEqual(['a', 'c', 'b']);
    expect(moveItem(items, 'a', -1).map((entry) => entry.instanceId)).toEqual(['a', 'b', 'c']);
    expect(moveItem(items, 'c', 1).map((entry) => entry.instanceId)).toEqual(['a', 'b', 'c']);
    expect(items.map((entry) => entry.instanceId)).toEqual(['a', 'b', 'c']);
  });

  it('sets spans with clamping', () => {
    expect(setSpan(items, 'b', 8)[1].span).toBe(8);
    expect(setSpan(items, 'b', 5)[1].span).toBe(4);
    expect(setSpan(items, 'missing', 8)).toEqual(items);
  });

  it('adds items with generated ids and refuses a full page', () => {
    let counter = 0;
    const added = addItem(items, 'news', 6, () => `new-${(counter += 1)}`);
    expect(added).toHaveLength(4);
    expect(added[3]).toEqual({ instanceId: 'new-1', widgetId: 'news', span: 6 });
    const full = Array.from({ length: 40 }, (_, i) => item(`f${i}`));
    expect(addItem(full, 'news', 6, () => 'x')).toHaveLength(40);
  });

  it('removes items by instance id', () => {
    expect(removeItem(items, 'b').map((entry) => entry.instanceId)).toEqual(['a', 'c']);
    expect(removeItem(items, 'missing')).toEqual(items);
  });
});

describe('page helpers', () => {
  const pages: LayoutPage[] = [
    { id: 'p1', name: 'One', items: [] },
    { id: 'p2', name: 'Two', items: [] },
  ];

  it('adds pages up to the cap', () => {
    const added = addPage(pages, '  Three  ', () => 'p3');
    expect(added).toHaveLength(3);
    expect(added[2]).toEqual({ id: 'p3', name: 'Three', items: [] });
    const ten = Array.from({ length: 10 }, (_, i) => ({ id: `q${i}`, name: `Q${i}`, items: [] }));
    expect(addPage(ten, 'Nope', () => 'q10')).toHaveLength(10);
  });

  it('renames pages, trimming and ignoring blanks', () => {
    expect(renamePage(pages, 'p1', '  Kitchen ')[0].name).toBe('Kitchen');
    expect(renamePage(pages, 'p1', '   ')).toEqual(pages);
  });

  it('removes pages but never the last one', () => {
    expect(removePage(pages, 'p1').map((page) => page.id)).toEqual(['p2']);
    expect(removePage([pages[0]], 'p1')).toEqual([pages[0]]);
  });
});
