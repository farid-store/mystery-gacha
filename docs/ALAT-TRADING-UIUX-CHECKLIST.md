# Checklist Audit & Revisi UI/UX — Alat Trading Golden Break

Dokumen kerja induk untuk audit dan pembenahan seluruh halaman di menu **Alat Trading**.

**Prinsip wajib**
- Setiap alat adalah halaman mandiri dengan fungsi dan konten yang spesifik.
- Tidak boleh ada widget, panel, kalender, statistik, atau navigasi milik alat lain yang ikut tampil.
- Data/API/runtime boleh digunakan bersama bila memang diperlukan, tetapi tampilan dan ruang lingkup kontennya harus dipisahkan.
- Pertahankan seluruh logika bisnis, kalkulasi, integrasi MT5/EA, webhook, Firestore, hak akses, dan alur data yang sudah berjalan. Perubahan hanya pada pemisahan halaman serta UI/UX, kecuali ada bug yang memang harus diperbaiki dan disetujui.
- Jangan menghapus koleksi database, field, endpoint, maupun histori.
- Tema: navy/graphite yang konsisten dengan navbar utama, aksen gold secukupnya, tipografi rapi, hierarki jelas, tidak terlalu lebar atau penuh dekorasi.

## Status global

| Area | Status | Catatan |
|---|---|---|
| Inventaris 15 alat | [x] | Terdata dari `src/terminal/meta.ts`. |
| Navigasi workspace bersama | [~] | Header workspace dan navigasi tab dirapikan; fondasi visual responsif diterapkan pada shell alat; perlu QA visual dan interaksi pada seluruh alat. |
| Pemisahan chrome dashboard dari alias alat | [~] | Shell umum sudah menyembunyikan sebagian HUD/strip untuk alat alias; belum membuktikan konten setiap view sudah spesifik. |
| Isolasi News dari Account Dashboard | [x] | Kalender ekonomi, event tambahan, dan ringkasan Market Context dipusatkan di alat News; QA runtime tetap diperlukan. |
| Audit konten per alat | [~] | Pemetaan awal 15 alat sudah dibakukan; perlu verifikasi seluruh komponen dan sumber data per view. |
| Redesign UI/UX per alat | [~] | Fondasi visual terpadu diterapkan melalui scope per modul: header, container, hero, hierarki section, kartu, grid, form, tombol, tabel, dan breakpoint desktop/mobile. Penataan komposisi dan QA spesifik tiap alat masih berjalan. |
| QA desktop | [ ] | Belum diuji menyeluruh. |
| QA mobile | [ ] | Belum diuji menyeluruh. |
| QA fungsi dan regresi | [ ] | Belum diuji menyeluruh. |

Keterangan: `[x]` selesai, `[~]` sebagian/perlu validasi, `[ ]` belum dikerjakan.

## Inventaris item yang dipisahkan dan tujuan akhirnya

**Aturan:** setiap item yang dikeluarkan dari suatu halaman wajib tetap tercatat di tabel ini sampai tujuan akhirnya terverifikasi. Status "disembunyikan" bukan berarti dihapus. Tidak ada item, data, endpoint, atau fungsi yang boleh dihapus hanya demi merapikan UI.

