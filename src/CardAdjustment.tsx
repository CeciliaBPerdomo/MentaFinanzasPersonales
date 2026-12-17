import { useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from './lib/supabase'

export type CardAdjustment = { id: string; account_id: string; currency: string; statement_period: string; amount: number }
type Props = { accountId?: string; currency: string; period?: string; adjustment?: CardAdjustment; ready: boolean; money: (amount: number, currency?: string) => string; onChanged: () => void }

export default function CardAdjustment({ accountId, currency, period, adjustment, ready, money, onChanged }: Props) {
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || busy || !accountId || !period || !ready) return
    const form = new FormData(event.currentTarget)
    const amount = Number(form.get('amount'))
    if (!Number.isFinite(amount) || Math.abs(amount) > 100000000) {
      setError('Ingresa un ajuste válido entre −100.000.000 y 100.000.000.')
      return
    }
    setBusy(true)
    setError('')
    try {
      if (amount === 0) {
        if (adjustment) {
          const result = await supabase.from('card_adjustments').delete().eq('id', adjustment.id).select('id').single()
          if (result.error || !result.data) throw result.error ?? new Error('not_deleted')
        }
      } else {
        const result = await supabase.from('card_adjustments').upsert({ account_id: accountId, currency, statement_period: period, amount }, { onConflict: 'user_id,account_id,statement_period' }).select('id').single()
        if (result.error || !result.data) throw result.error ?? new Error('not_saved')
      }
      setEditing(false)
      onChanged()
    } catch (saveError) {
      console.error('Error al guardar ajuste de tarjeta:', saveError)
      setError('No se pudo guardar el ajuste. Comprueba la conexión y que card-adjustments.sql esté aplicado en Supabase.')
    } finally { setBusy(false) }
  }

  return <div className="mt-2">
    {ready && accountId && period ? <button type="button" onClick={() => { setError(''); setEditing(true) }} className="text-xs">Ajuste: {money(Number(adjustment?.amount ?? 0), currency)} · Editar</button> : <p className="text-xs text-muted">{!ready ? 'Ejecuta card-adjustments.sql para habilitar ajustes.' : !accountId ? 'No hay tarjeta en esta moneda.' : 'Agrega un cierre para este mes para ajustar.'}</p>}
    {editing && <div className="fixed inset-0 z-50 overflow-y-auto bg-ink/35 px-5 py-8"><section role="dialog" aria-modal="true" aria-labelledby={`adjustment-title-${currency}`} className="mx-auto w-full max-w-md rounded-lg bg-paper p-6 shadow-xl">
      <h2 id={`adjustment-title-${currency}`} className="font-display text-xl">Ajuste de Visa · {currency === 'UYU' ? 'Pesos' : 'Dólares'}</h2>
      <form onSubmit={save} className="mt-4 space-y-4">
        <label className="block text-sm">Ajuste<input name="amount" type="number" step="0.01" min="-100000000" max="100000000" required defaultValue={adjustment?.amount ?? 0} className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-base" /></label>
        <p className="text-xs text-muted">Usa un importe positivo para aumentar la deuda o negativo para reducirla. Ingresa cero para quitar el ajuste. No se registra como gasto.</p>
        <div className="flex justify-end gap-3"><button type="button" disabled={busy} onClick={() => setEditing(false)} className="rounded-lg border border-line px-3 py-2 text-sm">Cancelar</button><button disabled={busy} className="rounded-lg bg-[#293e31] px-3 py-2 text-sm text-white">{busy ? 'Guardando…' : 'Guardar ajuste'}</button></div>
      </form>
      {error && <p role="alert" className="mt-4 text-sm text-[#b4452d]">{error}</p>}
    </section></div>}
  </div>
}
