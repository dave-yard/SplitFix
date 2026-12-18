import { SearchHighlightPipe } from './search-highlight';
import { describe, expect, it } from 'vitest';

describe('SearchHighlightPipe', () => {
  const pipe = new SearchHighlightPipe();

  it('highlights all case-insensitive matches without treating input as HTML or regex', () => {
    expect(pipe.transform('Milch (Bio), MILCH', 'milch')).toEqual([
      { text: 'Milch', matched: true },
      { text: ' (Bio), ', matched: false },
      { text: 'MILCH', matched: true },
    ]);
    expect(pipe.transform('A <b> B', '<b>')).toEqual([
      { text: 'A ', matched: false },
      { text: '<b>', matched: true },
      { text: ' B', matched: false },
    ]);
    expect(pipe.transform('a.b', '.')).toEqual([
      { text: 'a', matched: false },
      { text: '.', matched: true },
      { text: 'b', matched: false },
    ]);
  });
});
