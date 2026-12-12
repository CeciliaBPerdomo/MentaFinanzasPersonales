import { useState } from 'react'
import { CreditCard, X } from 'lucide-react'
import AddStatement from './AddStatement'
import AmountBars from './AmountBars'
import { installmentSchedule } from './lib/installments'
import type { InstallmentPurchase } from './lib/installments'

export type CreditStatement = { id: string; period: string; closing_on: string; due_on: string }
type Purchase = InstallmentPurchase & { id: string; name: string; currency: string; occurred_on: string }
type Props = { statements: CreditStatement[]; purchases: Purchase[]; currency: string; today: string; money: (amount: number, currency?: string) => string; onStatementSaved: () => void }
const dateLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('es-UY')
const periodLabel = (period: string) => new Date(`${period}T12:00:00`).toLocaleDateString('es-UY', { month: 'long', year: 'numeric' })

export default function VisaSummary({ statements, purchases, today, money, onStatementSaved }: Props) {
  const [chosenPeriod, setChosenPeriod] = useState('')
  const [futureDetail, setFutureDetail] = useState<{ period: string; currency: string } | null>(null)
  const selectedPeriod = chosenPeriod || statements.find(statement => statement.closing_on >= today)?.period || statements.at(-1)?.period || ''
  const statement = statements.find(item => item.period === selectedPeriod)

  return (
    <section aria-labelledby="visa-summary-title" className="mb-8 border-t border-line py-5">
      <div className="mb-4 flex justify-end"><AddStatement onSaved={period => { setChosenPeriod(period); onStatementSaved() }} /></div>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="visa-summary-title" className="flex items-center gap-2 font-display text-xl"><CreditCard size={19} /> Visa BBVA · Cuotas por cierre</h2><select aria-label="Estado de cuenta de Visa" value={selectedPeriod} onChange={event => setChosenPeriod(event.target.value)} className="max-w-full rounded-lg border border-line bg-white px-3 py-2 text-sm">{statements.map(item => <option key={item.id} value={item.period}>{periodLabel(item.period)}</option>)}</select></div>
      {statement ? <>
        <p className="mt-3 text-xs text-muted">Cierre {dateLabel(statement.closing_on)} · Vencimiento {dateLabel(statement.due_on)}</p>
        <div className="mt-4 grid min-w-0 gap-5 lg:grid-cols-2">
        {(['UYU', 'USD'] as const).map(currency => {
          const currencyPurchases = purchases.filter(purchase => purchase.currency === currency)
          const installments = currencyPurchases.flatMap(purchase => installmentSchedule(purchase).map(installment => ({ ...installment, purchase })))
          const current = installments.filter(installment => installment.period === selectedPeriod).sort((first, second) => second.purchase.occurred_on.localeCompare(first.purchase.occurred_on) || second.purchase.id.localeCompare(first.purchase.id))
          const total = current.reduce((sum, installment) => sum + installment.cents, 0) / 100
          const merchants = new Map<string, { name: string; cents: number }>()
          for (const installment of current) {
            const name = installment.purchase.name.trim()
            const key = name.toLocaleLowerCase('es-UY')
            const merchant = merchants.get(key)
            merchants.set(key, { name: merchant?.name ?? name, cents: (merchant?.cents ?? 0) + installment.cents })
          }
          const future = new Map<string, number>()
          for (const installment of installments) {
            if (installment.period > selectedPeriod) future.set(installment.period, (future.get(installment.period) ?? 0) + installment.cents)
          }
          const detailInstallments = futureDetail?.currency === currency
            ? installments.filter(installment => installment.period === futureDetail.period).sort((first, second) => second.purchase.occurred_on.localeCompare(first.purchase.occurred_on) || second.purchase.id.localeCompare(first.purchase.id))
            : []
          const unassigned = currencyPurchases.filter(purchase => !purchase.first_statement_period).length
          return <section key={currency} aria-label={`Cuotas en ${currency === 'UYU' ? 'pesos' : 'dólares'}`} className="min-w-0 border-t border-line pt-3 lg:row-span-3 lg:grid lg:grid-rows-subgrid">
        <div>
        <p className="mt-4 text-xs text-muted">Estimado de compras registradas · {currency === 'UYU' ? 'Pesos' : 'Dólares'}</p><p className="mt-1 wrap-break-word text-2xl font-semibold">{money(total, currency)}</p>
        <ul className="mt-4 divide-y divide-line">{current.map(installment => <li key={`${installment.purchase.id}_${installment.number}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span className="min-w-0 wrap-break-word">{installment.purchase.name} <span className="text-xs text-muted">· {installment.number}/{installment.purchase.installment_count}</span></span><strong className="font-medium">{money(installment.cents / 100, currency)}</strong></li>)}</ul>
        {current.length === 0 && <p className="mt-3 text-sm text-muted">No hay cuotas asignadas a este cierre en esta moneda.</p>}
        </div>
        <AmountBars title={`Gastos por comercio · ${currency === 'UYU' ? 'Pesos' : 'Dólares'}`} entries={[...merchants.values()].sort((first, second) => second.cents - first.cents).map(merchant => ({ name: merchant.name, amount: merchant.cents / 100 }))} money={amount => money(amount, currency)} collapsible />
        <div>
        {future.size > 0 && <details className="mt-4"><summary className="cursor-pointer py-2 text-sm font-medium">Cuotas de cierres posteriores</summary><ul className="divide-y divide-line">{[...future.entries()].sort(([first], [second]) => first.localeCompare(second)).map(([period, amount]) => {
          const knownStatement = statements.find(item => item.period === period)
          return <li key={period} className="py-3 text-xs"><button type="button" onClick={() => setFutureDetail({ period, currency })} aria-label={`Ver gastos de ${periodLabel(period)} en ${currency}`} className="flex w-full flex-wrap justify-between gap-2 text-left"><span className="capitalize">{periodLabel(period)}<span className="mt-1 block normal-case text-muted">{knownStatement ? `Cierra ${dateLabel(knownStatement.closing_on)} · Vence ${dateLabel(knownStatement.due_on)}` : 'Fechas de cierre y vencimiento por confirmar'}</span></span><span className="font-medium">{money(amount / 100, currency)}</span></button></li>
        })}</ul></details>}
        {futureDetail?.currency === currency && <div className="fixed inset-0 z-50 overflow-y-auto bg-ink/45 px-4 py-8" onMouseDown={event => { if (event.target === event.currentTarget) setFutureDetail(null) }}><section role="dialog" aria-modal="true" aria-labelledby="future-installments-title" className="mx-auto w-full max-w-lg rounded-xl bg-paper p-5 shadow-xl sm:p-6"><div className="flex items-start justify-between gap-3"><div><h2 id="future-installments-title" className="font-display text-xl">Gastos de {periodLabel(futureDetail.period)}</h2><p className="mt-1 text-xs text-muted">Cuotas incluidas en este cierre · {currency === 'UYU' ? 'Pesos' : 'Dólares'}</p></div><button type="button" aria-label="Cerrar detalle de gastos" onClick={() => setFutureDetail(null)} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-white"><X size={19} /></button></div><ul className="mt-4 divide-y divide-line">{detailInstallments.map(installment => <li key={`${installment.purchase.id}_${installment.number}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span className="min-w-0"><span className="block wrap-break-word font-medium">{installment.purchase.name}</span><span className="mt-1 block text-xs text-muted">Cuota {installment.number}/{installment.purchase.installment_count} · Compra del {dateLabel(installment.purchase.occurred_on)}</span></span><strong className="shrink-0">{money(installment.cents / 100, currency)}</strong></li>)}</ul>{detailInstallments.length === 0 && <p className="mt-4 text-sm text-muted">No se encontraron gastos para este mes.</p>}<div className="mt-4 flex justify-end border-t border-line pt-4"><strong className="text-sm">Total: {money(detailInstallments.reduce((sum, installment) => sum + installment.cents, 0) / 100, currency)}</strong></div></section></div>}
        {unassigned > 0 && <p className="mt-2 text-xs text-[#b4452d]">Compras anteriores sin cierre asignado: {unassigned}.</p>}
        </div>
          </section>
        })}
        </div>
      </> : <p className="mt-4 text-sm text-muted">No hay cierres registrados.</p>}
    </section>
  )
}