import { Pipe, PipeTransform } from '@angular/core';

export interface SearchHighlightPart {
  text: string;
  matched: boolean;
}

@Pipe({ name: 'searchHighlight' })
export class SearchHighlightPipe implements PipeTransform {
  transform(text: string, search: string): SearchHighlightPart[] {
    const query = search.trim();
    if (!query) return [{ text, matched: false }];

    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = text.matchAll(new RegExp(escaped, 'giu'));
    const parts: SearchHighlightPart[] = [];
    let offset = 0;
    for (const match of matches) {
      const index = match.index;
      if (index > offset) parts.push({ text: text.slice(offset, index), matched: false });
      parts.push({ text: match[0], matched: true });
      offset = index + match[0].length;
    }
    if (offset < text.length) parts.push({ text: text.slice(offset), matched: false });
    return parts.length ? parts : [{ text, matched: false }];
  }
}
