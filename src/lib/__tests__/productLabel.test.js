import { describe, expect, it } from 'vitest'
import { productLabel } from '../productLabel'

describe('productLabel', () => {
  it('names the vendor once when the product already starts with it', () => {
    expect(productLabel({ vendor: 'ServiceNow', product: 'ServiceNow AI Platform' })).toBe(
      'ServiceNow AI Platform'
    )
    expect(productLabel({ vendor: 'WordPress', product: 'wordpress' })).toBe('wordpress')
  })

  it('joins them otherwise, and compares whole words', () => {
    expect(productLabel({ vendor: 'Acme', product: 'Gateway' })).toBe('Acme Gateway')
    expect(productLabel({ vendor: 'Go', product: 'Google Chrome' })).toBe('Go Google Chrome')
  })

  it('uses whichever one is there', () => {
    expect(productLabel({ vendor: 'Acme', product: null })).toBe('Acme')
    expect(productLabel({ vendor: null, product: 'Gateway' })).toBe('Gateway')
    expect(productLabel({})).toBe('')
  })
})
