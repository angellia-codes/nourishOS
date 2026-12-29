import { useState } from 'react'
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui'
import { tx, useLang } from '@/lib/i18n'
import { codeLabel } from '@/constants/statuses'
import type { ApplicationForm, ApplicationFormSensitive } from '@/types'

/**
 * F010 as HR reads it — employment-application-form.md §4.
 *
 * `sensitive` is whatever `candidates/{id}/confidential/application` returned:
 * null for anyone without `recruitment.viewSensitive`, because the rules deny
 * that read outright. The panel does not ask permission separately — a denied
 * read and a genuinely empty answer look the same here on purpose (§6).
 */
export function ApplicationFormPanel({
  form,
  sensitive,
}: {
  form: ApplicationForm
  sensitive: ApplicationFormSensitive | null
}) {
  useLang()
  const [expanded, setExpanded] = useState(false)
  const experienceYears = totalExperienceYears(form)

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>{tx('Employment profile')}</CardTitle>
        <Button variant="ghost" size="sm" onClick={() => setExpanded((value) => !value)}>
          {expanded ? tx('Hide full form') : tx('View full form')}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 p-4 pt-0 text-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={tx('Experience')} value={experienceYears === null ? '—' : tx('{experienceYears} years', { experienceYears })} />
          <Field label={tx('Most recent role')} value={form.workExperience[0]?.position || '—'} />
          <Field label={tx('Highest education')} value={form.formalEducation.at(-1)?.institutionName || '—'} />
          <Field label={tx('Expected remuneration')} value={form.additionalQuestions.expectedRemuneration || '—'} />
          <Field
            label={tx('Declaration')}
            value={form.declarationAccepted ? tx('Accepted {value}', { value: (form.declarationAcceptedAt ?? '').slice(0, 10) }) : tx('Not accepted')}
          />
        </div>

        {expanded && (
          <div className="flex flex-col gap-4 border-t border-border pt-4">
            <Section title={tx('Personal')}>
              <Field label={tx('Full name')} value={form.personalData.fullName} />
              <Field label={tx('Gender')} value={codeLabel(form.personalData.gender ?? '—')} />
              <Field
                label={tx('Born')}
                value={[form.personalData.placeOfBirth, form.personalData.dateOfBirth].filter(Boolean).join(', ') || '—'}
              />
              <Field label={tx('Nationality')} value={form.personalData.nationality || '—'} />
              <Field label={tx('Marital status')} value={form.personalData.maritalStatus || '—'} />
              <Field label={tx('Religion')} value={form.personalData.religion || '—'} />
              <Field label={tx('Permanent address')} value={form.address.permanentAddress || '—'} />
              <Field label={tx('Domicile')} value={form.address.domicileAddress || '—'} />
            </Section>

            <Rows
              title={tx('Formal education')}
              rows={form.formalEducation.map((row) =>
                [row.schoolType, row.institutionName, row.major, row.graduationYear].filter(Boolean).join(' · '),
              )}
            />
            <Rows
              title={tx('Informal education & training')}
              rows={[
                ...form.informalEducation.map((row) =>
                  [row.institutionName, row.major, row.graduationYear].filter(Boolean).join(' · '),
                ),
                ...form.training.map((row) => [row.name, row.organizerLocation, row.monthYear].filter(Boolean).join(' · ')),
              ]}
            />
            <Rows
              title={tx('Work experience')}
              rows={form.workExperience.map((row) =>
                [
                  row.position,
                  row.companyName,
                  [row.periodStart, row.periodEnd].filter(Boolean).join('–'),
                  row.reasonForResignation && tx('left: {reason}', { reason: row.reasonForResignation }),
                ]
                  .filter(Boolean)
                  .join(' · '),
              )}
            />
            <Rows
              title={tx('Languages')}
              rows={form.languages.map((row) =>
                tx('{language}: speak {speaking}, read {reading}, write {writing}', { language: row.language, speaking: codeLabel(row.speaking ?? '—'), reading: codeLabel(row.reading ?? '—'), writing: codeLabel(row.writing ?? '—') }),
              )}
            />
            <Rows
              title={tx('References')}
              rows={form.references.map((row) =>
                [row.name, row.position, row.company, row.phone, row.relationship].filter(Boolean).join(' · '),
              )}
            />

            <Section title={tx('Additional questions')}>
              <Field label={tx('Knows about us')} value={form.additionalQuestions.knowsAboutCompany || '—'} />
              <Field label={tx('Expectations')} value={form.additionalQuestions.expectationsIfHired || '—'} />
              <Field label={tx('Strengths')} value={form.additionalQuestions.strengths.filter(Boolean).join(', ') || '—'} />
              <Field label={tx('Weaknesses')} value={form.additionalQuestions.weaknesses.filter(Boolean).join(', ') || '—'} />
              <Field label={tx('Willing to relocate')} value={form.additionalQuestions.willingToRelocate ? tx('Yes') : tx('No')} />
              <Field label={tx('Willing to travel')} value={form.additionalQuestions.willingToTravel ? tx('Yes') : tx('No')} />
              <Field label={tx('Prefers')} value={codeLabel(form.additionalQuestions.preferredEnvironment ?? '—')} />
            </Section>

            {sensitive && (
              <div className="rounded-md border border-warning/40 bg-warning/5 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-warning">
                  {tx('Restricted — HR Manager only')}
                </p>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Field
                    label={tx('Serious illness history')}
                    value={
                      sensitive.seriousIllnessHistory ? sensitive.seriousIllnessDetail || tx('Yes (no detail given)') : tx('No')
                    }
                  />
                  <Field
                    label={tx('Criminal record')}
                    value={
                      sensitive.criminalHistory ? sensitive.criminalHistoryDetail || tx('Yes (no detail given)') : tx('No')
                    }
                  />
                  <div className="sm:col-span-2">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">{tx('Previous salary')}</p>
                    <ul className="list-disc pl-4">
                      {sensitive.workExperienceSalaries
                        .filter((row) => row.salary !== null)
                        .map((row) => (
                          <li key={row.index}>
                            {row.companyName || tx('Employer {value}', { value: row.index + 1 })}: {row.salary?.toLocaleString('id-ID')}
                          </li>
                        ))}
                      {sensitive.workExperienceSalaries.every((row) => row.salary === null) && <li>{tx('Not disclosed')}</li>}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="whitespace-pre-wrap">{value}</p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-foreground">{title}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </div>
  )
}

function Rows({ title, rows }: { title: string; rows: string[] }) {
  const filled = rows.filter((row) => row.trim())
  return (
    <div>
      <p className="mb-1 text-sm font-semibold text-foreground">{title}</p>
      {filled.length === 0 ? (
        <p className="text-muted-foreground">—</p>
      ) : (
        <ul className="list-disc pl-4">
          {filled.map((row, index) => (
            <li key={`${row}-${index}`}>{row}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Rough total from the work-experience date fields (full ISO 'YYYY-MM-DD'
 * since the portal's calendar picker), so it degrades to null rather than
 * lying when they aren't dates.
 */
function totalExperienceYears(form: ApplicationForm): number | null {
  const months = form.workExperience.reduce((sum, row) => {
    const start = Date.parse(row.periodStart)
    const end = row.periodEnd ? Date.parse(row.periodEnd) : Date.now()
    if (Number.isNaN(start) || Number.isNaN(end) || end < start) return sum
    return sum + (end - start) / 2_629_800_000
  }, 0)
  return months === 0 ? null : Math.round((months / 12) * 10) / 10
}
