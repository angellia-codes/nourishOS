import { tx, useLang } from '@/lib/i18n'
import { ResourceListPage } from '../../resources/pages/ResourceListPage'

export function CompanyFormListPage() {
  useLang()
  return (
    <ResourceListPage
      kind="form"
      title={tx('Company Documents')}
      description={tx('Downloadable company forms.')}
      basePath="/documents/company-forms"
    />
  )
}
