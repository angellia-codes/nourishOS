/**
 * Lock-screen text for push notifications (notifications.md §6 Phase 2).
 *
 * Anyone holding the phone can read these, so they never reuse the in-app
 * title or message: payroll, discipline and people's names stay inside the app.
 * Both languages are stored because the backend doesn't know which one a device
 * uses until it sends.
 */
export interface Bilingual {
  en: string
  id: string
}

export interface PushText {
  title: Bilingual
  body: Bilingual
}

const same = (text: string): Bilingual => ({ en: text, id: text })

/** Push services drop payloads over 4 KB, and phones cut off long text anyway. */
const clip = (text: string) => (text.length > 140 ? `${text.slice(0, 139)}…` : text)

/** Says nothing about what is being approved: it may be payroll or a warning letter. */
export function approvalPush(): PushText {
  return {
    title: { en: 'Approval needed', id: 'Perlu persetujuan Anda' },
    body: { en: 'Open NourishOS to review it.', id: 'Buka NourishOS untuk meninjaunya.' },
  }
}

/** HR task titles name candidates, leavers and reviews, so they stay in the app. */
export function taskPush(title: string, sourceModule: string): PushText {
  return {
    title: { en: 'New task for you', id: 'Tugas baru untuk Anda' },
    body:
      sourceModule === 'hr'
        ? { en: 'Open NourishOS to see it.', id: 'Buka NourishOS untuk melihatnya.' }
        : same(clip(title)),
  }
}

export function announcementPush(title: string, category: string): PushText {
  return {
    title:
      category === 'emergency'
        ? { en: 'Broadcast Message', id: 'Pesan Broadcast' }
        : { en: 'New Announcement', id: 'Pengumuman Baru' },
    body: same(clip(title)),
  }
}

/** Leaves out the incident's own title: reporters type names into it. */
export function incidentPush(
  incidentNumber: string,
  event: 'reported' | 'critical' | 'reopened',
  location?: string,
): PushText {
  const title = {
    reported: { en: 'Incident reported', id: 'Insiden dilaporkan' },
    critical: { en: 'Critical incident reported', id: 'Insiden kritis dilaporkan' },
    reopened: { en: 'Incident reopened', id: 'Insiden dibuka kembali' },
  }[event]
  return { title, body: same(clip(location ? `${incidentNumber} · ${location}` : incidentNumber)) }
}

/** `vendor` is null for a typed vendor, which can be a person's name. */
export function vendorReportPush(outlet: string, vendor: string | null): PushText {
  return {
    title: { en: 'Vendor loading report', id: 'Laporan muat vendor' },
    body: same(clip(vendor ? `${outlet} · ${vendor}` : outlet)),
  }
}

/** Sent once when someone turns notifications on, so they see that it works. */
export function confirmationPush(): PushText {
  return {
    title: { en: 'Notifications are on', id: 'Notifikasi aktif' },
    body: {
      en: 'This device will get your NourishOS alerts.',
      id: 'Perangkat ini akan menerima pemberitahuan NourishOS Anda.',
    },
  }
}
