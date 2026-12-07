import { useState } from 'react'
import type { FormEvent } from 'react'
import { CreditCard, Pencil, Trash2, X } from 'lucide-react'
import { supabase } from './lib/supabase'
import type { CardPayment } from './lib/cardPayments'

type Account = { id: string; institution: string; kind: string; currency: string; opening_date: string }
type Props = { accounts: Account[]; payment: CardPayment; money: (amount: number, unit?: string) => string; onChanged: () => void }
const localDate = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }

export default function CardPaymentMovement({ accounts, payment, money, onChanged }: Props) {
  const [deleting, setDeleting] = useState<CardPayment | null>(null)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const today = localDate()
  const banks = accounts.filter(account => account.kind === 'cash' && account.currency === payment.currency)
  const cards = accounts.filter(account => account.kind === 'credit' && account.currency === payment.currency)
  const minDate = [banks.find(account => account.id === payment.source_account_id)?.opening_date, cards.find(account => account.id === payment.card_account_id)?.opening_date].filter((date): date is string => Boolean(date)).sort().at(-1)

  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || busy) return
    const form = new FormData(event.currentTarget)
    const sourceId = String(form.get('source_account_id') ?? '')
    const cardId = String(form.get('card_account_id') ?? '')
    const amount = Number(form.get('amount'))
    const occurredOn = String(form.get('occurred_on') ?? '')
    const source = banks.find(account => account.id === sourceId)
    const card = cards.find(account => account.id === cardId)
    const selectedMinDate = source && card ? [source.opening_date, card.opening_date].sort().at(-1) ?? '' : ''
    if (!source || !card || source.id === card.id || !Number.isFinite(amount) || amount <= 0 || amount > 100000000 || !occurredOn || occurredOn < selectedMinDate || occurredOn > today) {
      setError('Revisa las cuentas, el importe y la fecha del pago.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const { data, error: updateError } = await supabase.from('card_payments').update({ source_account_id: source.id, card_account_id: card.id, currency: source.currency, amount, occurred_on: occurredOn }).eq('id', payment.id).select('id').single()
      if (updateError || !data) throw updateError ?? new Error('not_updated')
      setEditing(false)
      onChanged()
    } catch {
      setError('No se pudo guardar el cambio. Verifica que aplicaste la actualización de permisos card-payments-edit.sql en Supabase.')
    } finally { setBusy(false) }
  }

  async function remove() {
    if (!supabase || !deleting || busy) return
    setBusy(true)
    setError('')
    try {
      const { error: deleteError } = await supabase.from('card_payments').delete().eq('id', deleting.id).select('id').single()
      if (deleteError) throw deleteError
      setDeleting(null)
      onChanged()
    } catch {
      setError('No se pudo confirmar la eliminación. Actualiza los datos antes de repetirlo.')
    } finally { setBusy(false) }
  }

  return <article className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-white p-3">
    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#fce9e5] text-[#b4452d]"><CreditCard size={17} /></span>
    <div className="min-w-0 flex-1"><h3 className="wrap-break-word text-sm font-medium">Pago de tarjeta</h3><p className="mt-1 text-[11px] text-muted">{accounts.find(account => account.id === payment.source_account_id)?.institution ?? 'Banco'} → {accounts.find(account => account.id === payment.card_account_id)?.institution ?? 'Tarjeta'} · {new Date(`${payment.occurred_on}T12:00:00`).toLocaleDateString('es-UY')}</p></div>
    <strong className="text-xs font-semibold text-[#b4452d]">−{money(Number(payment.amount), payment.currency)}</strong><button title="Editar pago" aria-label={`Editar pago del ${payment.occurred_on}`} onClick={() => { setError(''); setEditing(true) }} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-[#fce9e5] hover:text-[#b4452d]"><Pencil size={16} /></button><button title="Eliminar pago" aria-label={`Eliminar pago del ${payment.occurred_on}`} onClick={() => { setError(''); setDeleting(payment) }} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-[#fce9e5] hover:text-[#b4452d]"><Trash2 size={16} /></button>
    {editing && <div className="fixed inset-0 z-40 overflow-y-auto bg-ink/35 px-5 py-8"><section role="dialog" aria-modal="true" aria-labelledby="payment-edit-title" className="mx-auto w-full max-w-md rounded-lg bg-paper p-6 shadow-xl"><div className="flex items-center justify-between gap-3"><h2 id="payment-edit-title" className="font-display text-xl">Editar pago de tarjeta</h2><button disabled={busy} aria-label="Cerrar edición del pago" onClick={() => setEditing(false)} className="p-2"><X size={20} /></button></div><form onSubmit={update} className="mt-4 space-y-4"><label className="block text-sm">Cuenta de origen<select name="source_account_id" defaultValue={payment.source_account_id} required className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base">{banks.map(account => <option key={account.id} value={account.id}>{account.institution} · {account.currency}</option>)}</select></label><label className="block text-sm">Tarjeta<select name="card_account_id" defaultValue={payment.card_account_id} required className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base">{cards.map(account => <option key={account.id} value={account.id}>{account.institution === 'BBVA' ? 'Visa BBVA' : account.institution} · {account.currency}</option>)}</select></label><label className="block text-sm">Importe ({payment.currency === 'UYU' ? '$' : 'u$s'})<input name="amount" type="number" min="0.01" max="100000000" step="0.01" defaultValue={payment.amount} required className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base" /></label><label className="block text-sm">Fecha<input name="occurred_on" type="date" min={minDate} max={today} defaultValue={payment.occurred_on} required className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base" /></label><div className="flex justify-end gap-3"><button type="button" disabled={busy} onClick={() => setEditing(false)} className="rounded-lg border border-line px-3 py-2 text-sm">Cancelar</button><button disabled={busy} className="rounded-lg bg-[#293e31] px-3 py-2 text-sm text-white">{busy ? 'Guardando…' : 'Guardar cambios'}</button></div></form>{error && <p role="alert" className="mt-4 text-sm text-[#b4452d]">{error}</p>}</section></div>}
    {deleting && <div className="fixed inset-0 z-40 overflow-y-auto bg-ink/35 px-5 py-8"><section role="dialog" aria-modal="true" aria-labelledby="payment-dialog-title" className="mx-auto w-full max-w-md rounded-lg bg-paper p-6 shadow-xl"><div className="flex items-center justify-between gap-3"><h2 id="payment-dialog-title" className="font-display text-xl">Eliminar pago</h2><button disabled={busy} aria-label="Cerrar pago de tarjeta" onClick={() => setDeleting(null)} className="p-2"><X size={20} /></button></div>
      <p className="mt-4 text-sm">{money(Number(deleting.amount), deleting.currency)}</p><p className="mt-3 text-sm text-muted">Se devolverá el importe al saldo calculado del banco y aumentará nuevamente la deuda calculada de la tarjeta. Las compras y cuotas no se borran. No se puede deshacer.</p><div className="mt-5 flex justify-end gap-3"><button disabled={busy} onClick={() => setDeleting(null)} className="rounded-lg border border-line px-3 py-2 text-sm">Cancelar</button><button disabled={busy} onClick={() => void remove()} className="rounded-lg bg-[#b4452d] px-3 py-2 text-sm text-white">{busy ? 'Eliminando…' : 'Eliminar pago'}</button></div>
      {error && <p role="alert" className="mt-4 text-sm text-[#b4452d]">{error}</p>}
    </section></div>}
  </article>
}