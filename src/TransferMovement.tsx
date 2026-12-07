import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeftRight, Pencil, Trash2, X } from 'lucide-react'
import { supabase } from './lib/supabase'

type Account = { id: string; institution: string; kind: string; currency: string; opening_date: string }
type Transfer = { id: string; source_account_id: string; destination_account_id: string; currency: string; amount: number; occurred_on: string }
type Props = { accounts: Account[]; transfer: Transfer; money: (amount: number, unit?: string) => string; onChanged: () => void }
const today = () => new Date().toLocaleDateString('en-CA')
const accountName = (account?: Account) => account ? `${account.institution} · ${account.currency === 'UYU' ? '$' : 'u$s'}` : 'Cuenta'

export default function TransferMovement({ accounts, transfer, money, onChanged }: Props) {
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sourceId, setSourceId] = useState(transfer.source_account_id)
  const [destinationId, setDestinationId] = useState(transfer.destination_account_id)
  const banks = accounts.filter(account => account.kind === 'cash' && account.currency === transfer.currency)
  const minDate = [banks.find(account => account.id === sourceId)?.opening_date, banks.find(account => account.id === destinationId)?.opening_date].filter((date): date is string => Boolean(date)).sort().at(-1)

  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || busy) return
    const form = new FormData(event.currentTarget)
    const sourceId = String(form.get('source_account_id') ?? '')
    const destinationId = String(form.get('destination_account_id') ?? '')
    const amount = Number(form.get('amount'))
    const occurredOn = String(form.get('occurred_on') ?? '')
    const source = banks.find(account => account.id === sourceId)
    const destination = banks.find(account => account.id === destinationId)
    if (!source || !destination || source.id === destination.id || amount <= 0 || amount > 100000000 || !Number.isFinite(amount) || !occurredOn || occurredOn < source.opening_date || occurredOn < destination.opening_date || occurredOn > today()) {
      setError('Revisa las cuentas, el importe y la fecha de la transferencia.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const { data, error: updateError } = await supabase.from('transfers').update({ source_account_id: source.id, destination_account_id: destination.id, currency: source.currency, amount, occurred_on: occurredOn }).eq('id', transfer.id).select('id').single()
      if (updateError || !data) throw updateError ?? new Error('not_updated')
      setEditing(false)
      onChanged()
    } catch {
      setError('No se pudo actualizar la transferencia. Comprueba que transfers.sql esté aplicado en Supabase.')
    } finally { setBusy(false) }
  }

  async function remove() {
    if (!supabase || busy) return
    setBusy(true)
    setError('')
    try {
      const { data, error: deleteError } = await supabase.from('transfers').delete().eq('id', transfer.id).select('id').single()
      if (deleteError || !data) throw deleteError ?? new Error('not_deleted')
      setDeleting(false)
      onChanged()
    } catch {
      setError('No se pudo eliminar la transferencia. Actualiza los datos e inténtalo nuevamente.')
    } finally { setBusy(false) }
  }

  return <article className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-white p-3">
    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#fce9e5] text-[#b4452d]"><ArrowLeftRight size={17} /></span>
    <div className="min-w-0 flex-1"><h3 className="wrap-break-word text-sm font-medium">Transferencia entre cuentas</h3><p className="mt-1 text-[11px] text-muted">{accountName(accounts.find(account => account.id === transfer.source_account_id))} → {accountName(accounts.find(account => account.id === transfer.destination_account_id))} · {new Date(`${transfer.occurred_on}T12:00:00`).toLocaleDateString('es-UY')}</p></div>
    <strong className="text-xs font-semibold text-[#b4452d]">{money(Number(transfer.amount), transfer.currency)}</strong>
    <button type="button" title="Editar transferencia" aria-label={`Editar transferencia del ${transfer.occurred_on}`} onClick={() => { setError(''); setEditing(true) }} className="grid size-9 place-items-center rounded-lg text-[#b4452d] hover:bg-[#fce9e5]"><Pencil size={16} /></button>
    <button type="button" title="Eliminar transferencia" aria-label={`Eliminar transferencia del ${transfer.occurred_on}`} onClick={() => { setError(''); setDeleting(true) }} className="grid size-9 place-items-center rounded-lg text-[#b4452d] hover:bg-[#fce9e5]"><Trash2 size={16} /></button>
    {(editing || deleting) && <div className="fixed inset-0 z-50 overflow-y-auto bg-ink/35 px-5 py-8"><section role={deleting ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby="transfer-title" className="mx-auto w-full max-w-md rounded-lg bg-paper p-6 shadow-xl"><div className="flex items-center justify-between gap-3"><h2 id="transfer-title" className="font-display text-xl">{deleting ? 'Eliminar transferencia' : 'Editar transferencia'}</h2><button disabled={busy} aria-label="Cerrar" onClick={() => { setEditing(false); setDeleting(false) }} className="p-2"><X size={20} /></button></div>
      {editing ? <form onSubmit={update} className="mt-4 space-y-4"><label className="block text-sm">Cuenta de origen<select name="source_account_id" value={sourceId} onChange={event => setSourceId(event.target.value)} required className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base">{banks.map(account => <option key={account.id} value={account.id}>{accountName(account)}</option>)}</select></label><label className="block text-sm">Cuenta de destino<select name="destination_account_id" value={destinationId} onChange={event => setDestinationId(event.target.value)} required className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base">{banks.map(account => <option key={account.id} value={account.id}>{accountName(account)}</option>)}</select></label><label className="block text-sm">Importe ({transfer.currency === 'UYU' ? '$' : 'u$s'})<input name="amount" type="number" min="0.01" max="100000000" step="0.01" defaultValue={transfer.amount} required className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base" /></label><label className="block text-sm">Fecha<input name="occurred_on" type="date" min={minDate} max={today()} defaultValue={transfer.occurred_on} required className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base" /></label><div className="flex justify-end gap-3"><button type="button" disabled={busy} onClick={() => setEditing(false)} className="rounded-lg border border-line px-3 py-2 text-sm">Cancelar</button><button disabled={busy} className="rounded-lg bg-[#293e31] px-3 py-2 text-sm text-white">{busy ? 'Guardando…' : 'Guardar cambios'}</button></div></form> : <><p className="mt-4 text-sm">Se quitará el importe de la cuenta de origen y de destino, revirtiendo los saldos de esta transferencia. No afectará ingresos ni gastos.</p><div className="mt-5 flex justify-end gap-3"><button disabled={busy} onClick={() => setDeleting(false)} className="rounded-lg border border-line px-3 py-2 text-sm">Cancelar</button><button disabled={busy} onClick={() => void remove()} className="rounded-lg bg-[#b4452d] px-3 py-2 text-sm text-white">{busy ? 'Eliminando…' : 'Eliminar'}</button></div></>}
      {error && <p role="alert" className="mt-4 text-sm text-[#b4452d]">{error}</p>}</section></div>}
  </article>
}
