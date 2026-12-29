import { useNavigate } from 'react-router-dom'
import { Card, CardContent, Button } from '@/components/ui'
import { ROUTES } from '@/constants'
import { tx, useLang } from '@/lib/i18n'

export function NotFoundPage() {
  useLang()
  const navigate = useNavigate()

  return (
    <Card className="w-full max-w-sm">
      <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
        <h1 className="text-xl font-semibold text-foreground">{tx('Page Not Found')}</h1>
        <p className="text-sm text-muted-foreground">{tx("The page you're looking for doesn't exist.")}</p>
        <Button onClick={() => navigate(ROUTES.DASHBOARD)}>{tx('Back to Dashboard')}</Button>
      </CardContent>
    </Card>
  )
}
