import { Badge, Button } from '@/components/ui'
import { ReportTable, type ReportTableColumn } from '@/components/shared'
import { STATUTORY_COMPONENTS } from '@/constants/payroll'
import { tx, useLang, txKey } from '@/lib/i18n'
import type { PayrollComponent } from '@/types'

/**
 * §4.3 — the discretionary registry, plus the code-owned statutory rows shown
 * read-only beside it.
 *
 * Decision 2: statutory components are not editable at runtime. Listing them
 * here anyway is deliberate — the registry page is where someone goes to ask
 * "what can appear on a slip", and answering with only half the catalogue
 * would invite someone to re-create JHT as a discretionary component.
 */
export function PayrollComponentTable({
  components,
  onEdit,
}: {
  components: PayrollComponent[]
  onEdit?: (component: PayrollComponent) => void
}) {
  useLang()
  const columns: ReportTableColumn<PayrollComponent>[] = [
    { header: tx('Code'), value: (c) => <span className="font-mono text-xs">{c.code}</span> },
    { header: tx('Label (EN)'), value: (c) => c.labelEn },
    { header: tx('Label (ID)'), value: (c) => c.labelId },
    { header: tx('Type'), value: (c) => (c.type === 'earning' ? tx('Earning') : tx('Deduction')) },
    { header: tx('Order'), value: (c) => String(c.sortOrder), align: 'right' },
    {
      header: tx('Status'),
      value: (c) => <Badge variant={c.isActive ? 'success' : 'neutral'}>{c.isActive ? tx('Active') : tx('Inactive')}</Badge>,
    },
    ...(onEdit
      ? [
          {
            header: '',
            value: (c: PayrollComponent) => (
              <Button variant="ghost" size="sm" onClick={() => onEdit(c)}>
                {tx('Edit')}
              </Button>
            ),
            align: 'right' as const,
          },
        ]
      : []),
  ]

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-foreground">{tx('Discretionary components')}</h2>
        <p className="text-sm text-muted-foreground">
          {tx('Editable. Deactivating one hides it from future imports; it is never deleted, because historical payslips reference it.')}
        </p>
        <ReportTable columns={columns} rows={components} rowKey={(c) => c.id} />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-foreground">{tx('Statutory components')}</h2>
        <p className="text-sm text-muted-foreground">
          {tx('Owned by code, not editable here — their rates and bases are law. The five marked')}{' '}
          <em>{tx('employer contribution')}</em>{' '}{tx('print on both sides of the slip and net to zero.')}
        </p>
        <ReportTable columns={STATUTORY_COLUMNS} rows={STATUTORY_ROWS} rowKey={(row) => row.id} />
      </section>
    </div>
  )
}

interface StatutoryRow {
  id: string
  label: string
  side: string
}

const STATUTORY_ROWS: StatutoryRow[] = Object.entries(STATUTORY_COMPONENTS)
  .sort((a, b) => a[1].sortOrder - b[1].sortOrder)
  .map(([id, component]) => ({
    id,
    get label() { return component.label },
    side:
      component.side === 'both'
        ? txKey('Employer contribution (both sides)')
        : component.side === 'income'
          ? txKey('Income')
          : txKey('Deduction'),
    // PPh 21 is CSV-supplied and not recomputable until a tax engine exists (§4.1).
  }))

const STATUTORY_COLUMNS: ReportTableColumn<StatutoryRow>[] = [
  { get header() { return tx('Code') }, value: (r) => <span className="font-mono text-xs">{r.id}</span> },
  { get header() { return tx('Label') }, value: (r) => r.label },
  { get header() { return tx('Prints as') }, value: (r) => tx(r.side) },
]
