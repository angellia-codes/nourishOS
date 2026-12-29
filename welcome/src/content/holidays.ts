/**
 * Also rendered by Nourish's Bible (src/features/documents/bible/book/generalPages.tsx)
 * and the Executive Calendar (src/features/calendar/publicHolidays.ts) — edits
 * show in all three.
 *
 * Public Holiday 2027 — welcome-portal.md §7.4: Hindu / Non-Hindu lists.
 * Transcribed from PT Nourish Group Indonesia's signed 2027 Public Holiday
 * document (signed by the Hindu, Islam and Christian employee representatives,
 * acknowledged by the Group Jr. HR Manager, approved by the Group GM). The two
 * lists differ on purpose: each has 17 days. Static bundled content, not
 * Firestore-backed: a fixed, signed, year-specific list. A future year's list
 * is a data-file edit and a redeploy; it replaces the previous year (2026 is in
 * git history).
 *
 * Names are kept as given — Indonesian ceremonial/statutory terms, not
 * forced into an EN/ID `Pair` — the same call docs/modules/attendance.md
 * already makes for "Libur Nasional" staying untranslated, and the same one
 * `CompanyProfileLocation.name` makes for a proper noun.
 */

export interface PublicHoliday {
  /** 'YYYY-MM-DD' */
  date: string
  name: string
}

export interface PublicHolidayContent {
  year: number
  hindu: PublicHoliday[]
  nonHindu: PublicHoliday[]
}

export const PUBLIC_HOLIDAYS: PublicHolidayContent = {
  year: 2027,
  hindu: [
    { date: '2027-01-01', name: 'Tahun Baru 2027 Masehi' },
    { date: '2027-01-06', name: 'Hari Siwa Ratri' },
    { date: '2027-01-12', name: 'Penampahan Galungan' },
    { date: '2027-01-13', name: 'Hari Raya Galungan' },
    { date: '2027-01-14', name: 'Umanis Galungan' },
    { date: '2027-01-23', name: 'Hari Raya Kuningan' },
    { date: '2027-03-07', name: 'Pengerupukan' },
    { date: '2027-03-08', name: 'Hari Suci Nyepi (Tahun Baru Saka 1949)' },
    { date: '2027-03-09', name: 'Ngembak Geni' },
    { date: '2027-05-29', name: 'Hari Saraswati' },
    { date: '2027-06-02', name: 'Hari Pagerwesi' },
    { date: '2027-08-10', name: 'Penampahan Galungan' },
    { date: '2027-08-11', name: 'Hari Raya Galungan' },
    { date: '2027-08-12', name: 'Umanis Galungan' },
    { date: '2027-08-21', name: 'Hari Raya Kuningan' },
    { date: '2027-12-25', name: 'Hari Saraswati' },
    { date: '2027-12-29', name: 'Hari Pagerwesi' },
  ],
  nonHindu: [
    { date: '2027-01-01', name: 'Tahun Baru 2027 Masehi' },
    { date: '2027-01-05', name: 'Isra Mikraj Nabi Muhammad S.A.W.' },
    { date: '2027-02-06', name: 'Tahun Baru Imlek 2578 Kongzili' },
    { date: '2027-03-08', name: 'Hari Suci Nyepi (Tahun Baru Saka 1949)' },
    { date: '2027-03-10', name: 'Idul Fitri 1448 Hijriah I' },
    { date: '2027-03-11', name: 'Idul Fitri 1448 Hijriah II' },
    { date: '2027-03-26', name: 'Wafat Yesus Kristus' },
    { date: '2027-03-28', name: 'Kebangkitan Yesus Kristus (Paskah)' },
    { date: '2027-05-01', name: 'Hari Buruh Internasional' },
    { date: '2027-05-06', name: 'Kenaikan Yesus Kristus' },
    { date: '2027-05-17', name: 'Idul Adha 1448 Hijriah' },
    { date: '2027-05-20', name: 'Hari Raya Waisak 2571 BE' },
    { date: '2027-06-01', name: 'Hari Lahir Pancasila' },
    { date: '2027-06-06', name: '1 Muharam Tahun Baru Islam 1449 Hijriah' },
    { date: '2027-08-15', name: 'Maulid Nabi Muhammad S.A.W.' },
    { date: '2027-08-17', name: 'Hari Proklamasi Kemerdekaan RI' },
    { date: '2027-12-25', name: 'Kelahiran Yesus Kristus' },
  ],
}