| Asal | Item / komponen | Keputusan sementara | Tujuan / kelompok | Status |
|---|---|---|---|---|
| Account Dashboard | Kalender ekonomi `#ovCalCard` | Jadikan alat tersendiri | **News** — `economic-news` | [~] Dipisahkan dari dashboard; validasi halaman News |
| Account Dashboard | Trend & Sesi / `#trendBadgeWrap`, `#sessionInfoWrap` | Pindahkan | **Market Analysis** — konteks tren dan sesi dipindahkan sebagai panel pada view Trend MTF | [~] Pemindahan DOM runtime diterapkan; QA updater dan layout perlu dilakukan |
| Account Dashboard | Ringkasan News / `#newsInfoWrap` | Pindahkan | **News** — panel Market Context pada tab Event & Alert | [~] Pemindahan DOM runtime diterapkan; QA data dan layout perlu dilakukan |
| Account Dashboard | Max Floating Loss / `#liveMaxFLMetrics` | Pindahkan | **Risk & Compliance** — panel EA Guard & Floating Exposure | [~] Pemindahan DOM runtime diterapkan; QA nilai live perlu dilakukan |
| Account Dashboard | Status Sync / koneksi EA | Tetap di halaman asal | **Account Dashboard** — konektivitas akun dan EA | [~] Dipertahankan; perlu QA |
| Account Dashboard | Trading Performance / `#performanceMetrics` | Gabungkan | **Performance** — ringkasan performa diletakkan di atas Analytics sebagai KPI konteks | [~] Pemindahan DOM runtime diterapkan; QA kesesuaian angka perlu dilakukan |
| Account Dashboard | Guard Status / `#guardMini` | Gabungkan | **Risk & Compliance** — disatukan dengan Max Floating Loss dalam panel EA Guard & Floating Exposure | [~] Pemindahan DOM runtime diterapkan; QA duplikasi dengan Risk Monitor perlu dilakukan |
| Account Dashboard | Live Positions / `#overviewPos` | Kelompokkan | **Trade Management** — posisi, order, dan histori terperinci | [~] Detail disembunyikan dari dashboard; perlu pastikan tersedia di tujuan |
| Account Dashboard | Integrity Card / `#integrityCard` | Gabungkan / deduplikasi | **Command Intelligence** — fungsi Data Integrity Guardian sudah tersedia di modul ini; kartu lama tidak ditampilkan di dashboard | [~] Diperlukan audit apakah masih ada informasi unik sebelum kode lama dihapus |
| Account Dashboard | Balance, Equity, Floating, Margin, KPI akun | Tetap di halaman asal | **Account Dashboard** — ringkasan akun | [~] Dipertahankan; perlu QA |
| Account Dashboard | Equity Chart / `#equityChart` | Tetap di halaman asal untuk ringkasan | **Account Dashboard** — grafik ringkas akun; analitik historis mendalam tetap di Performance | [~] Dipertahankan; perlu QA |
| Account Dashboard | Quest Board / `#questBoard` | Pindahkan | **Risk & Compliance → Challenge Tracker** — menjadi Personal Account Milestones dan dibedakan dari aturan prop firm | [~] Pemindahan DOM runtime diterapkan; QA perhitungan dan penyimpanan perlu dilakukan |
| Account Dashboard | Citadel Arena / `#arena` | Kandidat hapus dari UI | Visualisasi 3D dekoratif tidak menjadi kontrol atau metrik inti; disembunyikan dari Account Dashboard untuk mengurangi clutter | [~] Disembunyikan pada dashboard; audit konsumsi CPU/runtime sebelum penghapusan kode |

### Status keputusan item
- [x] **Dipetakan:** setiap item yang dikeluarkan dari dashboard memiliki baris inventaris.
- [ ] **Tujuan terverifikasi:** komponen benar-benar tersedia dan berfungsi pada alat tujuan.
- [ ] **Duplikasi ditangani:** tentukan apakah ringkasan boleh muncul di halaman asal dan detail di halaman tujuan.
- [ ] **Penghapusan disetujui:** hanya item yang secara eksplisit diputuskan tidak diperlukan; catat alasan dan dampaknya.

Setiap kali audit menemukan item baru, tambahkan ke tabel ini sebelum memindahkan, menyembunyikan permanen, atau menghapusnya. Bila satu item cocok menjadi alat mandiri (seperti News), tambahkan juga ke inventaris 15 alat dan checklist halaman terkait.

## Standar audit untuk SETIAP alat

- [ ] **Scope konten:** hanya komponen yang relevan dengan fungsi alat tersebut.
- [ ] **Isolasi:** tidak ada widget dari Account Dashboard atau alat lain yang bocor.
- [ ] **Navigasi:** judul, tombol kembali, tab/subtab, dan breadcrumb sesuai konteks alat.
- [ ] **Desktop:** grid proporsional, lebar konten terkontrol, tidak ada kartu terlalu melebar atau ruang kosong berlebihan.
- [ ] **Mobile:** satu kolom bila sesuai, tabel punya strategi scroll/card, kontrol tidak bertumpuk atau keluar viewport.
- [ ] **Visual:** konsisten navy/graphite, kontras teks memadai, jarak dan ukuran komponen konsisten.
- [ ] **State:** loading, kosong, error, offline/stale, dan data tersedia ditampilkan dengan jelas.
- [ ] **Interaksi:** tombol, filter, sort, modal, export, dan aksi utama berfungsi.
- [ ] **Data:** sumber data dan rentang waktunya benar; tidak ada data duplikat atau salah konteks.
- [ ] **Regresi:** tidak mengubah perilaku alat lain, hak akses, API, MT5, webhook, atau penyimpanan.
- [ ] **QA:** diuji pada desktop dan viewport mobile; hasil dicatat.

## Checklist per halaman

### 1. Account Dashboard — `account-dashboard`
Fokus: ringkasan akun dan kondisi akun trading.
- [x] Scope dashboard dibatasi pada ringkasan akun dan konektivitas; navigasi tab alat lain disembunyikan.
- [~] Ringkasan balance/equity/floating/margin, status koneksi/sinkronisasi, dan aktivitas akun perlu QA visual/data.
- [x] Kalender ekonomi dan panel News dipindahkan ke alat News (DOM/runtime asli dipakai agar listener dan updater tetap terhubung).
- [~] Trend & Sesi, Trading Performance, Max Floating Loss, Guard Status, dan Personal Milestones sudah dipetakan/dipindahkan ke alat pemiliknya; perlu QA untuk memastikan updater dan tampilan tujuan berjalan.
- [x] Informasi posisi/order/riwayat detail dikeluarkan dari dashboard; detail ditempatkan pada Trade Management. QA ketersediaan dan akses data masih diperlukan.
- [~] Header dipadatkan: ticker dan brand dekoratif disembunyikan, KPI akun dan kontrol akun diprioritaskan; layout max-width, KPI 4 kolom/2 kolom mobile, kartu dan spacing responsif. Redesign visual lanjutan dan uji perangkat belum selesai.
- [ ] QA data dan status koneksi.

