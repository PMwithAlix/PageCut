import { describe, expect, it } from 'vitest'
import { planManual, planMulti, planSingleRange } from '@shared/rangePlan'

describe('page plans', () => {
  it('extracts one inclusive range', () => {
    const plan = planSingleRange(45, 78, 300)
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    expect(plan.pages[0]).toBe(45)
    expect(plan.pages.at(-1)).toBe(78)
    expect(plan.pages).toHaveLength(34)
  })

  it('extracts several ranges in document order', () => {
    const plan = planMulti('1-10, 25-40, 75', 100, 'document')
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    expect(plan.pages).toEqual([...seq(1, 10), ...seq(25, 40), 75])
  })

  it('keeps manual selection order and drops duplicates', () => {
    const plan = planManual([8, 2, 5, 2, 18], 30, 'selection')
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    expect(plan.pages).toEqual([8, 2, 5, 18])
    expect(plan.warnings.some((warning) => warning.code === 'duplicate')).toBe(true)
  })

  it('sorts the same pages into document order', () => {
    const plan = planManual([8, 2, 5, 18], 30, 'document')
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    expect(plan.pages).toEqual([2, 5, 8, 18])
  })

  it('rejects a start page after the end page', () => {
    expect(planSingleRange(10, 4, 20)).toMatchObject({ ok: false, code: 'order' })
  })

  it('rejects pages outside the document', () => {
    expect(planSingleRange(1, 21, 20)).toMatchObject({ ok: false, code: 'bounds' })
    expect(planMulti('0-2', 10, 'document')).toMatchObject({ ok: false, code: 'bounds' })
  })

  it('rejects an empty selection', () => {
    expect(planManual([], 10, 'document')).toMatchObject({ ok: false, code: 'empty' })
    expect(planMulti('  ', 10, 'document')).toMatchObject({ ok: false, code: 'empty' })
  })

  it('accepts Persian digits and different dash characters', () => {
    const plan = planMulti('۴۵–۴۸، ۵۰', 80, 'document')
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    expect(plan.pages).toEqual([45, 46, 47, 48, 50])
  })

  it('reports overlapping ranges', () => {
    const plan = planMulti('1-10\n8-12', 20, 'document')
    expect(plan.ok).toBe(true)
    if (!plan.ok) return
    expect(plan.pages).toEqual(seq(1, 12))
    expect(plan.warnings.find((warning) => warning.code === 'overlap')?.pages).toEqual([8, 9, 10])
  })

  it('rejects tokens that are not page numbers', () => {
    expect(planMulti('1-2, next', 10, 'document')).toMatchObject({ ok: false, code: 'invalid' })
  })
})

function seq(start: number, end: number): number[] {
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
}
