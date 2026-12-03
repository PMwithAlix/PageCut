import { describe, expect, it } from 'vitest'
import { baseNameFromFile, suggestPdfName } from '@shared/naming'
import { chapterItems } from '@shared/chapters'
import { printedPage, pdfPageFromPrinted } from '@shared/format'

describe('output names', () => {
  it('names a single range from the book file', () => {
    const pages = Array.from({ length: 34 }, (_, index) => 45 + index)
    expect(suggestPdfName('My Book.pdf', pages)).toBe('My_Book_Pages_45-78.pdf')
  })

  it('names several ranges in page order', () => {
    const pages = [...Array.from({ length: 10 }, (_, index) => index + 1), ...Array.from({ length: 16 }, (_, index) => 25 + index)]
    expect(suggestPdfName('Book.pdf', pages)).toBe('Book_Pages_1-10_25-40.pdf')
  })

  it('keeps a Persian file name and removes illegal characters', () => {
    expect(baseNameFromFile('کتاب:درس*.pdf')).toBe('کتاب_درس')
    expect(suggestPdfName('کتاب نمونه.pdf', [1, 2])).toBe('کتاب_نمونه_Pages_1-2.pdf')
  })

  it('falls back to a page count when the range label is too long', () => {
    const pages = Array.from({ length: 40 }, (_, index) => index * 3 + 1)
    expect(suggestPdfName('Notes.pdf', pages, 'ranges')).toBe('Notes_40pages.pdf')
  })

  it('can name a file by page count', () => {
    expect(suggestPdfName('Notes.pdf', [2, 5, 9], 'count')).toBe('Notes_3pages.pdf')
  })
})

describe('printed page offset', () => {
  it('maps PDF page 1 to printed page 15', () => {
    expect(printedPage(1, 14)).toBe(15)
    expect(printedPage(45, 14)).toBe(59)
    expect(pdfPageFromPrinted(59, 14)).toBe(45)
  })
})

describe('bookmark chapters', () => {
  it('gives a chapter the pages up to the next sibling', () => {
    const items = chapterItems(
      [
        { title: 'Intro', page: 1, children: [] },
        {
          title: 'Chapter 1',
          page: 10,
          children: [
            { title: 'A', page: 12, children: [] },
            { title: 'B', page: 20, children: [] }
          ]
        },
        { title: 'Chapter 2', page: 30, children: [] }
      ],
      40
    )
    expect(items.map((item) => [item.title, item.start, item.end])).toEqual([
      ['Intro', 1, 9],
      ['Chapter 1', 10, 29],
      ['A', 12, 19],
      ['B', 20, 29],
      ['Chapter 2', 30, 40]
    ])
  })

  it('does not invent pages for a bookmark without a destination', () => {
    const items = chapterItems([{ title: 'Loose', page: null, children: [] }], 8)
    expect(items[0]).toMatchObject({ start: null, end: null })
  })
})