### 2. Market Analysis — `market-analysis`
Fokus: analisis kondisi pasar.
- [~] Fondasi visual terpadu diterapkan; hierarki panel MTF, Key Levels, dan Liquidity Heatmap masih perlu penataan spesifik dan QA.
- [x] Scope alat dibatasi ke multi-timeframe/trend, liquidity heatmap, dan key levels.
- [x] View News/event manual dikeluarkan dari Market Analysis dan dipusatkan pada alat News; kalender ekonomi penuh tidak ditampilkan di sini.
- [ ] Grafik/panel analisis punya hierarki dan ukuran yang proporsional.
- [ ] Filter simbol/timeframe dan state data jelas.
- [ ] QA desktop/mobile.

### 3. Trade Management — `trade-management`
Fokus: posisi berjalan, pending orders, dan histori transaksi.
- [~] Fondasi visual terpadu diterapkan; tabel, filter, dan detail transaksi masih perlu redesign spesifik.
- [ ] Hanya Positions, Orders, dan History.
- [ ] Tabel desktop terbaca; mobile memakai scroll terarah atau kartu ringkas tanpa memotong informasi penting.
- [ ] Detail trade menampilkan informasi yang tersedia seperti symbol, side, lot, entry, SL/TP, waktu, status, dan P/L.
- [ ] Filter/sort/pencarian dan detail transaksi berfungsi.
- [ ] QA data live dan histori.

### 4. Performance — `performance`
Fokus: analitik hasil trading.
- [~] Fondasi visual terpadu diterapkan; komposisi KPI, grafik, kalender PnL, dan Edge Lab masih perlu penataan spesifik.
- [~] Hanya Analytics, PnL Calendar, Portfolio, Edge Lab, serta ringkasan Trading Performance yang dipindahkan dari dashboard.
- [ ] Tidak membawa kalender ekonomi/news.
- [ ] KPI, grafik, kalender PnL, dan analitik disusun berdasarkan prioritas.
- [ ] Rentang waktu, akun, dan satuan metrik jelas.
- [ ] Grafik responsif dan tidak overflow di mobile.
- [ ] QA perhitungan terhadap sumber data yang sudah ada.

### 5. Risk & Compliance — `risk-compliance`
Fokus: pengawasan risiko dan kepatuhan.
- [~] Fondasi visual terpadu diterapkan; prioritas visual batas risiko, guard, challenge, dan audit masih perlu penataan spesifik.
- [~] Hanya Risk Monitor, Compliance Auditor, Challenge Tracker, serta panel EA Guard/Floating Exposure dan Personal Account Milestones yang dipindahkan dari dashboard.
- [ ] Daily/overall drawdown, batas risiko, dan status challenge punya visual prioritas yang jelas.
- [ ] Status aman/peringatan/kritis tidak hanya dibedakan dengan warna.
- [ ] Penjelasan nilai dan sumber perhitungan mudah dipahami.
- [ ] QA kalkulasi dan batas akun.

### 6. Signal Center — `signal-center`
Fokus: radar dan evaluasi sinyal.
- [~] Fondasi visual terpadu diterapkan; kartu radar, level konfluensi, kalibrasi, dan log masih perlu penataan spesifik.
- [ ] Hanya signal radar, key levels terkait sinyal, akurasi/kalibrasi, dan signal log.
- [ ] Sinyal aktif, historis, dan statusnya dibedakan jelas.
- [ ] Detail sinyal tidak tercampur dengan riwayat posisi akun.
- [ ] Filter simbol/timeframe/status berfungsi.
- [~] Panel `lvPanel` diberi label Level Konfluensi Sinyal dan tautan konteks ke Market Analysis → Key Levels; sumber EA dan kalkulasi tidak diubah.
- [ ] QA data sinyal dan tampilan mobile.

### 7. Trading Journal — `trading-journal`
Fokus: catatan dan evaluasi trading.
- [~] Fondasi visual terpadu diterapkan; alur form, daftar catatan, dan detail jurnal masih perlu penataan spesifik.
- [ ] Hanya jurnal, catatan, dan evaluasi terkait trade.
- [ ] Alur tambah/lihat/edit (jika sudah didukung) mudah digunakan.
- [ ] Form nyaman di mobile; input tidak terpotong.
- [ ] Empty state, pencarian, filter tanggal, dan detail catatan jelas.
- [ ] QA penyimpanan dan relasi data.

