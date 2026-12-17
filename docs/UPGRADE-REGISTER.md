# Upgrade Register — Mystery Gacha / Golden Break Capital

Dokumen ini merangkum upgrade besar yang tercatat pada riwayat Git repository hingga 18 Desember 2026. Cakupan mencakup fitur, panel admin, keamanan akses, notifikasi, Community, PDF, storage, trading tools, dan penyempurnaan UI/UX. Daftar ini mengelompokkan commit yang saling berkaitan; bukan klaim bahwa seluruh skenario sudah lolos QA produksi.

## 1. Homepage, brand, dan navigasi

- Penyegaran homepage dengan pendekatan premium-hybrid dan hierarki konten yang lebih jelas.
- Penyelarasan warna latar halaman dan navigasi agar konsisten.
- Pengembangan sistem partner banner homepage yang dapat dikelola dari Dashboard Admin.
- Preview banner dibuat responsif; gambar banner mempertahankan rasio natural, termasuk di mobile.
- Ikon antarmuka diseragamkan melalui komponen SVG/ikon terdaftar; sejumlah nama ikon dan import yang tidak kompatibel diperbaiki.
- Footer dan navigasi mobile dirapikan, termasuk safe-area agar tidak tertutup bottom navigation.

## 2. Member dashboard dan akun

- Dashboard member dikembangkan menjadi ringkasan status akun, membership/akses, verifikasi, aktivitas, notifikasi, dan akses reward.
- Riwayat pengajuan/verifikasi dan status request ditampilkan lebih jelas.
- Riwayat reward yang sudah diklaim ditambahkan ke dashboard.
- Halaman akun dan alat akun dipisah ke bagian yang lebih fokus.
- Kartu ringkasan, panel akun, formulir verifikasi, riwayat, dan aktivitas dirapikan untuk desktop serta mobile.
- Perbaikan layout dua kolom mobile agar kartu tidak saling menimpa atau keluar dari viewport.

## 3. Partner dan promosi

- Pengelolaan banner partner homepage dari Dashboard Admin.
- Kartu partner menampilkan identitas partner, kategori Prop Firm/Broker, syarat level, kode promo, dan CTA buka akun.
- Logo partner dibuat konsisten ukurannya dan menggunakan object-fit yang sesuai.
- Perbaikan terbaru: nama partner panjang dibatasi maksimal dua baris di mobile; badge kategori diperkecil; ikon kunci, keterangan verifikasi, dan level badge berada dalam satu baris; kode promo ditempatkan konsisten di atas tombol Buka akun.
- Rasio banner partner dipertahankan agar gambar tidak terdistorsi.

## 4. PDF Learning Module dan aktivasi

- Katalog PDF Starter/Advance dikembangkan dengan status akses dan materi yang terkunci sesuai level.
- Alur pengajuan aktivasi PDF dan status pembayaran ditampilkan lebih jelas.
- QRIS dinamis dibuat dari template merchant, termasuk validasi checksum/CRC dan pelestarian teks merchant.
- Aktivasi modul PDF Advance menggunakan pemeriksaan status dan level yang sesuai.
- Objek PDF privat dilindungi; akses file mengikuti otorisasi.
- Layout katalog, panel admin PDF, dan dialog aktivasi diperbaiki untuk mobile agar tidak overflow atau bertumpuk.
- Tombol aktivasi ditempatkan di dalam kartu akses yang relevan.

## 5. Community Hub dan jejaring sosial

- Community Hub dibangun sebagai ruang sosial member dengan feed dan profil publik.
- Fitur discovery/pencarian member serta daftar koneksi ditambahkan.
- Follow dan permintaan follow untuk profil privat didukung dengan alur persetujuan.
- Komentar bertingkat/threaded replies ditambahkan.
- Lampiran gambar privat menggunakan penyimpanan R2 dan permintaan terautentikasi.
- Pusat laporan dan moderasi komunitas ditambahkan.
- Navigasi subhalaman Community, wrapper layout, Suspense, dan ikon diperbaiki.
- Navigasi mobile Community disatukan dengan navigasi global: Feed, Search, Home, Connections, Profile. Kontrol Home berada di tengah dan kembali ke homepage.
- Navigasi desktop Community diselaraskan dengan header situs; duplikasi bottom navigation Community di mobile dihilangkan.

## 6. Support, Live Chat, dan moderator

- Floating Live Chat dan inbox admin ditambahkan.
- Sistem percakapan mendukung status pesan, receipts, assignment admin, dan handoff support.
- Assignment divalidasi terhadap status/presence admin; status presence privat tidak dibuka ke member.
- Ticket Support dan detail aktivitas member ditambahkan ke dashboard.
- Role moderator support terbatas dibuat terpisah dari admin penuh.
- Admin dapat mempromosikan atau mencabut role moderator.
- Moderator memperoleh workspace khusus dan akses terbatas ke Live Chat, Ticket Support, serta lampiran yang memang diizinkan.
- Pembatasan otorisasi diterapkan pada operasi support agar moderator tidak memperoleh seluruh hak admin.
- Navigasi, label presence, status moderator, dan kartu member diselaraskan dengan role tersebut.

## 7. Notifikasi dan Web Push

