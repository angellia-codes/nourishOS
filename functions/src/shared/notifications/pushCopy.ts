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

const OPEN_TO_SEE: Bilingual = { en: 'Open NourishOS to see it.', id: 'Buka NourishOS untuk melihatnya.' }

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
        ? OPEN_TO_SEE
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

/**
 * In-app titles that are safe on a lock screen, with their Indonesian (same
 * wording as src/i18n/id/server.ts). A title missing here shows as "New
 * notification", so a new one can't leak anything before someone has read it.
 */
const SAFE_TITLES: Record<string, string> = {
  'You were mentioned': 'Anda disebut',
  'New Task Assigned': 'Tugas Baru Diberikan',
  'Task Assigned to You': 'Tugas Diberikan kepada Anda',
  'New Comment on a Task': 'Komentar Baru di Tugas',
  'New Calendar Event': 'Acara Kalender Baru',
  'Calendar Event Cancelled': 'Acara Kalender Dibatalkan',
  'Meeting Minutes Published': 'Notulen Rapat Diterbitkan',
  'Meeting Minutes Corrected': 'Notulen Rapat Dikoreksi',
  'Meeting Task Due Soon': 'Tugas Rapat Segera Jatuh Tempo',
  'Meeting Task Overdue': 'Tugas Rapat Lewat Tenggat',
  'Expense approved': 'Pengeluaran disetujui',
  'Expense rejected': 'Pengeluaran ditolak',
  'Expense ready to pay': 'Pengeluaran siap dibayar',
  'Expense paid': 'Pengeluaran dibayar',
  'Incident Status Updated': 'Status Insiden Diperbarui',
  'Lost & Found Item Past Retention': 'Barang Temuan Melewati Masa Simpan',
  'Lost & Found Item Nearing Disposal': 'Barang Temuan Mendekati Batas Simpan',
  'Found Item Logged': 'Barang Temuan Dicatat',
  'Daily Update Task Escalation': 'Eskalasi Tugas Update Harian',
  'Daily Update Not Submitted': 'Update Harian Belum Dikirim',
  'Daily Update Submitted': 'Update Harian Terkirim',
  'Daily Operations Digest': 'Ringkasan Operasional Harian',
  'Equipment decommissioned': 'Peralatan dihentikan pemakaiannya',
  'Decommission request rejected': 'Permintaan penghentian peralatan ditolak',
  'Project Approved': 'Proyek Disetujui',
  'Project Not Approved': 'Proyek Tidak Disetujui',
  'Opening shift report filed': 'Laporan shift Opening dikirim',
  'Closing shift report filed': 'Laporan shift Closing dikirim',
  'Work Order Updated': 'Work Order Diperbarui',
  'Work Order Escalation': 'Eskalasi Work Order',
  'GM Flash Report': 'GM Flash Report',
  'Fire Extinguisher Expiring Soon': 'APAR Segera Kedaluwarsa',
  'Fire Extinguisher Expiry Approaching': 'APAR Mendekati Kedaluwarsa',
  'Fire Extinguisher Expired': 'APAR Kedaluwarsa',
  'Fire Extinguisher Needs Service': 'APAR Perlu Servis',
  'Checkpoint Overdue': 'Titik Patroli Terlambat',
  'Patrol Flagged — Outside Geofence': 'Patroli Ditandai — Di Luar Area',
  'Security shift report filed': 'Laporan shift security dikirim',
  'Vendor in': 'Vendor masuk',
}

/**
 * Lock-screen text for a notification whose caller didn't write its own, so
 * everything in the bell also reaches phones (Angel, 2027-01-01). HR ones never
 * say what they are about: it may be a warning letter, payroll or a contract.
 */
export function defaultPush(notification: { type: string; module: string; title: string; message: string }): PushText {
  const { type, module, title, message } = notification
  // Both go to the whole company and say nothing private.
  if (type === 'announcement') return announcementPush(message, title === 'Broadcast Message' ? 'emergency' : 'general')
  if (type === 'dailyImprovement') return { title: same(title), body: same(clip(message)) }

  if (module === 'hr') return { title: { en: 'HR update', id: 'Info HR' }, body: OPEN_TO_SEE }

  const known = title.replace(/ — Level \d+$/, '')
  const translated = Object.hasOwn(SAFE_TITLES, known) ? SAFE_TITLES[known] : undefined
  return {
    title: translated ? { en: known, id: translated } : { en: 'New notification', id: 'Notifikasi baru' },
    body: OPEN_TO_SEE,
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
