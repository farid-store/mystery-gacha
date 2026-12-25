# Inventaris fitur — Golden Break Capital

Basis audit: branch `main`, commit `67f172e`. Ringkasan ini membedakan akses halaman dari izin aksi; pemeriksaan server/API tetap menjadi otoritas akses dan tidak diubah pada Tahap 1.

| Halaman/komponen | Fitur yang ada | Akses saat ini | Cara mencapainya |
|---|---|---|---|
| `/` | Landing, level, pintasan alat, Partner, PDF Learning, edukasi | Publik; bagian akun menyesuaikan status login | Logo/Home dan URL |
| `/terminal` | Katalog alat, level minimum, status modul | Katalog publik; login dan level/enable diperlukan untuk membuka alat | Tab Alat, menu desktop, Home |
| `/t/[name]` | Workspace alat individual | Login dan akses diverifikasi server melalui `requireTradingToolAccess` | Kartu Terminal/URL |
| `/account-dashboard` | Account Dashboard MT5 | Login dan akses modul server | Kartu Terminal/URL |
| `/partner` | Daftar partner dan panduan verifikasi | Publik; pengajuan memerlukan akun | Home dan pintasan Akun |
| `/pdf-module` | Library PDF Starter/Advance, aktivasi, baca dan unduh | Halaman publik; login dan entitlement diperlukan untuk materi/aksi | Home, Terminal, pintasan Akun |
| `/hiburan` | Hub Rewards, Gacha, Koleksi, Misi, Event | Publik | Tab Rewards |
| `/gacha` | Paket kartu, pembelian dan riwayat gacha | CTA login untuk pengunjung; permainan perlu login | Hub Rewards |
| `/collection` | Koleksi kartu pribadi | Login | Hub Rewards |
| `/challenges`, `/challenges/[id]` | Daftar, detail, progress tugas dan klaim | Daftar publik; aksi terkait akun | Hub Rewards |
| `/rewards` | Check-in, kredit, promo, referral dan penukaran | Login | Hub Rewards |
| `/events` | Event dan giveaway | Publik | Hub Rewards |
| `/community/**` | Feed, discover, koneksi, pesan, profil dan preferensi sosial | Feed dapat dilihat; interaksi, DM dan profil sendiri perlu login | Tab Community dan subnavigasi |
| `/member` | Level, kredit, verifikasi partner, PDF, notifikasi, support, aktivitas, redemption | Rute publik; informasi akun perlu login | Tab Akun/avatar |
| `/notifications` | Inbox dan status baca | Login | Badge header dan Akun |
| `/support` | Ticket Support dan balasan | Login | Akun/menu avatar |
| `/vip-indicator` | Indikator VIP/TradingView | Login dan level minimum; admin dapat pratinjau | Link/alat terkait |
| `/dashboard/**` | Panel pengelolaan admin | Admin melalui `useAdmin` | Menu avatar admin |
| `/moderator` | Workspace staf support | Moderator/support staff melalui `useSupportStaff`; bukan admin penuh | Menu avatar staf |
| “Lihat sebagai” | Pratinjau penguncian Member/Verified/VIP | Admin | Menu avatar admin |

## Fitur global yang dipertahankan

| Fitur | Perilaku | Akses/cara |
|---|---|---|
| Badge notifikasi | Jumlah unread | Pengguna login; ikon header |
| Menu akun | Profil, Member, Community, Support, PDF, Rewards, area staf/admin, “Lihat sebagai”, logout | Avatar |
| Live Chat | Guest/member, presence, attachment, typing, percakapan dan balasan admin | Launcher desktop; ikon header/menu Akun di HP |
| Install dan push reminder | Prompt install, panduan iOS, snooze, aktivasi FCM, dan tombol install permanen | Pintasan install di `/member`; reminder global; aktivasi push tetap berdasarkan izin pengguna |
| Progress navigasi | Indikator navigasi lintas halaman | Global |
| Toast | Info/sukses/error | Global |

## Batas Tahap 1
Tidak mengubah `src/app/api/**`, skema database, `src/lib/vipSignalEngine.ts`, penguncian level, akses admin/moderator, `src/terminal/pages/**`, atau `public/gb/**`. Uji perangkat fisik Android/iPhone, semua role, popup login, push, reward, upload/chat, PDF dan terminal harus ditandai belum diuji sampai benar-benar dilakukan.


## Tahap 3 — PWA install dan offline (implementasi)

- Service Worker Firebase Messaging yang sama kini juga menyiapkan cache terbatas untuk halaman offline, manifest, ikon publik, dan aset build statis Next.js.
- Navigasi online tetap mengambil HTML dari jaringan. Saat jaringan gagal, pengguna mendapat halaman offline statis; HTML halaman akun dan respons API tidak disimpan dalam cache.
- Request API, konten pengguna, autentikasi, transaksi, sinyal pasar, dan data MT5 tetap network-only. Penanganan push dan klik notifikasi yang sudah ada dipertahankan.
- Tombol “Install Aplikasi” tersedia permanen di pintasan Akun. Android/desktop memakai prompt browser bila tersedia; iOS mendapat petunjuk Add to Home Screen.
- Manifest memisahkan ikon tujuan `any` dan `maskable`.
- Validasi akhir Tahap 3 tetap bergantung pada GitHub Actions; uji instalasi dan kondisi offline di perangkat fisik belum diklaim selesai.
