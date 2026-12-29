import { Card, CardContent } from '@/components/ui'
import { tx, useLang } from '@/lib/i18n'

interface ModulePlaceholderProps {
  /** Marked with `txKey` by the route table, which renders outside a component. */
  title: string
  description?: string
}

export function ModulePlaceholder({ title, description }: ModulePlaceholderProps) {
  useLang()
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-2 p-12 text-center">
        <h2 className="text-lg font-semibold text-foreground">{tx(title)}</h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          {description ? tx(description) : tx('This module is scheduled for a future milestone.')}
        </p>
      </CardContent>
    </Card>
  )
}
