import { test } from 'node:test'
import assert from 'node:assert/strict'
import { amountLeft, applyBillEdit } from '../shared/bill.ts'
import type { Bill } from '../shared/types.ts'

const NOW = '2026-11-28T10:00:00.000Z'

function bill(p: Partial<Bill> = {}): Bill {
  return {
    id: 'x', fingerprint: '', vendor: 'Vendor', category: 'other', amount: 84.2, currency: 'EUR', dueDate: '2026-12-05',
    issueDate: null, rfCode: null, paymentCode: null, accountNumber: null, customerCode: null, paymentUrl: null,
    billingPeriod: null, isAutomaticPayment: false, status: 'unpaid', paidAt: null, paidSource: null, paidAmount: null,
    emailSubject: '', emailDate: null, gmailMessageIds: [], gmailThreadId: null, gmailViewUrl: null, notes: null,
    createdAt: '', updatedAt: '', ...p,
  }
}

test('amountLeft subtracts what was paid so far', () => {
  assert.equal(amountLeft(bill()), 84.2)
  assert.equal(amountLeft(bill({ paidAmount: 42.1 })), 42.1)
  assert.equal(amountLeft(bill({ paidAmount: 0.1, amount: 0.3 })), 0.2)
  assert.equal(amountLeft(bill({ paidAmount: 100 })), 0)
  assert.equal(amountLeft(bill({ amount: null, paidAmount: 10 })), null)
  assert.equal(amountLeft(bill({ amount: -5, paidAmount: 10 })), -5)
})

test('a partial payment keeps the bill unpaid', () => {
  const b = bill()
  applyBillEdit(b, { paidAmount: 42.1 }, NOW)
  assert.equal(b.paidAmount, 42.1)
  assert.equal(b.status, 'unpaid')
  assert.equal(b.amount, 84.2)
  assert.equal(b.updatedAt, NOW)
})

test('paying the full amount marks the bill paid', () => {
  const b = bill()
  applyBillEdit(b, { paidAmount: 84.2 }, NOW)
  assert.equal(b.status, 'paid')
  assert.equal(b.paidSource, 'user')
  assert.equal(b.paidAt, NOW)
})

test('an empty or zero payment clears it', () => {
  const b = bill({ paidAmount: 10 })
  applyBillEdit(b, { paidAmount: null }, NOW)
  assert.equal(b.paidAmount, null)
  applyBillEdit(b, { paidAmount: 0 }, NOW)
  assert.equal(b.paidAmount, null)
})

test('the category can be changed', () => {
  const b = bill()
  applyBillEdit(b, { category: 'gas' }, NOW)
  assert.equal(b.category, 'gas')
})

test('edits from outside the app are rejected', () => {
  const b = bill()
  for (const edit of [{ paidAmount: -1 }, { paidAmount: Number.NaN }, { paidAmount: '5' }, { category: 'rent' }]) {
    assert.throws(() => applyBillEdit(b, edit as never, NOW))
  }
  assert.deepEqual(b, bill())
})
