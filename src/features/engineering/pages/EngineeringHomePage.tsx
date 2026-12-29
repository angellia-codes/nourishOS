import { useNavigate } from 'react-router-dom'
import { Boxes, CalendarClock, Wrench } from 'lucide-react'
import { Button, Card, CardContent } from '@/components/ui'
import { tx, useLang } from '@/lib/i18n'

/**
 * The Engineering hub. Work Orders moved here from Operations (2026-08-25) —
 * raising and closing a maintenance request is Engineering's work, not the
 * outlet's daily running, and the old /operations/work-orders paths redirect.
 *
 * Preventive Maintenance and Assets are placeholders: the nav structure ships
 * now, the modules follow. Their collection names are already reserved and
 * unused in `src/constants/collections.ts` (`preventiveMaintenance`,
 * `equipment`, `equipmentInspections`, `employeeAssets`).
 *
 * No permission gating on the cards — each page enforces its own read access
 * through firestore.rules, same reasoning as the other hubs.
 */
const SUB_MODULES = [
  {
    to: '/engineering/work-orders',
    icon: Wrench,
    get title() { return tx('Work Orders') },
    get description() { return tx('Maintenance requests, assigned through to closed.') },
  },
  {
    to: '/engineering/preventive-maintenance',
    icon: CalendarClock,
    get title() { return tx('Preventive Maintenance') },
    get description() { return tx('Scheduled equipment servicing and inspection rounds.') },
  },
  {
    to: '/engineering/assets',
    icon: Boxes,
    get title() { return tx('Assets') },
    get description() { return tx('Equipment register, location and service history.') },
  },
]

export function EngineeringHomePage() {
  useLang()
  const navigate = useNavigate()

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{tx('Engineering')}</h1>
        <p className="text-sm text-muted-foreground">{tx('Maintenance, work orders and asset care.')}</p>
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