- Sistem notifikasi member dan admin diintegrasikan lintas fitur.
- Kategori notifikasi global ditambahkan dan default kategori diperbaiki.
- Notifikasi inbox dapat disembunyikan/dihapus oleh pengguna sesuai kontrol yang tersedia.
- Pesan push foreground dan background diperbaiki melalui service worker dan listener foreground.
- Broadcast admin dan test push disesuaikan agar tampil sebagai web push dengan payload yang benar.
- Admin dapat melakukan test push berdasarkan kategori dan level member; hasil pengiriman dan diagnostik ditampilkan.
- Dashboard admin menampilkan inventaris subscription perangkat dan status push member.
- Pengguna mendapat pengingat opt-in push yang ringan dan tidak mengganggu navigasi.
- Penanganan token multi-perangkat diperbaiki agar menonaktifkan satu perangkat tidak mematikan perangkat lain.
- Retry push VIP dibuat berbasis antrean/event dan hanya memproses retry yang sudah jatuh tempo.
- Sistem push VIP dapat menargetkan perangkat/member yang tepat dan menyimpan event ke inbox.
- Arsitektur push MT5 menggunakan webhook terautentikasi dan alur event; endpoint cron lama dinonaktifkan secara fail-closed.
- Pemeriksaan status perangkat dan registrasi token diperkuat tanpa mengekspos token melalui URL.

## 8. Trading Tools, VIP, dan kontrol akses

- Hub Alat Trading menampilkan daftar alat dan status akses berdasarkan level akun.
- Dashboard Admin menyediakan halaman **Akses Alat Trading** di `/dashboard/tool-access`.
- Admin dapat menetapkan minimum level secara terpisah untuk setiap alat: Member, Verified, atau VIP.
- Konfigurasi disimpan pada Firestore `siteSettings/tradingTools` dan divalidasi terhadap daftar alat yang terdaftar.
- Hub menampilkan kunci dan level minimum berdasarkan konfigurasi tersimpan.
- Server memeriksa ulang akses pada route `/t/[name]`; menyembunyikan tombol di UI saja tidak cukup untuk melewati proteksi.
- Mode admin “Lihat sebagai” mengikuti ambang akses yang sedang diuji; hak admin penuh tetap dipertahankan di luar mode simulasi.
- Golden Zone Confluence/VIP Indicator membaca level minimum dari konfigurasi per-alat yang sama.
- API VIP memeriksa akses di server, menyesuaikan pesan level yang dibutuhkan, dan menghormati cookie “Lihat sebagai”.
- Navigasi workspace Trading Tools diberi styling graphite/gold tanpa mengubah HTML terminal hasil generate atau runtime terminal.

## 9. Trading signals, portfolio, dan riwayat transaksi

- Komponen sinyal realtime dan engine VIP dikembangkan serta diintegrasikan dengan API.
- Sistem notifikasi VIP menerima event sinyal yang dihasilkan dan melakukan dispatch seluruh event yang relevan.
- Live portfolio mendapat perbaikan pengolahan data dan route.
- Homepage menampilkan aktivitas trading hari ini dengan batas pergantian hari pukul 00.00 WIB.
- Riwayat harian mengambil sumber data dari layanan Funded Journey dan menampilkan waktu WIB.
- Detail trade diperluas melalui endpoint terautentikasi, termasuk informasi risiko dan data candle untuk replay.
- Trade replay menampilkan chart OHLC, cakupan candle yang disesuaikan, detail posisi, dan jendela waktu holding.
- Tampilan riwayat aktivitas dan replay dirapikan untuk desktop/mobile; pencarian akun dan candle dioptimalkan.

## 10. Cloud Storage dan keamanan file

- Menu Cloud Storage ditambahkan ke Dashboard Admin.
- Admin dapat melihat inventaris file cloud dan informasi sumber media.
- API inventaris storage serta helper untuk penyimpanan privat ditambahkan.
- Fitur download aman dan pembersihan orphan file ditambahkan.
- Proteksi objek PDF yang terhubung diperbaiki agar tidak ikut terhapus secara tidak sengaja.
- Layout admin storage dibuat responsif untuk mobile.

## 11. PWA, perangkat, dan kompatibilitas

- Manifest, service worker Firebase Messaging, dan integrasi client push diperbarui.
- Safe-area PWA dan navigasi mobile diperbaiki untuk perangkat dengan area sistem.
- Panduan setup push iOS dan pemulihan push desktop/iPhone didokumentasikan.
- Perbaikan tipe TypeScript, ikon terdaftar, import, Suspense, dan validasi payload dilakukan mengikuti temuan build/runtime.

## 12. Prinsip perubahan dan batasan

- Perubahan UI/UX diusahakan tidak mengubah business logic yang tidak terkait.
- Perubahan pada terminal embedded dibatasi pada lapisan navigasi/styling yang diminta; runtime terminal tidak sengaja dirombak pada rangkaian styling ini.
- Proteksi akses penting diterapkan di sisi server, bukan hanya menyembunyikan elemen UI.
- Dokumen ini merangkum perubahan yang tercatat di Git. Keberadaan commit tidak otomatis berarti seluruh fitur sudah diuji end-to-end di production.
- Status deployment dan hasil build harus diverifikasi dari Vercel/GitHub Actions secara terpisah.

## 13. Referensi

- Changelog ringkas: [CHANGELOG.md](../CHANGELOG.md)
- Dokumentasi PDF: [pdf-module.md](./pdf-module.md)
- Repository: https://github.com/farid-store/mystery-gacha