### 8. Account Manager — `account-manager`
Fokus: pengelolaan akun dan koneksi.
- [~] Fondasi visual terpadu diterapkan; daftar akun, detail koneksi, dan kontrol akun masih perlu penataan spesifik.
- [ ] Hanya daftar akun, detail akun, dan status koneksi yang relevan.
- [ ] Aksi tambah/pilih/kelola akun mengikuti hak akses yang sudah berlaku.
- [ ] Informasi sensitif tidak terekspos berlebihan.
- [ ] Form dan selector nyaman digunakan di mobile.
- [ ] QA integrasi akun dan sinkronisasi.

### 9. Command Intelligence — `command-intel`
Fokus: intel performa, replay, prop firm survival, capital flow, dan insight.
- [~] Fondasi visual terpadu diterapkan; kelompok subfitur dan ringkasan insight masih perlu penataan spesifik.
- [ ] Hanya panel intel dan fitur yang menjadi bagian Command Intelligence.
- [ ] Subbagian dipisah dengan navigasi/section yang mudah dipahami.
- [ ] Market replay dan share-card reply tetap berfungsi bila menjadi bagian modul ini.
- [ ] Grafik, insight, dan detail tidak menumpuk dalam satu kolom panjang yang tidak terstruktur.
- [ ] QA interaksi dan sumber data.

### 10. Share Center — `share-center`
Fokus: pembuatan dan pembagian recap.
- [~] Fondasi visual terpadu diterapkan; studio preview dan kontrol export masih perlu penataan spesifik.
- [ ] Hanya fitur recap/share yang relevan.
- [ ] Preview hasil, pengaturan periode, tema, rasio, dan sumber data tertata jelas.
- [ ] Tombol generate, download, copy, dan share diuji.
- [ ] Canvas/preview menyesuaikan layar mobile tanpa memotong kontrol.
- [ ] QA hasil export dan sinkronisasi data.

### 11. News — `economic-news`
Fokus: kalender ekonomi.
- [~] Fondasi visual terpadu diterapkan; filter kalender, daftar event, dan form alert masih perlu penataan spesifik.
- [x] Kalender ekonomi MT5 dipisahkan dari Account Dashboard dan ditampilkan sebagai tab Kalender di alat News.
- [x] Form event tambahan/manual dipindahkan sebagai tab Event & Alert di alat News; tidak lagi tercampur di Market Analysis.
- [~] Ringkasan Market Context dari `#newsInfoWrap` dipindahkan ke News; perlu QA.
- [x] Tidak menampilkan HUD, ringkasan akun, posisi, PnL, atau widget dashboard.
- [~] Navigasi News memiliki tab Kalender dan Event & Alert; perlu QA pergantian tab.
- [ ] Filter tanggal, negara/mata uang, impact, dan pencarian (sesuai kemampuan yang tersedia) mudah digunakan.
- [ ] Event menampilkan waktu, mata uang/negara, impact, aktual/forecast/previous bila tersedia.
- [ ] Zona waktu dinyatakan jelas dan konsisten.
- [ ] Layout list/calendar nyaman di desktop dan mobile.
- [ ] Loading, data kosong, error, dan sinkronisasi MT5 ditangani.
- [ ] QA filter dan pembaruan data.

### 12. Terminal Chart — `terminal`
Fokus: chart dan workspace analisis chart.
- [~] Fondasi visual terpadu diterapkan; ukuran iframe dan shell chart disesuaikan untuk desktop/mobile, perlu QA isi iframe.
- [ ] Hanya chart, timeframe, simbol, indikator, dan fitur chart yang memang tersedia.
- [ ] Panel tambahan tidak menutupi area chart secara berlebihan.
- [ ] Toolbar dan kontrol chart usable di mobile.
- [ ] Tidak menampilkan dashboard akun atau kalender ekonomi penuh.
- [ ] QA chart, pergantian simbol/timeframe, dan panel.

### 13. Backtest Lab — `backtest`
Fokus: simulasi dan evaluasi strategi.
- [~] Fondasi visual terpadu diterapkan; data setup, replay controls, order ticket, dan results masih perlu penataan spesifik.
- [ ] Hanya parameter backtest, replay, hasil simulasi, dan metrik evaluasi.
- [ ] Form parameter dikelompokkan; hasil dan metrik punya hierarki yang jelas.
- [ ] Kontrol simulasi nyaman di mobile.
- [ ] State proses, hasil kosong, dan error jelas.
- [ ] QA simulasi dan kalkulasi; jangan mengubah rumus yang sudah benar.

### 14. Quantum DOM — `qdom`
Fokus: order flow dua pasar, Supply/Demand, sinyal, dan Monte Carlo.
- [~] Fondasi visual terpadu diterapkan; kepadatan panel dua pasar dan fallback mobile masih perlu penataan spesifik.
- [ ] Hanya modul order flow dan fitur Quantum DOM.
- [ ] Panel XAU/QQQ dan perbandingan tidak saling menimpa.
- [ ] Density data tinggi tetap terbaca di desktop; mobile punya fallback layout yang masuk akal.
- [ ] Status realtime, stale, dan offline jelas.
- [ ] QA feed dan kalkulasi.

