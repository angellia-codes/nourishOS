import type { BibleContent } from './edition'

/**
 * Sequence of Service for Floor and Cashier (nourish-bible.md §3 Phase 1, §4),
 * transcribed from the "Sequence of Service" tab of the Google Sheet "Nourish
 * Bible Content - F&B Service" on 2026-12-27: Floor 14 steps, Cashier 7. The
 * sheet's blue "Example" row is left out, as its own instructions say.
 *
 * One standard for all outlets. Array order is the step number the page shows,
 * so insert a new step where it belongs. Text is kept exactly as in the sheet.
 */
type SeedStep = [labelEn: string, labelId: string, bodyEn: string, bodyId: string]

const FLOOR: SeedStep[] = [
  [
    'Welcome the guest',
    'Menyambut tamu',
    'Greet within 30 seconds of arrival with eye contact, a smile and "Welcome to Nourish".',
    'Sapa dalam 30 detik setelah tamu datang, dengan kontak mata, senyum dan ucapan "Welcome to Nourish".',
  ],
  [
    'Escort to the table',
    'Mengantar tamu ke meja',
    "Seat the guest within 2 minutes of the greeting. Walk ahead at the guest's pace and pull out a chair where needed.",
    'Antar tamu ke meja dalam 2 menit setelah disapa. Berjalan di depan sesuai langkah tamu dan tarik kursi bila perlu.',
  ],
  [
    'Present the menu',
    'Memberikan menu',
    "Hand over the menu and explain today's specials within 2 minutes of seating.",
    'Berikan menu dan jelaskan menu spesial hari ini dalam 2 menit setelah tamu duduk.',
  ],
  [
    'Take the drink order',
    'Mencatat pesanan minuman',
    'Take the drink order within 5 minutes of seating and recommend at least one signature drink.',
    'Catat pesanan minuman dalam 5 menit setelah tamu duduk dan rekomendasikan minimal satu minuman signature.',
  ],
  [
    'Serve the drinks',
    'Menyajikan minuman',
    'Serve the correct drinks within 7 minutes of the order. Name each drink as you place it.',
    'Sajikan minuman yang benar dalam 7 menit setelah dipesan. Sebutkan nama setiap minuman saat disajikan.',
  ],
  [
    'Take the food order',
    'Mencatat pesanan makanan',
    'Take the food order within 10 minutes of seating, or as soon as the guest is ready. Repeat the full order back, including allergies and special requests.',
    'Catat pesanan makanan dalam 10 menit setelah tamu duduk, atau segera saat tamu siap. Ulangi seluruh pesanan, termasuk alergi dan permintaan khusus.',
  ],
  [
    'Enter the order in POS',
    'Memasukkan pesanan ke POS',
    'Enter every order in POS within 3 minutes of taking it, with special requests in the item notes.',
    'Masukkan setiap pesanan ke POS dalam 3 menit setelah dicatat, dengan permintaan khusus di catatan item.',
  ],
  [
    'Serve the food',
    'Menyajikan makanan',
    'Serve each dish within 1 minute of the kitchen calling it. Check it against the order and name the dish as you place it.',
    'Sajikan setiap hidangan dalam 1 menit setelah dipanggil dari dapur. Cocokkan dengan pesanan dan sebutkan nama hidangan saat disajikan.',
  ],
  [
    'Check guest satisfaction',
    'Memastikan kepuasan tamu',
    'Check back within 3 minutes of serving the main course. Fix any issue on the spot or report it to the Floor Leader.',
    'Tanyakan kepuasan tamu dalam 3 menit setelah hidangan utama disajikan. Selesaikan masalah saat itu juga atau laporkan ke Floor Leader.',
  ],
  [
    'Clear the table',
    'Membersihkan meja',
    'Clear used plates and glasses within 7 minutes of every guest at the table finishing.',
    'Angkat piring dan gelas kotor dalam 7 menit setelah semua tamu di meja selesai.',
  ],
  [
    'Offer dessert and drinks',
    'Menawarkan hidangan penutup dan minuman',
    'Offer dessert, coffee or another drink within 5 minutes of clearing the main course.',
    'Tawarkan hidangan penutup, kopi atau minuman lain dalam 5 menit setelah hidangan utama diangkat.',
  ],
  [
    'Present the bill',
    'Memberikan tagihan',
    'Bring the bill within 3 minutes of the guest asking. Check the table number and items before handing it over.',
    'Berikan tagihan dalam 3 menit setelah tamu meminta. Periksa nomor meja dan item sebelum diberikan.',
  ],
  [
    'Farewell the guest',
    'Mengantar kepergian tamu',
    'Thank the guest as they leave and invite them back.',
    'Ucapkan terima kasih saat tamu pergi dan undang mereka untuk datang kembali.',
  ],
  [
    'Reset the table',
    'Menata ulang meja',
    'Clean, sanitise and reset the table within 5 minutes of the guest leaving.',
    'Bersihkan, sanitasi dan tata ulang meja dalam 5 menit setelah tamu pergi.',
  ],
]

