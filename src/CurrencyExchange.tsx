import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeftRight, Pencil, Trash2, X } from 'lucide-react'
import { supabase } from './lib/supabase'

type Account = { id: string; institution: string; kind: string; currency: string; opening_date: string }
export type CurrencyExchange = { id: string; source_account_id: string; source_currency: string; source_amount: number; destination_account_id: string; destination_currency: string; destination_amount: number; occurred_on: string }
type FormProps = { accounts: Account[]; today: string; initial?: CurrencyExchange; onSaved: (date: string, currency: string) => void; onCancel?: () => void; onBusyChange?: (busy: boolean) => void }
const inputClass = 'mt-2 w-full min-w-0 rounded-lg border border-line bg-white px-3 py-2.5 text-base'
const accountName = (account?: Account) => account ? `${account.institution} · ${account.currency === 'UYU' ? '$' : 'u$s'}` : 'Cuenta'

export function CurrencyExchangeForm({ accounts, today, initial, onSaved, onCancel, onBusyChange }: FormProps) {
  const banks = accounts.filter(account => account.kind === 'cash')
  const [sourceId, setSourceId] = useState(initial?.source_account_id ?? banks[0]?.id ?? '')
  const source = banks.find(account => account.id === sourceId)
  const destinations = banks.filter(account => account.currency !== source?.currency)
  const [destinationId, setDestinationId] = useState(initial?.destination_account_id ?? destinations[0]?.id ?? '')
  const destination = destinations.find(account => account.id === destinationId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || busy) return
    const form = new FormData(event.currentTarget)
    const sourceAmount = Number(form.get('source_amount'))
    const destinationAmount = Number(form.get('destination_amount'))
    const date = String(form.get('occurred_on') ?? '')
    if (!source || !destination || !date || date < source.opening_date || date < destination.opening_date || date > today ||
      ![sourceAmount, destinationAmount].every(amount => Number.isFinite(amount) && amount > 0 && amount <= 100000000)) {
      setError('Revisa las cuentas, los importes y la fecha del cambio.')
      return
    }
    setBusy(true)
    onBusyChange?.(true)
    setError('')
    try {
      const payload = { source_account_id: source.id, source_currency: source.currency, source_amount: sourceAmount, destination_account_id: destination.id, destination_currency: destination.currency, destination_amount: destinationAmount, occurred_on: date }
      const result = initial
        ? await supabase.from('currency_exchanges').update(payload).eq('id', initial.id).select('id').single()
        : await supabase.from('currency_exchanges').insert(payload).select('id').single()
      if (result.error || !result.data) throw result.error ?? new Error('not_saved')
      onSaved(date, destination.currency)
    } catch (saveError) {
      console.error('Error al guardar cambio de moneda:', saveError)
      setError('No se pudo guardar el cambio. Comprueba la conexión y que currency-exchanges.sql esté aplicado en Supabase.')
    } finally { setBusy(false); onBusyChange?.(false) }
  }

  return <form onSubmit={save} className="mt-5 space-y-4">
    <fieldset disabled={busy} className="space-y-4 disabled:opacity-60">
      <label className="block text-sm">Cuenta de origen<select value={sourceId} required onChange={event => {
        const nextSource = banks.find(account => account.id === event.target.value)
        setSourceId(event.target.value)
        setDestinationId(banks.find(account => account.currency !== nextSource?.currency)?.id ?? '')
      }} className={inputClass}><option value="">Selecciona cuenta de origen</option>{banks.map(account => <option key={account.id} value={account.id}>{accountName(account)}</option>)}</select></label>
      <label className="block text-sm">Cuenta de destino<select value={destinationId} required onChange={event => setDestinationId(event.target.value)} className={inputClass}><option value="">Selecciona cuenta de destino</option>{destinations.map(account => <option key={account.id} value={account.id}>{accountName(account)}</option>)}</select></label>
      {destinations.length === 0 && <p className="text-xs text-muted">Necesitas una cuenta bancaria en cada moneda para registrar el cambio.</p>}
      <label className="block text-sm">Importe entregado ({source?.currency === 'USD' ? 'u$s' : '$'})<input name="source_amount" type="number" min="0.01" max="100000000" step="0.01" required defaultValue={initial?.source_amount} className={inputClass} /></label>
      <label className="block text-sm">Importe recibido ({destination?.currency === 'USD' ? 'u$s' : '$'})<input name="destination_amount" type="number" min="0.01" max="100000000" step="0.01" required defaultValue={initial?.destination_amount} className={inputClass} /></label>
      <label className="block text-sm">Fecha del cambio<input name="occurred_on" type="date" min={[source?.opening_date, destination?.opening_date].filter((date): date is string => Boolean(date)).sort().at(-1)} max={today} defaultValue={initial?.occurred_on ?? today} required className={inputClass} /></label>
      <p className="text-xs text-muted">Se restará el importe entregado y se sumará el recibido, sin contar como ingreso ni gasto.</p>
      <div className="flex justify-end gap-3">{onCancel && <button type="button" onClick={onCancel} className="rounded-lg border border-line px-3 py-2 text-sm">Cancelar</button>}<button disabled={!destination} className="rounded-lg bg-[#293e31] px-4 py-2 text-sm text-white disabled:opacity-40">{busy ? 'Guardando…' : 'Guardar cambio'}</button></div>
    </fieldset>
    {error && <p role="alert" className="text-sm text-[#b4452d]">{error}</p>}
  </form>
}