### 15. Golden Zone Confluence VIP — `golden-zone-vip`
Fokus: indikator eksklusif TradingView dan panduan akses.
- [ ] Belum masuk ke shell redesign route terminal; halaman VIP React perlu styling khusus terpisah.
- [~] Halaman VIP hanya memuat indikator, penjelasan, instruksi aktivasi, dan status akses yang relevan; shell dan palet warna sudah disejajarkan ke navy/graphite.
- [ ] Tidak membawa komponen Account Dashboard.
- [~] Instruksi penggunaan dan form aktivasi tetap memakai komponen asli; spacing dan tombol halaman disesuaikan, perlu QA desktop/mobile.
- [ ] Hak akses VIP dan mode admin/view-as tetap sesuai konfigurasi.
- [ ] QA akses dan tautan eksternal.

## Pemetaan kelompok lintas alat

Pemetaan berikut menjadi aturan awal agar item tidak tumpang tindih. Jika audit kode menemukan komponen tambahan atau fungsi yang berbeda, inventaris item di atas wajib diperbarui sebelum pemindahan.

| Kelompok fungsi | Alat pemilik | Komponen yang masuk |
|---|---|---|
| Ringkasan kondisi akun | Account Dashboard | Balance, equity, floating, margin, account KPI, equity ringkas, koneksi/sinkronisasi EA |
| Analisis pasar | Market Analysis | Trend MTF, panel Trend & Sesi, liquidity heatmap, key levels |
| Posisi dan transaksi | Trade Management | Open positions, pending orders, trade history |
| Analitik hasil | Performance | Analytics, PnL calendar, portfolio curve/drawdown, Edge Lab |
| Risiko dan aturan | Risk & Compliance | Risk Monitor, Compliance Auditor, Challenge Tracker, Max Floating Loss, Guard Status |
| Sinyal | Signal Center | Radar sinyal, level konfluensi sinyal, akurasi/kalibrasi, signal log |
| Catatan trade | Trading Journal | Tag, rating eksekusi, catatan per trade |
| Koneksi dan akun | Account Manager | Multi-account list, account detail, koneksi akun |
| Intel dan review | Command Intelligence | Data integrity, prop-firm survival insight, market alignment, performance intelligence, replay/review, capital flow |
| Publikasi | Share Center | Share cards, rekap dan export recap |
| Event pasar | News | Kalender ekonomi MT5, filter event, ringkasan Market Context, event manual tambahan dan alert |
| Chart workspace | Terminal Chart | Chart, simbol, timeframe, indikator dan kontrol chart |
| Simulasi | Backtest Lab | Parameter simulasi, replay backtest, hasil dan metrik |
| Order flow | Quantum DOM | Order book/flow, supply-demand, feed dan Monte Carlo |
| Indikator VIP | Golden Zone Confluence VIP | Indikator, panduan, status dan aktivasi akses |

Catatan keputusan:
- Integrity Card dan Quest Board/Arena belum dipastikan sebagai komponen dashboard permanen; jangan hapus sebelum audit fungsi dan ketergantungan runtime.
- Equity chart ringkas boleh tetap di Account Dashboard; kurva performa historis dan drawdown mendalam milik Performance.
- Ringkasan risiko di dashboard tidak boleh menduplikasi monitor penuh Risk & Compliance.
- Event/alert manual tetap di News; event tidak boleh muncul sebagai widget penuh di Market Analysis atau Account Dashboard.

## Urutan pengerjaan

1. [ ] **Audit inventaris dan pemetaan DOM:** identifikasi setiap view, kartu, selector, event handler, sumber data, serta komponen yang bocor antarhalaman.
2. [ ] **Pemisahan konten:** buat scope/komposisi halaman per alat. Jangan hanya menyembunyikan beberapa elemen dashboard secara global jika konten view masih tercampur.
3. [~] **Redesign fondasi UI:** header, navigasi, container, grid, kartu, tabel, form, tombol, dan breakpoint responsif diterapkan lintas modul akun, Terminal Chart, Backtest Lab, dan Quantum DOM.
4. [~] **Redesign per alat:** fondasi sudah diterapkan ke seluruh halaman yang dirender lewat route alat; komposisi unik per modul dan halaman VIP masih perlu diselesaikan.
5. [ ] **QA desktop dan mobile:** uji viewport lebar dan sempit, overflow, scroll, tap target, serta keterbacaan.
6. [ ] **QA regresi:** verifikasi fungsi, data, akses, integrasi MT5/webhook/Firestore, dan modul lain.
7. [ ] **Commit bertahap:** commit per kelompok modul dengan ringkasan file dan hasil pengujian.

## Status validasi terakhir

- [~] Perubahan pemisahan dan shell responsif sudah di-commit ke `main`.
- [ ] Build/deployment belum tervalidasi. Status Vercel untuk commit terakhir melaporkan gagal dengan tautan status yang mengindikasikan batas build/rate limit; jangan anggap perubahan sudah live sebelum Vercel berhasil.
- [ ] Browser QA desktop/mobile dan QA regresi belum dilakukan. Semua item yang ditandai [~] tetap membutuhkan pemeriksaan langsung.

