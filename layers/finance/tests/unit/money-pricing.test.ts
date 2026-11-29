import { describe, expect, it } from 'vitest'
import {
  applyBp,
  bpToInput,
  centsToInput,
  MAX_CENTS,
  parseEuro,
  parsePercent,
  roundCents,
  roundDiv,
} from '../../shared/money'
import { calculatePrice } from '../../shared/pricing'
import { priceModelCreateSchema, priceModelUpdateSchema } from '../../shared/schemas'

describe('integer money helpers', () => {
  it('rounds halves away from zero', () => {
    expect(roundDiv(5, 2)).toBe(3)
    expect(roundDiv(-5, 2)).toBe(-3)
    expect(roundDiv(4, 3)).toBe(1)
    expect(roundDiv(5, 3)).toBe(2)
    expect(roundCents(2.5)).toBe(3)
    expect(roundCents(-2.5)).toBe(-3)
    expect(Object.is(roundCents(-0.4), 0)).toBe(true)
    expect(() => roundDiv(1, 0)).toThrow(RangeError)
  })

  it('applies basis points', () => {
    expect(applyBp(10_000, 8000)).toBe(8000)
    expect(applyBp(999, 1900)).toBe(190) // 189.81
    expect(applyBp(-999, 1900)).toBe(-190)
  })

  it('parses euro amounts as people type them', () => {
    expect(parseEuro('1.250,50')).toBe(125_050)
    expect(parseEuro('1250,5')).toBe(125_050)
    expect(parseEuro('1250')).toBe(125_000)
    expect(parseEuro('1250.50')).toBe(125_050)
    expect(parseEuro('1.250')).toBe(125_000)
    expect(parseEuro('1.25')).toBe(125)
    expect(parseEuro(' 12 500 € ')).toBe(1_250_000)
    expect(parseEuro('-300')).toBe(-30_000)
    expect(parseEuro('–300,00 €')).toBe(-30_000)
    expect(parseEuro(',5')).toBe(50)
    expect(parseEuro('0')).toBe(0)
    expect(parseEuro('-0')).toBe(0)
  })

  it('rejects what is not an amount', () => {
    for (const input of ['', 'abc', '1,234', '1.2345', '1,2,3', '12a', '1.250.5', '€', '-']) {
      expect(parseEuro(input), input).toBeNull()
    }
    expect(parseEuro(String(MAX_CENTS))).toBeNull()
  })

  it('formats cents for input fields and back', () => {
    expect(centsToInput(125_050)).toBe('1250,50')
    expect(centsToInput(125_000)).toBe('1250')
    expect(centsToInput(-5)).toBe('-0,05')
    for (const cents of [0, 1, 99, 100, 125_050, -30_000]) {
      expect(parseEuro(centsToInput(cents))).toBe(cents)
    }
  })

  it('parses percentages into basis points', () => {
    expect(parsePercent('35')).toBe(3500)
    expect(parsePercent('35,5')).toBe(3550)
    expect(parsePercent('2.25 %')).toBe(225)
    expect(parsePercent('-2')).toBe(-200)
    expect(parsePercent('1,234')).toBeNull()
    expect(parsePercent('viel')).toBeNull()
    expect(bpToInput(3550)).toBe('35,5')
    expect(bpToInput(225)).toBe('2,25')
  })
})

describe('price calculation (G1)', () => {
  const costs = [{ amountCents: 4200 }, { amountCents: 800 }] // 50,00 €

  it('adds a markup on the unit cost', () => {
    const result = calculatePrice({
      costItems: costs,
      method: 'markup',
      rateBp: 4000,
      priceCents: null,
      vatBp: 1900,
      fixedCostsCents: 350_000,
    })
    expect(result.unitCostCents).toBe(5000)
    expect(result.netPriceCents).toBe(7000)
    expect(result.vatCents).toBe(1330)
    expect(result.grossPriceCents).toBe(8330)
    expect(result.contributionCents).toBe(2000)
    expect(result.markupBp).toBe(4000)
    expect(result.marginBp).toBe(2857)
    expect(result.breakEvenUnits).toBe(175)
    expect(result.belowCost).toBe(false)
  })

  it('derives the price from a margin of the net price', () => {
    const result = calculatePrice({
      costItems: costs,
      method: 'margin',
      rateBp: 3000,
      priceCents: null,
      vatBp: 700,
      fixedCostsCents: null,
    })
    expect(result.netPriceCents).toBe(7143) // 50 / 0.7 = 71.428…
    expect(result.marginBp).toBe(3000)
    expect(result.grossPriceCents).toBe(7643)
    expect(result.breakEvenUnits).toBeNull()
  })

  it('takes a given price and shows what is left', () => {
    const result = calculatePrice({
      costItems: costs,
      method: 'price',
      rateBp: 0,
      priceCents: 4500,
      vatBp: 0,
      fixedCostsCents: 100_000,
    })
    expect(result.contributionCents).toBe(-500)
    expect(result.belowCost).toBe(true)
    expect(result.breakEvenUnits).toBeNull()
    expect(result.grossPriceCents).toBe(4500)
  })

  it('handles a calculation without costs or price', () => {
    const result = calculatePrice({
      costItems: [],
      method: 'price',
      rateBp: 0,
      priceCents: 0,
      vatBp: 1900,
      fixedCostsCents: 0,
    })
    expect(result.marginBp).toBeNull()
    expect(result.markupBp).toBeNull()
    expect(result.breakEvenUnits).toBeNull()
  })

  it('needs no units to cover zero fixed costs', () => {
    const result = calculatePrice({
      costItems: costs,
      method: 'markup',
      rateBp: 1000,
      priceCents: null,
      vatBp: 1900,
      fixedCostsCents: 0,
    })
    expect(result.breakEvenUnits).toBe(0)
  })
})

describe('price model schemas', () => {
  it('fills defaults', () => {
    const parsed = priceModelCreateSchema.parse({ name: ' Sensor-Set ' })
    expect(parsed).toMatchObject({
      name: 'Sensor-Set',
      method: 'markup',
      rateBp: 0,
      vatBp: 1900,
      costItems: [],
      assumptions: [],
      priceCents: null,
      fixedCostsCents: null,
    })
  })

  it('rejects impossible combinations', () => {
    expect(
      priceModelCreateSchema.safeParse({ name: 'X', method: 'margin', rateBp: 10_000 }).success,
    ).toBe(false)
    expect(priceModelCreateSchema.safeParse({ name: 'X', method: 'price' }).success).toBe(false)
    expect(priceModelCreateSchema.safeParse({ name: 'X', vatBp: 1600 }).success).toBe(false)
    expect(
      priceModelCreateSchema.safeParse({
        name: 'X',
        costItems: [{ label: 'Material', amountCents: -1 }],
      }).success,
    ).toBe(false)
    expect(priceModelUpdateSchema.safeParse({ method: 'margin', rateBp: 12_000 }).success).toBe(
      false,
    )
    expect(priceModelUpdateSchema.safeParse({ name: 'Neu' }).success).toBe(true)
  })
})
