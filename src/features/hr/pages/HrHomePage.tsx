import { useNavigate } from 'react-router-dom'
import { BarChart3, Boxes, Briefcase, CalendarCheck, ClipboardCheck, GraduationCap, LogOut, MessageSquareWarning, PartyPopper, UserPlus, Users, Wallet } from 'lucide-react'
import { Button, Card, CardContent } from '@/components/ui'
import { tx, useLang } from '@/lib/i18n'

/**
 * The People hub (renamed from "HR" in the 2026-08-25 nav restructure — the
 * sidebar group and this page carry the same name). Employment Contracts is
 * not a card here: it's reached from the employee profile, since it's always
 * employee-scoped rather than a register of its own.
 *
 * Three cards link OUT of `/hr` and stay outside its role gate on purpose —
 * Recruitment (`/recruitment`), Positions (`/positions`, all-authenticated
 * read) and Employee Communication (`/communications/employee`, which the
 * employee themselves must be able to open). They belong to People in the
 * navigation, not in the URL tree.
 *
 * No permission gating on the cards — each page enforces its own read access
 * through firestore.rules, so a card that leads to an empty list is honest
 * about what exists rather than hiding the module.
 */
const SUB_MODULES = [
  {
    to: '/hr/employees',
    icon: Users,
    get title() { return tx('Employees') },
    get description() { return tx('The employee register, profiles and appraisals.') },
  },
  {
    to: '/hr/offboarding',
    icon: LogOut,
    get title() { return tx('Offboarding') },
    get description() { return tx('Exit checklists, clearance and exit interviews.') },
  },
  {
    to: '/hr/inventory',
    icon: Boxes,
    get title() { return tx('Inventory') },
    get description() { return tx('Uniform and asset stock, movements and cost.') },
  },
  {
    to: '/hr/training',
    icon: GraduationCap,
    get title() { return tx('Training') },
    get description() { return tx('197-topic catalogue, department delivery sequences and gating.') },
  },
  {
    to: '/recruitment',
    icon: UserPlus,
    get title() { return tx('Recruitment') },
    get description() { return tx('Requisitions, candidates and onboarding — now its own module.') },
  },
  {
    to: '/positions',
    icon: Briefcase,
    get title() { return tx('Positions') },
    get description() { return tx('Job descriptions, tiers and appraisal scorers — its own module.') },
  },
  {
    to: '/hr/appraisal-templates',
    icon: ClipboardCheck,
    get title() { return tx('Appraisal') },
    get description() { return tx('Generate, review and approve per-position appraisal criteria.') },
  },
  {
    to: '/communications/employee',
    icon: MessageSquareWarning,
    get title() { return tx('Employee Communication') },
    get description() { return tx('Coaching, warnings and terminations — issued, signed and tracked.') },
  },
  {
    to: '/hr/payroll',
    icon: Wallet,
    get title() { return tx('Payroll') },
    get description() { return tx('Payroll records, bulk import and monthly revenue.') },
  },
  {
    to: '/hr/attendance',
    icon: CalendarCheck,
    get title() { return tx('Attendance') },
    get description() { return tx('Monthly attendance import, approval and reporting.') },
  },
  {
    to: '/hr/engagement',
    icon: PartyPopper,
    get title() { return tx('Employee Engagement') },
    get description() { return tx('Company events and activities, cost and participants.') },
  },
  {
    to: '/hr/reports',
    icon: BarChart3,
    get title() { return tx('Reports') },
    get description() { return tx('Headcount, turnover, manning budget and cost.') },
  },
]

export function HrHomePage() {
  useLang()
  const navigate = useNavigate()

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{tx('People')}</h1>
        <p className="text-sm text-muted-foreground">{tx('The employee lifecycle, from hiring to exit.')}</p>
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