## Catatan implementasi

Saat ini sebagian modul akun masih memakai dokumen HTML/runtime `akun` yang sama dan dibedakan lewat `views`. Pembatasan tab saja belum cukup untuk menjamin setiap halaman bersih. Audit berikutnya harus memetakan isi setiap view dan memisahkan komponen yang tidak relevan secara eksplisit. Hindari membuat duplikasi runtime atau menulis ulang sumber data jika cukup menggunakan komponen yang sudah ada dengan scope yang benar.

**Definisi selesai:** sebuah alat baru boleh dicentang selesai jika kontennya terisolasi, tampilan desktop dan mobile lolos pemeriksaan, fungsi utamanya berjalan, serta tidak menimbulkan regresi pada modul lain.


## Audit lanjutan — alat mandiri

Audit struktur sumber dilakukan pada `src/terminal/meta.ts`, `src/terminal/pages/terminal.ts`, `src/terminal/pages/backtest.ts`, `src/terminal/pages/qdom.ts`, dan `src/app/t/[name]/route.ts`. Ini inventaris struktur kode, bukan klaim bahwa UI sudah lolos QA.

### 12. Terminal Chart — inventaris awal
| Item yang ditemukan | Keputusan sementara | Tujuan | Status |
|---|---|---|---|
| Integrated Market Terminal dalam iframe (`#terminalFrame`) | Pertahankan sebagai workspace chart | Terminal Chart | [~] Sumber iframe perlu diaudit |
| Chart dan kontrol chart | Pertahankan | Terminal Chart | [~] Perlu cek toolbar, ukuran, interaksi mobile |
| Multi-timeframe / heatmap / berita / AI pada deskripsi modul | Audit tumpang tindih; jangan tampilkan salinan fungsi milik alat lain | Market Analysis / News bila benar-benar sama | [ ] Belum diverifikasi di sumber iframe |
| Reload dan overlay status (`#terminalReload`, `#terminalOverlay`) | Pertahankan dan rapikan | Terminal Chart | [ ] QA loading/error/offline |

**Catatan:** konten iframe belum boleh dipangkas hanya berdasarkan deskripsi modul. Sumber dan hak kontrolnya harus diperiksa dahulu.

### 13. Backtest Lab — inventaris awal
| Item yang ditemukan | Keputusan sementara | Tujuan | Status |
|---|---|---|---|
| Data source, file import, simbol, timeframe, jumlah bar, end date | Pertahankan dan kelompokkan | Backtest Lab — Data Setup | [~] Struktur ID ditemukan; UX belum diaudit |
| Chart replay, timeframe, indikator, magnet, auto, zoom, fullscreen | Pertahankan | Backtest Lab — Replay Workspace | [~] Struktur ID ditemukan |
| Play, rewind, step, speed, jump-to, progress | Pertahankan sebagai playback controls | Backtest Lab — Replay Controls | [~] Struktur ID ditemukan |
| Order ticket, lot, entry, SL, TP, RR, auto SL, risk, kalkulasi lot | Pertahankan sebagai simulasi | Backtest Lab — Order Ticket | [~] Struktur ID ditemukan; rumus tidak diubah |
| Posisi simulasi, close all, rule state, prop firm settings | Pertahankan sebagai simulasi lokal | Backtest Lab — Simulation & Rules | [~] Perlu cek batas konfigurasi |
| KPI, statistik, equity curve, trade history, filter, export CSV/PNG | Pertahankan dan susun sebagai hasil backtest | Backtest Lab — Results & Reports | [~] Struktur ID ditemukan |
| Cloud save/restore dan autentikasi cloud | Pertahankan; pisahkan secara visual dari kontrol replay | Backtest Lab — Cloud Sync | [~] Perlu QA autentikasi/sinkronisasi |
| Margin, leverage, spread, commission, prop firm, daily/overall DD, target, consistency | Pertahankan sebagai konfigurasi simulasi | Backtest Lab — Simulation Rules | [~] Jangan campur dengan Risk & Compliance live |

**Batas fungsi:** seluruh angka Backtest adalah simulasi. Tidak boleh dipindahkan atau disamakan dengan Max Floating Loss/Guard Status live milik Risk & Compliance.

