import { tx, useLang } from '@/lib/i18n'
import { ResourceFormPage } from '../../resources/pages/ResourceFormPage'

export function CompanyFormFormPage() {
  useLang()
  return <ResourceFormPage kind="form" title={tx('Company Form')} basePath="/documents/company-forms" paramName="companyFormId" />
}
