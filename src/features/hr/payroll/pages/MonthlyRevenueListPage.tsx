import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Select, Spinner } from '@/components/ui'
import { EmptyState, LoadError, ReportTable, type ReportTableColumn, TableSkeleton } from '@/components/shared'
import { OUTLETS } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import { formatCurrency } from '@/utils'
import { useLoadState, useToast } from '@/hooks'
import * as revenueService from '../revenueService'
import { ALL_OUTLETS_ID } from '../revenueService'
import type { MonthlyRevenue } from '@/types'

const OUTLET_NAMES: Record<string, string> = {
  ...Object.fromEntries(OUTLETS.map((o) => [o.id, o.name])),
  get [ALL_OUTLETS_ID]() { return tx('All Outlets (Total)') },
}

const COLUMNS: ReportTableColumn<MonthlyRevenue>[] = [
  { get header() { return tx('Outlet') }, value: (r) => OUTLET_NAMES[r.outletId] ?? r.outletId },
  { get header() { return tx('Period') }, value: (r) => r.periodMonth },
  { get header() { return tx('Revenue') }, value: (r) => formatCurrency(r.amount), align: 'right' },
  { get header() { return tx('Updated By') }, value: (r) => r.updatedBy },
]

/** Manual monthly entry — no POS integration exists to source this automatically. */
export function MonthlyRevenueListPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const [records, setRecords] = useState<MonthlyRevenue[] | null>(null)
  const [outletId, setOutletId] = useState(OUTLETS[0]?.id ?? '')
  const [periodMonth, setPeriodMonth] = useState('')
  const [amount, setAmount] = useState('')
  const [saving, setSaving] = useState(false)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    return revenueService.subscribeToMonthlyRevenue(setRecords, fail)
  }, [attempt, fail])

  async function handleSave() {
    const parsedAmount = Number(amount)
    if (!periodMonth || Number.isNaN(parsedAmount) || parsedAmount < 0) {
      toast.error(tx('Enter a period month and a non-negative amount.'))
      return
    }
    setSaving(true)
    try {
      await revenueService.recordMonthlyRevenue({ outletId, periodMonth, amount: parsedAmount })
      toast.success(tx('Revenue recorded.'))
      setAmount('')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not save that revenue figure.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate('/hr/payroll')} aria-label={tx('Back')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Monthly Revenue')}</h1>
          <p className="text-sm text-muted-foreground">{tx('One figure per outlet per month, entered by hand.')}</p>
        </div>
      </div>

      {/* Read-denied roles see only the message below. */}
      {failure !== 'denied' && (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Record revenue')}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="outlet">{tx('Outlet')}</Label>
              <Select id="outlet" value={outletId} onChange={(e) => setOutletId(e.target.value)}>
                {OUTLETS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
                <option value={ALL_OUTLETS_ID}>{tx('All Outlets (Total)')}</option>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="period">{tx('Month')}</Label>
              <Input id="period" type="month" value={periodMonth} onChange={(e) => setPeriodMonth(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="amount">{tx('Amount (IDR)')}</Label>
              <Input id="amount" type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="sm:col-span-3 flex justify-end">
              <Button disabled={saving} onClick={() => void handleSave()}>
                {saving ? <Spinner className="h-4 w-4" /> : tx('Save')}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {failure ? (
        <LoadError
          failure={failure}
          onRetry={retry}
          deniedText={tx('Monthly revenue is limited to HR Manager, General Manager, Director and Super Admin.')}
        />
      ) : records === null ? (
        <TableSkeleton columns={3} />
      ) : records.length === 0 ? (
        <EmptyState title={tx('No revenue recorded yet')} description={tx("Enter an outlet's monthly figure above to add the first one.")} />
      ) : (
        <ReportTable columns={COLUMNS} rows={records} rowKey={(r) => `${r.outletId}::${r.periodMonth}`} />
      )}
    </div>
  )
}