### 14. Quantum DOM — inventaris awal
| Item yang ditemukan | Keputusan sementara | Tujuan | Status |
|---|---|---|---|
| Pair/mode/preset dan konfigurasi engine | Pertahankan, kelompokkan dalam Settings | Quantum DOM — Configuration | [~] Struktur ID ditemukan |
| XAU dan QQQ market panels, price/live/stale state | Pertahankan sebagai dua panel pasar | Quantum DOM — Market Overview | [~] Perlu cek responsif |
| Liquidity heatmap, liquidity window/range/basis/volume | Pertahankan | Quantum DOM — Liquidity | [~] Struktur ID ditemukan |
| Order-flow/CVD, absorption, footprint/delta, heat layers | Pertahankan sebagai analisis order flow | Quantum DOM — Order Flow | [~] Struktur ID ditemukan |
| Supply/Demand, zones, levels, plan, RR | Pertahankan dalam kelompok struktur/plan | Quantum DOM — Zones & Plan | [~] Struktur ID ditemukan |
| Signal/scalp, bias, alert, notification/sound | Pertahankan sebagai Signal & Alerts | Quantum DOM — Signal Center internal | [~] Struktur ID ditemukan |
| News impact filter / news dampening | Audit batas dengan alat News; jangan menduplikasi kalender penuh | Quantum DOM + News | [ ] Perlu telusuri sumber data |
| Monte Carlo / preset / mode simulasi | Pertahankan sebagai simulasi analisis QDOM | Quantum DOM — Simulation | [~] Perlu QA kalkulasi |
| Layout, tabs, layers, focus, reload | Pertahankan dan rapikan kontrol workspace | Quantum DOM — Workspace Controls | [~] Struktur ID ditemukan |

### Risiko teknis yang wajib diuji sebelum status selesai
- [ ] Runtime relocation harus diuji pada setiap alias alat; node asli yang dipindah harus tetap menerima updater dan event listener.
- [ ] CSS `:has()` pada Account Dashboard harus diuji pada browser target; sediakan selector alternatif bila ada masalah kompatibilitas.
- [ ] Setiap halaman harus diuji saat data tersedia, kosong, loading, error, stale, dan offline.
- [ ] Jangan menghapus fitur dari iframe atau sumber HTML sebelum pemilik fungsi dan ketergantungannya terverifikasi.
- [ ] Uji regresi bahwa pemindahan panel tidak mengubah kalkulasi, Firestore, webhook, MT5, permission, atau data historis.


## Audit menyeluruh runtime akun — pemetaan 21 view
Sumber utama: `src/terminal/pages/akun.ts` (HTML runtime bersama) dan konfigurasi `src/terminal/meta.ts`. Satu view yang tidak dipetakan berarti kontennya tidak tampil pada alat mandiri; temuan tersebut harus dicatat, bukan dibiarkan tersembunyi.

| View sumber | Konten inti | Pemilik yang ditetapkan | Keputusan |
|---|---|---|---|
| `overview` | KPI akun, equity/balance, koneksi, kalender ekonomi, trend/sesi, guard, posisi ringkas | Account Dashboard + News (kalender) + Market Analysis (trend) + Risk (guard) + Trade Management (posisi) | Pecah berdasarkan fungsi; node asli dipindah atau disembunyikan secara terkontrol |
| `control` | Master Switch, tutup posisi, order manual, command log | Trade Management (owner-only) | Tetap di Trade Management, tetapi hanya superadmin yang dapat melihat tab dan view ini; akun member/verified tidak boleh mendapat akses |
| `positions` | Open Positions | Trade Management | Pertahankan |
| `orders` | Pending Orders | Trade Management | Pertahankan |
| `history` | Trade History | Trade Management | Pertahankan |
| `analytics` | Analytics, win/loss, trade quality | Performance | Pertahankan |
| `calendar` | PnL Calendar | Performance | Pertahankan; kalender ekonomi tetap milik News |
| `portfolio` | Portfolio snapshot, balance curve, drawdown | Performance | Pertahankan; pastikan tidak menduplikasi KPI ringkas dashboard |
| `risk` | Risk Monitor, margin, lot limit, risk/position, exposure | Risk & Compliance | Pertahankan sebagai risiko live |
| `news` | News / Calendar Filter dan event tambahan | News | Pertahankan; jangan duplikasi kalender PnL |
| `accounts` | Multi-Account Management, Account Details | Account Manager | Pertahankan |
| `mtf` | Trend MTF, level Fibonacci potensial/aktif | Market Analysis | Pertahankan |
| `sig` | Radar sinyal, key levels, akurasi, kalibrasi, signal log | Signal Center | Pertahankan; audit key-level overlap dengan Market Analysis |
| `edge` | Heatmap jam×hari, segment performance, MAE/MFE | Performance | Pertahankan sebagai analitik lanjutan |
| `journal` | Trade Journal | Trading Journal | Pertahankan |
| `challenge` | Challenge Tracker, aturan, progres, Monte Carlo | Risk & Compliance | Pertahankan; pisahkan simulasi dari status live |
| `compliance` | Compliance Auditor, hasil pemeriksaan, ambang aturan | Risk & Compliance | Pertahankan |
| `share` | PNG PnL Calendar Recap, Manual Trade Recap Studio | Share Center | Pertahankan sebagai alat distribusi; sumber data tetap Performance |
| `kl` | Key Levels, zona konfluensi terdekat | Market Analysis | Pertahankan; bandingkan dengan key levels pada Signal Center agar tidak duplikat UI |
| `liq` | Liquidity Heatmap, derivatif Binance, alert likuiditas, level kuat, likuidasi realtime | Market Analysis | Pertahankan sebagai market structure/liquidity; bukan News |
| `intel` | Data Integrity, Prop Firm Survival, Market Alignment, Performance Intelligence, Market Replay, Trading Cost/ROI, private tracker | Command Intelligence | Audit subfitur satu per satu; beberapa berpotensi overlap dengan Risk, Market Analysis, Performance, Backtest, dan Capital Tracker |

