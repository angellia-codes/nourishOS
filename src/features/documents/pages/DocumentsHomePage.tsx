import { useNavigate } from 'react-router-dom'
import { BookOpen, BookText, FileText, Sprout } from 'lucide-react'
import { Button, Card, CardContent } from '@/components/ui'
import { tx, useLang } from '@/lib/i18n'

/**
 * The Documents hub — documents.md §4 plus FEATURE_SPECIFICATIONS.md Module 4's
 * Company Forms. Training materials/KPI are still unbuilt.
 *
 * No permission gating here: each register enforces its own read access through
 * firestore.rules, so a card that leads to an access-restricted page is honest
 * about what exists rather than hiding the module entirely.
 */
const SUB_MODULES = [
  {
    to: '/documents/job-descriptions',
    icon: FileText,
    get title() { return tx('Job Descriptions') },
    get description() { return tx('Job description PDFs by department and role.') },
  },
  {
    to: '/documents/sop-library',
    icon: BookText,
    get title() { return tx('SOP Library') },
    get description() { return tx('Approved standard operating procedures by department.') },
  },
  {
    to: '/documents/bible',
    icon: BookOpen,
    get title() { return tx("Nourish's Bible") },
    get description() { return tx('Grooming, menus, service standards, SOPs and company forms in one book.') },
  },
  {
    to: '/documents/one-percent-better',
    icon: Sprout,
    get title() { return tx('1% Better Every Day') },
    get description() { return tx('One small saving habit a day, as a poster book.') },
  },
]

export function DocumentsHomePage() {
  useLang()
  const navigate = useNavigate()

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{tx('Documents')}</h1>
        <p className="text-sm text-muted-foreground">{tx('Company registers and reference documents.')}</p>
      </div>

      {SUB_MODULES.map(({ to, icon: Icon, title, description }) => (
        <Card key={to}>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-medium text-foreground">{title}</p>
                <p className="text-sm text-muted-foreground">{description}</p>
              </div>
            </div>
            <Button variant="secondary" onClick={() => navigate(to)}>
              {tx('Open::verb')}
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
