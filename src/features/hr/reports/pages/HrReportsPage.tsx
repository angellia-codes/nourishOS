import { useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  UserCheck,
  UserMinus,
  TrendingDown,
  Users,
  Activity,
  CalendarClock,
  Filter,
  MessageCircleQuestion,
  GraduationCap,
  Package,
  CalendarCheck,
} from 'lucide-react'
import { Button, Card, CardContent } from '@/components/ui'
import { tx, useLang } from '@/lib/i18n'

/**
 * HR Reports hub — hr.md §16. The overview dashboard plus eleven tabular reports over data the HR sub-modules
 * already collect (employees, requisitions, HR Inventory). No permission
 * gating on the cards, same as HrHomePage: each report reads collections
 * already gated by firestore.rules — except Exit Interview Insights, which
 * calls a callable instead of reading exitInterviews directly (see that
 * page's own comment).
 */
const REPORTS = [
  {
    to: '/hr/reports/overview',
    icon: LayoutDashboard,
    get title() { return tx('HR Overview') },
    get description() { return tx('Headcount, department/gender/age/type composition, six-month trend and key rates.') },
  },
  {
    to: '/hr/reports/active-employees',
    icon: UserCheck,
    get title() { return tx('Active Employee') },
    get description() { return tx('Current roster, grouped by outlet and department.') },
  },
  {
    to: '/hr/reports/resigned-employees',
    icon: UserMinus,
    get title() { return tx('Resigned Employee') },
    get description() { return tx('Separations with resignation date and reason.') },
  },
  {
    to: '/hr/reports/turnover',
    icon: TrendingDown,
    get title() { return tx('Employee Turnover') },
    get description() { return tx('Total active/resigned plus MTD and YTD turnover, by outlet and department.') },
  },
  {
    to: '/hr/reports/manning-budget',
    icon: Users,
    get title() { return tx('Manning Budget & Cost') },
    get description() { return tx('Budgeted vs actual headcount by season; manning cost vs monthly revenue.') },
  },
  {
    to: '/hr/reports/employee-activity',
    icon: Activity,
    get title() { return tx('Employee Activity') },
    get description() { return tx('Hire, update and archive events across the roster.') },
  },
  {
    to: '/hr/reports/training-hours',
    icon: GraduationCap,
    get title() { return tx('Training Hours') },
    get description() { return tx('Completed training hours, per employee.') },
  },
  {
    to: '/hr/reports/inventory-cost',
    icon: Package,
    get title() { return tx('Inventory Cost') },
    get description() { return tx('Uniform and asset cost by outlet, department, item, month or employee.') },
  },
  {
    to: '/hr/reports/upcoming-activity-budget',
    icon: CalendarClock,
    get title() { return tx('Upcoming Activity and Budget') },
    get description() { return tx('Interviews, onboarding, contract/probation ends and open vacancies ahead.') },
  },
  {
    to: '/hr/reports/recruitment-funnel',
    icon: Filter,
    get title() { return tx('Recruitment Funnel') },
    get description() { return tx('Pipeline funnel and time-to-hire, by position and department.') },
  },
  {
    to: '/hr/reports/exit-interview-insights',
    icon: MessageCircleQuestion,
    get title() { return tx('Exit Interview Insights') },
    get description() { return tx('Turnover reasons, satisfaction trend and manager ratings (aggregate only).') },
  },
  {
    to: '/hr/reports/attendance',
    icon: CalendarCheck,
    get title() { return tx('Attendance') },
    get description() { return tx('Total attendance, leave utilisation and punctuality, by period.') },
  },
]

export function HrReportsPage() {
  useLang()
  const navigate = useNavigate()

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{tx('HR Reports')}</h1>
        <p className="text-sm text-muted-foreground">{tx('Standard reports over the employee register and HR sub-modules.')}</p>
      </div>

      {REPORTS.map(({ to, icon: Icon, title, description }) => (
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