### Keputusan temuan penting
- [x] `control` tetap dipetakan di Trade Management, tetapi aksesnya dibatasi ke superadmin. Route menyaring view ini untuk pengguna biasa dan hanya membuka override tampilan bagi superadmin; aturan CSS owner-only bawaan tetap dipertahankan untuk non-admin.
- [~] `intel` tetap dipertahankan sebagai Command Intelligence sampai setiap subfitur dan dependensinya dipetakan. Jangan hapus atau pindahkan subfitur hanya berdasarkan kemiripan nama.
- [x] Key Levels di `sig` dan `kl` memiliki peran berbeda: `sig` menampilkan panel level (`#lvPanel`) sebagai konteks konfluensi/penalti pada radar dan evaluasi sinyal EA; `kl` adalah peta level pasar independen berbasis Binance dengan canvas, zona konfluensi, VWAP, previous H/L/C, sesi, dan volume profile proxy. Keduanya dipertahankan, tetapi label dan deskripsi perlu menegaskan perbedaan agar tidak dianggap duplikasi.
- [~] Portfolio/Balance Curve di Performance dan KPI/Equity chart di Account Dashboard perlu dibedakan sebagai ringkasan live vs analitik historis.
- [ ] Uji setiap tab hasil perubahan pada desktop dan mobile serta verifikasi listener, updater, API, dan hak akses.


### Command Intelligence — keputusan subfitur dan batas antaralat
| Subfitur di `intel` | Peran yang dipertahankan | Hubungan dengan alat lain | Keputusan |
|---|---|---|---|
| Data Integrity Guardian | Diagnostik kelengkapan snapshot dan koneksi | Account Dashboard menampilkan status ringkas; Command Intelligence menyimpan diagnosis mendalam | Pertahankan detail di Command Intelligence; jangan tampilkan dua panel diagnosis penuh |
| Prop Firm Survival | Interpretasi ruang aman akun dari data EA | Risk & Compliance memiliki monitor, parameter, dan compliance live | Pertahankan sebagai insight/penjelasan; Risk & Compliance tetap pemilik kontrol dan aturan live |
| Market Alignment Scanner | Sintesis konfluensi lintas timeframe | Market Analysis memiliki chart/level/likuiditas | Pertahankan sebagai ringkasan insight; jangan salin chart dan level mentah |
| Performance Intelligence | Insight agregat hasil historis | Performance memiliki statistik, PnL calendar, portfolio, Edge Lab | Pertahankan insight turunan; Performance menjadi sumber analitik rinci |
| Market Replay / Trade Review | Meninjau trade tersimpan dari histori | Backtest Lab menjalankan replay candle dan simulasi | Pertahankan sebagai review trade historis; jangan sebut replay tick-by-tick |
| Trading Cost & ROI Tracker | Modal challenge, biaya, profit/loss, withdrawal, ROI/ROE, ledger | Bukan bagian dari Performance live atau Account Manager | Pertahankan sebagai tracker privat dalam Command Intelligence; kandidat alat mandiri hanya jika kelak disetujui |
| Capital Flow, alokasi modal, efisiensi biaya, break-even, withdrawal log | Visualisasi keuangan dari catatan tracker | Satu dataset dengan Trading Cost & ROI Tracker | Gabungkan sebagai satu kelompok Capital & ROI; bukan beberapa alat terpisah |

**Catatan keputusan:** `Capital Flow`, `Insight Otomatis`, `Alokasi Modal Trading`, `Efisiensi Biaya`, `Akumulasi Modal`, `Status Akun`, `Payback vs Break-even`, `Log Withdrawal`, `Performa per Prop Firm`, dan `Ledger Akun` merupakan panel dalam satu tracker privat, bukan fitur yang harus disebar ke banyak alat. Tombol tambah akun, withdrawal, sync, export, backup/import, reset, dan kurs USD/IDR adalah kontrol tracker yang harus tetap satu kelompok. Data tracker saat ini menyatakan tersimpan lokal di browser dengan opsi sync; jangan mengasumsikan data sudah cloud-only.

### Trade Management — tab kontrol
- [x] View `control` tetap menjadi tab pertama khusus superadmin; tidak ditampilkan kepada member/verified maupun saat superadmin memakai mode Lihat sebagai.
- [~] Aksi berisiko tinggi tetap memakai runtime dan handler asli. QA konfirmasi, state disabled/loading, dan log hasil masih wajib sebelum dinyatakan selesai.