export function CurrencyExchangeMovement({ accounts, exchange, today, money, onChanged }: { accounts: Account[]; exchange: CurrencyExchange; today: string; money: (amount: number, unit?: string) => string; onChanged: () => void }) {
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    if (!supabase || busy) return
    setBusy(true)
    setError('')
    try {
      const { data, error: deleteError } = await supabase.from('currency_exchanges').delete().eq('id', exchange.id).select('id').single()
      if (deleteError || !data) throw deleteError ?? new Error('not_deleted')
      setDeleting(false)
      onChanged()
    } catch (deleteError) {
      console.error('Error al eliminar cambio de moneda:', deleteError)
      setError('No se pudo eliminar el cambio. Actualiza los datos e inténtalo nuevamente.')
    } finally { setBusy(false) }
  }

  return <article className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-white p-3">
    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#fce9e5] text-[#b4452d]"><ArrowLeftRight size={17} /></span>
    <div className="min-w-0 flex-1"><h3 className="text-sm font-medium">Cambio de moneda</h3><p className="mt-1 text-[11px] text-muted">{accountName(accounts.find(account => account.id === exchange.source_account_id))} → {accountName(accounts.find(account => account.id === exchange.destination_account_id))} · {new Date(`${exchange.occurred_on}T12:00:00`).toLocaleDateString('es-UY')}</p></div>
    <strong className="text-xs font-semibold">{money(Number(exchange.source_amount), exchange.source_currency)} → {money(Number(exchange.destination_amount), exchange.destination_currency)}</strong>
    <button type="button" aria-label="Editar cambio de moneda" onClick={() => { setError(''); setEditing(true) }} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-mint"><Pencil size={16} /></button>
    <button type="button" aria-label="Eliminar cambio de moneda" onClick={() => { setError(''); setDeleting(true) }} className="grid size-9 place-items-center rounded-lg text-[#b4452d] hover:bg-[#fce9e5]"><Trash2 size={16} /></button>
    {(editing || deleting) && <div className="fixed inset-0 z-50 overflow-y-auto bg-ink/35 px-5 py-8"><section role={deleting ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby="exchange-title" className="mx-auto w-full max-w-md rounded-lg bg-paper p-6 shadow-xl">
      <div className="flex items-center justify-between"><h2 id="exchange-title" className="font-display text-xl">{deleting ? 'Eliminar cambio' : 'Editar cambio de moneda'}</h2><button disabled={busy} aria-label="Cerrar" onClick={() => { setEditing(false); setDeleting(false) }} className="p-2"><X size={20} /></button></div>
      {editing ? <CurrencyExchangeForm accounts={accounts} today={today} initial={exchange} onBusyChange={setBusy} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); onChanged() }} /> : <><p className="mt-4 text-sm text-muted">Se revertirán los saldos de ambas cuentas. No se puede deshacer.</p><div className="mt-5 flex justify-end gap-3"><button disabled={busy} onClick={() => setDeleting(false)} className="rounded-lg border border-line px-3 py-2 text-sm">Cancelar</button><button disabled={busy} onClick={() => void remove()} className="rounded-lg bg-[#b4452d] px-3 py-2 text-sm text-white">{busy ? 'Eliminando…' : 'Eliminar'}</button></div></>}
      {error && <p role="alert" className="mt-4 text-sm text-[#b4452d]">{error}</p>}
    </section></div>}
  </article>
}
