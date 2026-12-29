import { auth } from './auth'
import { calendar } from './calendar'
import { common } from './common'
import { communications } from './communications'
import { dashboard } from './dashboard'
import { documents } from './documents'
import { engineering } from './engineering'
import { finance } from './finance'
import { hr } from './hr'
import { operations } from './operations'
import { recruitment } from './recruitment'
import { reports } from './reports'
import { search } from './search'
import { security } from './security'
import { settings } from './settings'
import { checklistItems, errors, messages, trainingNotes } from './server'

/** Page copy, one file per feature; `common` holds text used by more than one. */
export const pages: Record<string, string> = {
  ...auth,
  ...calendar,
  ...common,
  ...communications,
  ...dashboard,
  ...documents,
  ...engineering,
  ...finance,
  ...hr,
  ...operations,
  ...recruitment,
  ...reports,
  ...search,
  ...security,
  ...settings,
  ...checklistItems,
  ...trainingNotes,
}

export { errors, messages }