const CASHIER: SeedStep[] = [
  [
    'Greet at the counter',
    'Menyapa tamu di kasir',
    'Acknowledge the guest within 10 seconds of reaching the counter, with eye contact and a smile, even while serving someone else.',
    'Sapa tamu dalam 10 detik setelah tiba di kasir, dengan kontak mata dan senyum, walaupun sedang melayani tamu lain.',
  ],
  [
    'Confirm the bill',
    'Mengonfirmasi tagihan',
    'Print the bill within 1 minute and read the table number, items and total back to the guest. Voids and corrections need Floor Leader or Restaurant Manager approval.',
    'Cetak tagihan dalam 1 menit dan bacakan nomor meja, item dan total kepada tamu. Void dan koreksi harus disetujui Floor Leader atau Restaurant Manager.',
  ],
  [
    'Offer payment options',
    'Menawarkan metode pembayaran',
    'State the accepted methods (cash, card, QRIS) and ask if the guest wants to split the bill before processing.',
    'Sebutkan metode pembayaran yang diterima (tunai, kartu, QRIS) dan tanyakan apakah tamu ingin memisah tagihan sebelum diproses.',
  ],
  [
    'Process the payment',
    'Memproses pembayaran',
    'Complete the payment within 3 minutes of the guest confirming the bill. For cash, count the money received and the change aloud in front of the guest.',
    'Selesaikan pembayaran dalam 3 menit setelah tamu mengonfirmasi tagihan. Untuk tunai, hitung uang yang diterima dan kembalian dengan jelas di depan tamu.',
  ],
  [
    'Hand over receipt and change',
    'Menyerahkan struk dan kembalian',
    'Hand the receipt, change and card back together, using the right hand or both hands.',
    'Serahkan struk, kembalian dan kartu secara bersamaan, menggunakan tangan kanan atau kedua tangan.',
  ],
  [
    'Thank the guest',
    'Mengucapkan terima kasih',
    'Thank the guest, by name if known, and invite them back.',
    'Ucapkan terima kasih kepada tamu, sebut namanya bila tahu, dan undang mereka untuk datang kembali.',
  ],
  [
    'Close the transaction',
    'Menutup transaksi',
    'Close the bill in POS and file the EDC slip or cash record straight away. No open bills for guests who have left.',
    'Tutup tagihan di POS dan simpan slip EDC atau catatan tunai saat itu juga. Tidak boleh ada tagihan terbuka untuk tamu yang sudah pergi.',
  ],
]

const sequence = (scope: 'floor' | 'cashier', heading: BibleContent['heading'], steps: SeedStep[]): BibleContent => ({
  id: `sequence-${scope}`,
  kind: 'sequenceOfService',
  scope,
  heading,
  blocks: steps.map(([labelEn, labelId, bodyEn, bodyId]) => ({
    label: { id: labelId, en: labelEn },
    body: { id: bodyId, en: bodyEn },
  })),
  photoFileId: null,
})

export const SEQUENCE_SEED: BibleContent[] = [
  sequence('floor', { id: 'Floor', en: 'Floor' }, FLOOR),
  sequence('cashier', { id: 'Kasir', en: 'Cashier' }, CASHIER),
]
