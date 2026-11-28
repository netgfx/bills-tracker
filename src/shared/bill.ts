import type { Bill, BillCategory, BillEdit } from './types'

/** Every category, checked by the compiler against BillCategory. */
const CATEGORIES = { electricity: true, phone: true, gas: true, other: true } satisfies Record<BillCategory, true>

/** A zero or credit statement: worth seeing so you know the bill came, but nothing to pay. */
export function isNothingToPay(b: Pick<Bill, 'amount'>): boolean {
  return b.amount != null && b.amount <= 0
}

const cents = (n: number) => Math.round(n * 100) / 100

/** What's still to pay after the payments recorded in the app. */
export function amountLeft(b: Pick<Bill, 'amount' | 'paidAmount'>): number | null {
  if (b.amount == null || b.amount <= 0 || !b.paidAmount) return b.amount
  return Math.max(0, cents(b.amount - b.paidAmount))
}

/** Applies an edit made in the app. It arrives over IPC, so anything unexpected is rejected before the bill changes. */
export function applyBillEdit(b: Bill, edit: BillEdit, now: string): void {
  const { category, paidAmount } = edit
  if ('category' in edit && !(typeof category === 'string' && Object.hasOwn(CATEGORIES, category))) {
    throw new Error('Unknown category')
  }
  if (paidAmount != null && (typeof paidAmount !== 'number' || !Number.isFinite(paidAmount) || paidAmount < 0)) {
    throw new Error('Invalid amount')
  }
  if (category) b.category = category
  if ('paidAmount' in edit) {
    b.paidAmount = paidAmount ? cents(paidAmount) : null
    if (b.status === 'unpaid' && b.paidAmount && amountLeft(b) === 0) {
      b.status = 'paid'
      b.paidAt = now
      b.paidSource = 'user'
    }
  }
  b.updatedAt = now
}

/**
 * Opens the bill's own email. The connector's viewUrl ("#all/thread-f:…|msg-f:…") lands on the
 * inbox once the "|" is escaped on the way to the browser, so link by the Gmail message id instead.
 * The account goes in ?authuser=: Gmail redirects that to the right /u/N/ slot, whereas an email
 * address in the /u/ path itself fails with "Temporary Error (404)".
 */
export function gmailEmailUrl(b: Pick<Bill, 'gmailMessageIds' | 'gmailViewUrl'>): string | null {
  const id = b.gmailMessageIds[0]
  if (!id || !/^[0-9a-f]+$/i.test(id)) return b.gmailViewUrl
  let authuser: string | null = null
  try {
    authuser = b.gmailViewUrl ? new URL(b.gmailViewUrl).searchParams.get('authuser') : null
  } catch {
    // Malformed viewUrl: the first signed-in account is the best guess.
  }
  if (authuser && /^[^/?#\s]+$/.test(authuser)) {
    return `https://mail.google.com/mail/?authuser=${encodeURIComponent(authuser).replace(/%40/g, '@')}#all/${id}`
  }
  return `https://mail.google.com/mail/u/0/#all/${id}`
}

/** Links come from email content, so only plain https links without embedded credentials are kept. */
export function safeHttpsUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  try {
    const u = new URL(raw.trim())
    if (u.protocol !== 'https:' || u.username || u.password || u.href.length > 2048) return null
    return u.href
  } catch {
    return null
  }
}

export const safePaymentUrl = safeHttpsUrl
