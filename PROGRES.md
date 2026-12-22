# PROGRES.md
## Golden Break Capital — Trading Tools
Pembaruan: 20 Desember 2026
Repository: `farid-store/mystery-gacha`
Branch: `main`

## Aturan utama proyek
- Target inventaris: 15 trading tools. Jangan menghitung jumlah tools dari empat file lama.
- `akun.ts` DILARANG menjadi acuan UI/UX atau sumber cetak biru Terminal Chart. Jangan membuka/menggunakannya untuk membangun Terminal Chart kecuali user secara eksplisit mengubah aturan ini.
- `terminal.ts`, `qdom.ts`, dan `backtest.ts` bukan cetak biru UI/UX. Submenu baru dibangun dari nol, bukan copy lalu timpa.
- Untuk Terminal Chart, `ai-terminal-analyzer/index.html` hanya boleh menjadi referensi integrasi/konfigurasi widget TradingView. Jangan menyalin UI, layout, warna, navigasi, atau struktur presentasinya.
- Fokus hanya trading tools dan dependensi terkait. Jangan ubah Member, Community, Gacha, Support kecuali diminta.
- Semua tools memakai satu sumber MT5 milik Admin. Member yang lolos level Admin melihat data Admin yang sama.
- UID hanya untuk autentikasi dan membaca role/level, bukan memilih atau membatasi akun MT5.
- Akses hanya berdasarkan level yang ditentukan Admin. Tidak ada syarat IB approval atau status `approved`.
- Header/footer/navbar global harus konsisten. Navbar tepat 7 tombol; jangan buat navigasi global ganda.
- UI premium, bersih, profesional; navy/graphite dengan aksen gold secukupnya; responsif desktop dan mobile.
- Jangan menghapus file/database/logika lama tanpa audit dan instruksi.
- Status dibuat, di-commit, build, deploy, dan lulus uji adalah status berbeda. Jangan mengklaim selesai tanpa bukti.

## Inventaris 15 tools
1. Account Dashboard — overview akun, Balance/Equity/Floating/Margin, curves, risk status, EA sync, posisi.
2. Market Analysis — Trend MTF, liquidity, order book, key levels, Fibonacci, market structure.
3. Trade Management — open positions, pending orders, trade history, filter dan detail.
4. Performance — analytics, win/loss, PnL calendar, portfolio, balance curve, drawdown, Edge Lab, MAE/MFE.
5. Risk & Compliance — risk monitor, margin guard, lot/risk limits, exposure, compliance, challenge tracker, Monte Carlo.
6. Signal Center — signal radar, score, key levels, calibration, signal log, alert.
7. Trading Journal — catatan dan evaluasi trading.
8. Account Manager — multi-account list dan detail.
9. Command Intelligence — data integrity, prop firm survival, market alignment, performance intelligence, market replay, trading cost/ROI, capital flow, ledger, withdrawal log.
10. Share Center — share chart/analysis, recap, certificate, PNG export, QR dan background editor.
11. News — economic calendar, news feed, impact/currency filter, event alerts.
12. Terminal Chart — market overview, MTF chart, multi-pair, drawing tools, macro radar, news/calendar, heatmaps, historical gold, trend log, session clock, AI assistant.
13. Backtest Lab — historical backtest, simulation, entry/SL/TP, risk-reward, stats, equity curve/drawdown, report.
14. Quantum DOM (QDOM) — order book/depth, liquidity walls, bid/ask, order flow, imbalance.
15. Golden Zone Confluence VIP — Golden Zone/Fibonacci, MTF confluence, engulfing, FVG/iFVG, setup entry/SL/TP.

## Status Terminal Chart
Route: `/t/terminal-chart`
Access: registered in `src/terminal/meta.ts`, minLevel `member`; route calls `requireTradingToolAccess`.
Shared shell: `src/app/layout.tsx` supplies the global Nav and Footer. Terminal Chart must not add another global header/nav/footer.
Workspace: `src/components/TerminalChartWorkspace.tsx`.

### Commits
- `35c1d3a6cc887bb4e2d89ab28fb2d9b9beb6d104` — new Terminal Chart workspace.
- `dd2b4afe892dea78a58618b995f2ae089beca7bf` — module registration/access.
- `c2224f60684671af721491cb0550ae5ed49eb25f` — route wiring.
- `3981b4b6e858b63935aa6bbf4010672ae1920fea` — news/calendar, historical range controls, AI placeholder corrected.
- `3a6025ffe1d57f1609d0a781432d10d306d67bbf` — lazy-loaded widgets and current Forex Table element.
- `b99863e2a288388215a9f50924eb419411eb67ea` — previous TradingView Heatmap Web Components (superseded in workspace implementation).
- `86298fc902e9637102b38f0fe9832e904fcc8386` — replace generic chart iframes with Advanced Chart, mini-symbol overview, fixed six-symbol pairs, correct Events widget, larger chart/panel sizing.
- `b1d7ba78cadf4c04d00d91d09293d60b7ef70c3d` — add visible Single/Multi-Timeframe switch, six actual XAUUSD timeframe charts, and match AI Terminal Analyzer's stock/crypto/IHSG/forex heatmap embed scripts/configs.

### Checklist
- [x] Workspace built from scratch and routed.
- [x] Registered for member-level access.
- [x] MTF chart: XAUUSD M1/M5/M15/M30/H1/H4 with explicit Single Chart / Multi-Timeframe view switch.
- [x] Multi-pair: six fixed initial symbols (BTC, ETH, SOL, XAU, DXY, IHSG), editable from each slot; no random pair selection.
- [x] Drawing toolbar available through TradingView chart.
- [x] Macro radar: DXY, US10Y, WTI, SPX.
- [x] News and economic calendar panels added.
- [x] S&P 500 stock heatmap, crypto heatmap, IHSG stock heatmap, global Forex Heat Map, and Forex Cross Rates use TradingView embed scripts/configuration matching AI Terminal Analyzer.
- [x] Historical gold range selector added.
- [x] Trend Log saves locally in browser storage.
- [x] Market session clocks for Sydney, Tokyo, London, New York.
- [x] AI panel no longer pretends to answer; clearly reports backend not connected.
- [ ] AI model endpoint/provider not implemented. Existing `/api/chat` is Live Chat with admin, not AI. Do not reuse it as an AI endpoint.
- [ ] Verify all external TradingView embeds actually render in browser and on mobile; code is committed but runtime is not yet confirmed.
- [ ] Test all chart symbol/timeframe changes and all six chart slots.
- [ ] Test browser local storage and session clock.
- [ ] Test access control for member, verified, VIP, admin.
- [ ] Build and production deployment not confirmed.

### Build/deploy caveat
Vercel status for prior commits reported a failure URL containing `upgradeToPro=build-rate-limit`. This is a Vercel build-rate-limit issue, not proof of TypeScript/build failure or deployment success. Do not mark build/deploy complete until a successful run is observed.

## Account Dashboard notes
- Existing implementation; not newly created as part of Terminal Chart.
- Audit still required for full transaction coverage, Balance Curve calculation, Equity Curve snapshots, incremental merge, desktop/mobile loading.
- Balance Curve should be starting balance plus chronological accumulation of each closed trade's net P/L.
- Equity Curve should use equity snapshots including floating P/L.
- Do not infer frontend correctness from API pagination alone.

## Next steps — Terminal Chart
1. Wait/check Vercel status for latest Terminal Chart commit `b1d7ba78cadf4c04d00d91d09293d60b7ef70c3d`.
2. If rate-limited, retry deployment/build when available; don't report success before status confirms it.
3. Browser-test desktop and mobile; confirm widgets load and no horizontal overflow or shell/nav duplication.
4. Fix any real runtime/widget errors discovered.
5. Decide and implement a secure AI backend only after provider, API key configuration, authentication, usage limits, and image-analysis flow are specified.
6. Update this file after every commit/test/deployment.

## Per-change log
| Date | Area | Change | Commit | Build/deploy/test |
|---|---|---|---|---|
| 2026-12-20 | Terminal Chart | Workspace route, Advanced Chart, Mini Symbol Overview, fixed pairs, real MTF switch, Macro Radar, Events calendar, S&P500/Crypto/IHSG/Forex heatmaps and cross rates | `86298fc`, `b1d7ba7` | Browser test pending; Vercel build rate-limited |


## Status Market Analysis
Route: `/t/market-analysis`
Access: registered in `src/terminal/meta.ts`, minLevel `member`; route uses `requireTradingToolAccess`.
Workspace: `src/components/MarketAnalysisWorkspace.tsx`.
Source endpoint: `/api/market-analysis/source`; reads the shared Admin-owned Firestore `accounts` collection through the existing MT5 source Firebase project. API access is checked against the `market-analysis` tool key and configured Admin level.
Implemented in this first pass:
- [x] Market Analysis module registration and route.
- [x] New responsive workspace shell and instrument/timeframe controls.
- [x] Shared Admin MT5 account heartbeat status with 15-second refresh.
- [x] Explicit unavailable states instead of fabricated chart/analysis values.
- [ ] Historical OHLC/candle feed endpoint from MT5 source.
- [ ] Calculated MTF trend, liquidity map, BOS/CHoCH, Fibonacci/key levels.
- [ ] Supported broker depth/Level II feed for Order Book; account snapshots do not contain depth data.
- [ ] Build, browser test, access-level test, and production deployment confirmation.

### Market Analysis commits
- `613843429b30e4eb3d0632ebbea5ec2cdb08f993` — add Market Analysis workspace.
- `ead21efcf975f55e46a03c8914209f7cc2c69945` — register Market Analysis tool.
- `a4f2ad97c30d74d7400ce17a83c739fb23997738` — route Market Analysis workspace.
- `b30b5d5efbe72fa18f7cfcb9d58867fa73817af8` — add Market Analysis MT5 source endpoint.
- `2684a732b8f3cfa8c9739376d84de2c1368d8526` — make MT5 API access resolve tool-specific level.
- `26376536b84472498099bb32ab9d2b0d3ed6b69a` — connect workspace to scoped source endpoint.

| 2026-12-21 | Market Analysis | Initial workspace, module route, Admin MT5 heartbeat endpoint; candle and depth analysis remain explicitly pending | `6138434`, `ead21ef`, `a4f2ad9`, `b30b5d5`, `2684a73`, `2637653` | Build/browser test/deploy pending |


### Market Analysis — OHLC feed integration update (22 Desember 2026)
Static source audit menemukan feed candle yang sebelumnya belum teridentifikasi:
- Data OHLC disimpan EA/webhook pada `accounts/{accountId}/marketBars`.
- Field normalisasi yang didukung: `time/ts/t/date`, `open/o`, `high/h`, `low/l`, `close/c`, `symbol`, `timeframe/tf`.
- Pemilihan akun mengikuti prioritas yang sama dengan Account Dashboard: LIVE (heartbeat ≤20 detik), recently offline (≤60 detik), lalu heartbeat terbaru, kemudian updatedAt dan ID.
- API baru membaca maksimum 500 marketBars dari akun Admin terpilih, memvalidasi OHLC, memfilter simbol dan timeframe secara ketat, lalu mengirim maksimum 300 candle yang valid.
- Workspace sekarang menggambar candlestick SVG dari candle MT5 dan menghitung konteks awal: bias harga vs mean 20 bar, range high/low 60 bar, swing range 12 bar, dan Fibonacci retracement dari range 60 bar.
- Data simbol/timeframe kosong atau tidak cocok sengaja dikecualikan agar chart tidak mencampur candle lintas instrumen/timeframe.
- Order Book/Level II tetap belum tersedia karena koleksi `marketBars` adalah OHLC, bukan market depth.
- Pivot swing terkonfirmasi ditambahkan dengan aturan 2 candle kiri + 2 candle kanan; level swing high/low terbaru dan sebelumnya ditampilkan.
- Structure Monitor kini menandai close di atas/bawah pivot terkonfirmasi. Label BOS/CHoCH belum diberikan karena klasifikasi arah struktur sebelumnya belum divalidasi.
- Liquidity Range kini mendeteksi kandidat equal-high/equal-low dari pivot berulang dengan toleransi berbasis range; ini hanya kandidat pool, bukan sinyal entry atau konfirmasi sweep.
- Multi-Timeframe Trend Alignment kini membaca M5, M15, M30, H1, H4, dan D1 dari akun Admin dan simbol yang sama. Bias dihitung dari close terakhir vs mean 20 candle; minimal 20 candle per timeframe, selain itu status insufficient.
- Query timeframe dipisah agar candle M1 tidak menyingkirkan candle H1/H4/D1. Dokumen tiap timeframe diambil dari partisi Firestore `timeframe`, lalu diurutkan berdasarkan waktu dan dipotong ke 300 candle untuk chart atau 50 candle untuk ringkasan MTF. Ini menghindari pemotongan dokumen terbaru secara acak akibat `limit()` tanpa urutan waktu.
- Refresh UI menjadi 60 detik. Koleksi `marketBars` pada mode webhook tercatat sebagai trade-context-limited, bukan jaminan histori pasar lengkap; jumlah dokumen aktual tetap perlu diuji di Firestore.
- Skema yang didokumentasikan untuk `marketBars/{symbol}_{tf}_{time}` memakai field `symbol`, `timeframe`, `time`, `timeMs`, OHLC, `volume`, `day`, dan `updatedAt`; query timeframe menggunakan field `timeframe`.
- Klasifikasi BOS/CHoCH, validasi liquidity sweep, integrasi Level II, dan pengujian browser masih belum selesai.

Commit lanjutan:
- `1b80333816e857a93f64d1e9013367cabdc16cf5` — endpoint membaca Admin MT5 marketBars.
- `8eabf49dd68b9a9c2df78e9a9a5e17ac5fb42ec8` — chart candlestick dan kalkulasi konteks awal.
- `de00bf29b25aa42fabe45888e6c83d683746ae3d` — filter ketat agar OHLC tanpa symbol/timeframe tidak tercampur.

| 2026-12-22 | Market Analysis | Integrasi awal candle MT5 marketBars, candlestick chart, basic range/bias/Fibonacci; MTF lanjutan dan depth masih pending | `1b80333`, `8eabf49`, `de00bf2` | Vercel pending; browser/build belum diuji |


| 2026-12-22 | Market Analysis | Pivot swing terkonfirmasi, close-break monitor, dan kandidat equal-high/equal-low liquidity pools | `5935b54` | Commit tersimpan; build/browser belum diuji |


| 2026-12-22 | Market Analysis | MTF trend alignment M5–D1, query candle terpisah per timeframe, pembatasan read dan refresh | `bfb5eec`, `fdec21b`, `cc30d29`, `c8a9c71`, `60c5a68`, `1bea302`, `ae4d2b5` | Commit tersimpan; build/browser dan validasi skema dokumen aktual belum diuji |


| 2026-12-22 | Market Analysis | Validasi skema marketBars dari blueprint; query MTF dipisah per field timeframe dan candle diurutkan sebelum dipotong | `ceba280` | Commit tersimpan; build/browser dan verifikasi data runtime belum dilakukan |

### Market Analysis — Structure & Range Context (22 Desember 2026)
- Structure sequence ditambahkan: HH+HL = bullish structure; LH+LL = bearish structure. Jika swing tidak searah/kurang lengkap, status tetap unclassified.
- Close candle terakhir yang menembus pivot high/low terkonfirmasi diklasifikasikan sebagai BOS bila searah struktur, atau CHoCH bila berlawanan. Break pada struktur unclassified tidak dipaksakan menjadi BOS/CHoCH.
- Liquidity sweep validation ditambahkan secara konservatif: wick candle terakhir harus menembus equal-high/equal-low pool lebih dari tolerance, lalu candle yang sama harus close kembali di dalam level. Ini hanya validasi candle terakhir, bukan pemindaian seluruh histori atau sinyal entry.
- Premium/Discount ditambahkan memakai midpoint dari 60-bar high-low range: di atas EQ = Premium, di bawah EQ = Discount, sama dengan EQ = Equilibrium.
- Range panel menampilkan EQ, zona harga, dan status sweep; Structure Monitor menampilkan klasifikasi struktur dan break.
- Semua perhitungan berasal dari OHLC MT5 Admin yang sudah diterima API. Jika histori candle/pivot tidak cukup, klasifikasi tidak dibuat.
- Belum ada integrasi Order Book/Level II. Build, browser, data runtime, dan access-level tests masih pending.

| 2026-12-22 | Market Analysis | Klasifikasi BOS/CHoCH, validasi wick-rejection sweep pada candle terakhir, dan Premium/Discount berbasis EQ 60-bar | `4d35548` | Commit tersimpan; build/browser/runtime belum diuji |

### Market Analysis — Key Levels (22 Desember 2026)
- Panel Price Reference Map ditambahkan untuk range high/low 60 candle, confirmed swing high/low, dan equilibrium 50%.
- Level diberi label sebagai reference teknikal, bukan order level broker atau rekomendasi entry.
- Alert otomatis belum diaktifkan. Sebelum membuat alert, perlu audit sistem notifikasi/push yang sudah ada agar tidak membuat kanal atau permission baru yang bertabrakan.
- Vercel untuk commit dokumentasi sebelumnya masih berstatus pending; build dan browser test belum terkonfirmasi.

| 2026-12-22 | Market Analysis | Panel Key Levels: 60-bar range, confirmed swing, dan equilibrium reference | `976e94d` | Commit tersimpan; build/browser pending |

### Notification integration audit — Market Analysis (22 Desember 2026)
- Audit menemukan sistem yang dapat dipakai ulang: `notificationSettings/global`, Admin Notification Composer, kategori global, inbox `notifications`, FCM multicast, `PushMessageHandler`, dan `firebase-messaging-sw.js`.
- Kategori `market_analysis` ditambahkan ke daftar kategori yang divalidasi API, default settings, halaman pengaturan Admin, serta daftar uji push.
- Kategori `price_alert` yang sebelumnya sudah ada di pengaturan juga didaftarkan ke validator, test-push, dan composer. Sebelumnya kategori itu belum termasuk `NOTIF_CATEGORIES`, sehingga tidak dapat dipilih melalui composer/test API.
- Test push kategori tetap memakai alur sistem yang ada; tidak mengubah payload FCM, service worker, penyimpanan token, atau permission.
- Belum ada event source Market Analysis yang mengirim alert otomatis dari candle baru. Endpoint MT5 signal webhook saat ini memproses event sinyal VIP, bukan perubahan OHLC/marketBars. Koleksi `marketBars` dibaca oleh endpoint Market Analysis, tetapi jalur penulisannya tidak ditemukan di repo aplikasi ini.
- Endpoint `/api/cron/price-alerts` dan UI konfigurasi Binance price alert memang ada, tetapi proyek sebelumnya menetapkan tidak memakai cron; endpoint itu tidak dipakai atau diubah dalam pekerjaan ini.
- Alert otomatis Market Analysis masih menunggu identifikasi jalur event candle MT5 yang benar. Jangan polling endpoint publik atau menganggap cron berjalan.
- Build, browser, dan push delivery test belum dijalankan.

| 2026-12-22 | Notifications | Daftarkan kategori Market Analysis dan Price Alert pada validator, admin settings, composer, dan push test | `213c5fe`, `f0ae244`, `45d50f9`, `cf2f7a3`, `c653674` | Commit tersimpan; build/browser/push test pending |

### Market Analysis — Trace producer OHLC & alert readiness (22 Desember 2026)
- Producer eksternal ditemukan di repo terpisah `farid-store/funded-journey`, file `api/webhook.js`. EA yang ditemukan di Library: `FaridFX_FiboManager_EA_MaxFL_v4.16.mq5`.
- EA membangun `chartBars` melalui `BuildChartBarsJson()` memakai `CopyRates(_Symbol, InpShareChartTF, 1, ...)`; start position 1 berarti candle berjalan dilewati dan hanya candle tertutup dikirim. Default `InpShareChartTF` adalah M5. EA mengirim histori awal lalu candle baru berdasarkan `g_lastChartBarSentTime`; payload juga dapat memuat candle konteks trade dari `AppendTradeBars()`.
- Webhook menyimpan ke `accounts/{login}/marketBars`, dengan deduplikasi berdasarkan simbol/timeframe/timestamp dan pemeriksaan perubahan OHLC.
- Batas penting: `MARKET_BARS_MODE` default di webhook adalah `trade_only` (kecuali ENV deployment mengubahnya). Dalam mode ini, OHLC hanya ditulis di jendela posisi aktif atau trade yang baru ditutup; candle chart di luar jendela tersebut dibuang. Karena itu koleksi bukan feed historis/continuous yang dijamin.
- EA log yang tersimpan pada Library menunjukkan respons HTTP 200 dengan `marketBarsWritten` hanya 1–2 saat puluhan candle dikirim; EA lalu mencatat ACK ERROR dan mencoba ulang. Ini konsisten dengan filter trade-only, tetapi penyebab setiap kejadian perlu diverifikasi pada deployment/ENV aktual.
- Market Analysis saat ini membaca koleksi yang sama, jadi status MTF dan struktur hanya valid jika sampel OHLC cukup. Jangan mengklaim full-market live coverage dari data ini.
- Alert otomatis belum dihubungkan. Rancangan aman berikutnya: event hanya dari candle tertutup yang benar-benar diterima/ditulis, dedup per account+symbol+timeframe+bar timestamp+alert type, lalu push melalui FCM yang sudah ada. Sebelum implementasi, perlu pastikan mode ENV deployment, cakupan simbol/timeframe, dan apakah writer menerima semua candle yang diperlukan. Tidak memakai cron atau polling baru.
- Tidak ada perubahan pada repo `funded-journey` atau EA dalam tahap audit ini. Build, runtime Firestore, dan delivery push masih pending.

| 2026-12-22 | Market Analysis | Trace EA → webhook → Firestore marketBars; temukan batas trade_only dan risiko ACK OHLC | Audit source `funded-journey/api/webhook.js` + EA v4.16 | Source traced; deployment ENV dan runtime coverage belum diverifikasi |

### Market Analysis — Event-driven liquidity sweep alerts (22 Desember 2026)
- Menambahkan deteksi liquidity sweep dari candle tertutup pada snapshot OHLC yang sudah tersedia di callback webhook Mystery Gacha. Tidak menambah cron, scheduler, polling, atau mengubah producer eksternal.
- Deteksi memakai 20 candle historis sebelum candle tertutup terakhir; bullish sweep = wick menembus prior low lalu close kembali di atas level, bearish sweep = wick menembus prior high lalu close kembali di bawah level.
- Event diberi ID deterministik dari account, symbol, timeframe, timestamp candle, dan arah; Firestore transaction mencegah event yang sama diklaim dua kali.
- Notifikasi memakai kategori `market_analysis` dan helper FCM/inbox yang sudah ada. Isi pesan menegaskan bahwa sweep adalah informasi struktur pasar, bukan sinyal entry.
- Pemicu hanya berjalan ketika endpoint `mt5-signal` yang sudah ada dipanggil. Audit read-only pada producer menunjukkan callback ini terkait perubahan state hash sinyal VIP, bukan callback setiap candle. Karena producer eksternal tidak diubah, alert ini bersifat opportunistic saat callback tersebut berjalan, bukan jaminan notifikasi setiap candle baru. Cakupan OHLC juga dibatasi mode `trade_only` yang dapat membatasi histori.
- Tidak ada perubahan pada `farid-store/funded-journey`, EA, atau endpoint cron. Producer hanya dibaca untuk memverifikasi perilaku callback. Build, lint, runtime Firestore, dan push delivery belum diuji.

| 2026-12-22 | Market Analysis | Tambah event-driven liquidity sweep alert dengan deduplikasi dan FCM existing | `e3b6cea`, `0a74c63`, `568ac9c` | Implementasi source tersimpan; build/runtime/push test pending |

### Market Analysis — Alert delivery resilience (22 Desember 2026)
- Helper `notifyAllUsers` kini mengembalikan status boolean: sukses setelah inbox broadcast dan seluruh batch push diproses; false jika kategori dinonaktifkan atau delivery mengalami exception. Caller lama yang mengabaikan return value tetap kompatibel.
- Event Market Analysis berstatus `delivery_failed` jika dispatch gagal dan dapat diklaim ulang pada callback berikutnya. Event yang sudah `dispatched` atau sedang `dispatching` tidak dikirim ulang. ID notifikasi inbox broadcast juga deterministik per event sehingga retry tidak membuat item inbox duplikat; push memakai tag yang sama.
- Dispatch Market Analysis diisolasi dengan try/catch setelah alur VIP. Kegagalan Market Analysis tidak lagi mengubah hasil pemrosesan VIP yang sudah berhasil menjadi HTTP 500.
- Build, typecheck, Firestore transaction runtime, dan push delivery test tetap perlu dijalankan; Vercel sebelumnya terkena build rate limit.

| 2026-12-22 | Notifications / Market Analysis | Tambah hasil delivery, retry untuk event gagal, dan isolasi error dari VIP | `6d45908`, `5036ac7`, `ac217fe`, `4c9e641`, `831c960` | Build/runtime/push belum diuji |

### Market Analysis — Idempotent notification duplicate handling (22 Desember 2026)
- Pemeriksaan duplicate ID pada broadcast inbox kini mengenali kode Firestore/Admin SDK dalam bentuk angka maupun string: `6`, `409`, `already-exists`, dan variasi underscore.
- Error lain tetap dilempar ke penanganan kegagalan delivery; tidak disamakan sebagai duplicate. Ini mencegah retry event menganggap konflik ID sebagai kegagalan hanya karena format kode SDK berbeda.
- Tidak mengubah payload FCM, penerima, token, atau alur webhook. Build dan runtime test masih perlu dijalankan.

| 2026-12-22 | Notifications | Perkuat deteksi duplicate Firestore ID untuk retry broadcast idempotent | `237daa0` | Source commit; build/runtime/push belum diuji |


### Market Analysis — Hybrid OHLC source (22 Desember 2026)
- Market Analysis kini memiliki pemilih sumber data per workspace: Admin MT5 atau Binance USDⓈ-M Perpetual. Default tetap Admin MT5 agar perilaku lama tidak berubah.
- Mode Binance hanya menyediakan dua instrumen yang diminta: XAUUSDT dan QQQUSDT. Simbol MT5 yang ada tetap tersedia saat sumber MT5 dipilih.
- Endpoint OHLC memeriksa `exchangeInfo` Binance untuk memastikan kontrak berstatus TRADING, bertipe PERPETUAL, dan quote asset USDT sebelum mengambil candle.
- Candlestick chart dan seluruh kalkulasi Market Analysis (bias, MTF, liquidity, structure, Fibonacci, key levels) memakai satu sumber yang dipilih pada request yang sama; data MT5 dan Binance tidak dicampur.
- OHLC Binance diambil dari endpoint publik USDⓈ-M Futures klines tanpa API key. Respons exchangeInfo di-cache 60 detik dan klines 15 detik; UI tetap refresh 60 detik. Tidak menambah cron, scheduler, atau mengubah repo `funded-journey`.
- Status feed dan label sumber mengikuti sumber terpilih. Kegagalan Binance ditampilkan sebagai error, tanpa fallback diam-diam ke MT5.
- Build, typecheck, browser, API runtime, serta validasi simbol/timeframe pada deployment masih perlu diuji.

- Hardening lanjutan: request Binance memiliki timeout 10 detik; status feed menjadi offline jika respons candle kosong; UI membedakan label market feed Binance dari akun MT5; teks heartbeat diganti menjadi data update agar tidak menyesatkan saat memakai Binance. JSX literal newline yang sempat tersisip juga sudah dibersihkan.
- Verifikasi kode melalui pembacaan ulang file: source selector, mapping QQQUSDT/XAUUSDT, candle-only-closed filter, MTF selected source, dan label chart ditemukan pada `main`. Belum ada GitHub Actions workflow run untuk commit ini; build Next.js/TypeScript dan browser runtime tetap belum teruji.

- Koreksi integrasi Binance setelah audit dokumentasi produk: XAUUSDT dan QQQUSDT termasuk TradFi perpetual (`TRADIFI_PERPETUAL`), bukan kontrak `PERPETUAL` crypto standar. Validasi exchangeInfo sekarang mensyaratkan `TRADIFI_PERPETUAL` berstatus TRADING dan quote USDT; OHLC diambil dari `/fapi/v1/continuousKlines` dengan `contractType=TRADIFI_PERPETUAL`. Ini menggantikan endpoint `/fapi/v1/klines` yang tidak tepat untuk kedua instrumen tersebut.


### Market Analysis — QQQ Synthetic Liquidity Wall Estimator (22 Desember 2026)
- Menambahkan endpoint internal /api/market-analysis/qqq-walls, dilindungi akses tool market-analysis.
- Kalkulasi tanpa API options berbayar/key: mengambil Binance USDⓈ-M market depth QQQUSDT, aggregated trades, ticker reference, dan candle 1 menit.
- Harga dikelompokkan ke bucket tetap USD 0,25 agar identitas level stabil antar-snapshot. Skor relatif 0–100: sebelum tersedia snapshot pembanding, bobot depth 35%, aggressor flow 30%, volume profile 20%, reaksi candle 15%; setelah snapshot pembanding tersedia, bobot depth 25%, aggressor flow 30%, volume profile 20%, reaksi candle 10%, persistensi depth 15%.
- Buy-side candidates diberi label Estimated Put/Buy Wall; sell-side candidates Estimated Call/Sell Wall. Maksimum lima level per sisi ditampilkan menurut skor relatif.
- UI menampilkan harga, skor, notional depth/trade, perubahan depth dibanding snapshot terakhir (Depth Δ), persistensi, jumlah transaksi, level depth, ukuran bucket, timestamp snapshot, waktu transaksi terbaru, dan jumlah snapshot pembanding. Level teratas yang berada dalam rentang chart digambar sebagai garis put-wall proxy (hijau) dan call-wall proxy (merah). Hanya aktif pada sumber Binance dan instrumen QQQUSDT; mode MT5 dan instrumen lain tidak berubah.
- Arah flow dikoreksi: sell-initiated trades yang menghantam bid menjadi komponen konfirmasi buy-wall; buy-initiated trades yang mengangkat ask menjadi komponen konfirmasi sell-wall. Persistensi membandingkan notional bucket bid/ask dengan hingga lima snapshot tersimpan di Firestore aplikasi pada `marketAnalysisState/qqq-usdt-depth`. Snapshot disimpan paling cepat setiap 30 detik, dibandingkan bila jarak snapshot 10–180 detik, dan bucket harga tetap USD 0,25 agar key stabil. Hanya data agregat depth yang disimpan; tidak ada data UID/akun member. Bila belum ada snapshot pembanding, bobot persistensi belum dipakai.
- Label menjelaskan bahwa model adalah synthetic liquidity, bukan options Open Interest/Gamma Exposure, bukan identifikasi whale, dan tidak menjamin level akan bertahan. Order book dapat berubah/dibatalkan.
- Data diambil dari endpoint publik Binance tanpa API key. UI refresh 60 detik; fetch memakai revalidation 15 detik. Tidak memakai cron atau scheduler.
- Build, TypeScript, endpoint runtime, validasi QQQUSDT TradFi perpetual depth/aggTrades availability, dan browser test belum dijalankan. Jika Binance tidak menyediakan salah satu endpoint untuk kontrak ini, panel akan menampilkan unavailable tanpa membuat data pengganti.
- Tidak ada perubahan pada repo farid-store/funded-journey.

| 2026-12-22 | Market Analysis | Implement QQQ synthetic liquidity wall estimator, aggressor-side flow, Firestore five-snapshot persistence, chart overlays | Committed | Build/runtime/browser validation pending |

- Follow-up commit: aggressor-side flow direction, durable five-snapshot Firestore history in the application Firebase project, fixed USD 0.25 buckets, persistence visibility, latest trade timestamp, and authorization-before-cache check. Firestore write throttle is 30 seconds; no cron or scheduler.

- Follow-up algoritma: tiap level kini menampilkan perubahan notional depth (%) terhadap snapshot sebelumnya untuk membantu melihat penambahan/pengurangan likuiditas. Ini indikator perubahan antrean, bukan bukti spoofing.


### Market Analysis — QQQ Liquidity Withdrawal & Absorption (22 Desember 2026)
- QQQ synthetic wall API kini membandingkan bucket bid/ask pada snapshot terakhir dengan snapshot sebelumnya.
- Liquidity Withdrawal hanya ditandai bila depth sebelumnya termasuk konsentrasi besar (minimal 35% dari bucket terbesar pada sisi tersebut) dan depth bucket yang sama turun menjadi maksimal 25% dari nilai sebelumnya. Peristiwa ditampilkan sebagai Withdrawn beserta notional sebelum/sesudah dan persentase perubahan.
- Status wall aktif: Strong, Weakening, atau New / Unconfirmed. Weakening dipicu penurunan depth minimal 35%; Strong memerlukan skor relatif minimal 55 dan, bila snapshot pembanding tersedia, persistensi minimal 35%.
- Potential Bid Absorption memerlukan sell-aggressor flow, bid depth yang masih ada, reaksi candle yang menolak harga lebih rendah, dan persistensi depth. Potential Ask Absorption memakai kriteria simetris untuk buy-aggressor flow dan ask depth.
- UI menampilkan daftar Liquidity Withdrawal dan Potential Absorption di bawah peta buy/sell wall. Semua indikator bersifat heuristik dari data agregat, bukan identifikasi whale, bukti spoofing, atau jaminan arah harga. Perbandingan hanya valid untuk bucket harga yang sama dan snapshot pembanding yang tersedia.
- Tidak menambah API berbayar/key, cron, scheduler, atau mengubah repo `farid-store/funded-journey`.
- Build, TypeScript, Binance endpoint runtime, Firestore transaction, dan browser test belum dijalankan; Vercel sebelumnya terkena build rate limit.

| 2026-12-22 | Market Analysis | Tambah deteksi liquidity withdrawal, status wall, dan kandidat absorption QQQ | `7aef81c`, `926c06b` | Source commit; build/runtime/browser validation pending |


## 2026-12-22 — Binance OHLC compatibility fix
- Market Analysis no longer blocks candle retrieval on `/fapi/v1/exchangeInfo` or strict `TRADIFI_PERPETUAL` metadata matching. This removes the `binance_contract_status_unavailable` failure mode when metadata is unreachable while market-data endpoints remain available.
- OHLC now follows the same direct public Futures kline path used by QDOM: `/fapi/v1/klines?symbol=...&interval=...`, with `continuousKlines` as fallback.
- QQQ wall candle-reaction input now uses the same standard Futures `klines` endpoint; order-book and aggTrades inputs are unchanged.
- No paid API, API key, cron, or funded-journey repository changes.
- Runtime/build verification still required after deployment; Binance endpoint availability can vary by instrument and market session.


### Global navigation loading — Trading Tools (22 Desember 2026)
- Menambahkan indikator progress tipis beraksen gold pada navigasi internal same-origin; indikator selesai setelah pathname berubah dan memiliki timeout pengaman 15 detik agar tidak tertinggal jika navigasi gagal.
- Mendukung klik menu/link internal, browser Back/Forward, serta menghormati modifier-click, tab baru, link eksternal, dan download.
- Menambahkan skeleton workspace responsif untuk route dinamis `/t/[name]`, halaman hub `/terminal`, dan `/account-dashboard`. Header/footer/navbar global tetap dipertahankan oleh root layout; tidak membuat navigasi duplikat.
- Skeleton menggunakan placeholder berukuran mendekati struktur dashboard/chart, bukan spinner layar kosong. Aksesibilitas `aria-busy`/status dan preferensi reduced-motion diperhatikan.
- Tidak mengubah API, kalkulasi trading, webhook, sumber data, atau repo `farid-store/funded-journey`.
- Belum ada build, browser navigation test, atau verifikasi runtime; deployment Vercel juga belum dikonfirmasi.


### Market Analyst — QDOM chart data-fetch parity (22 Desember 2026)
- Market Analyst OHLC now follows QDOM's public chart-data retrieval order: Binance USDⓈ-M Futures `/fapi/v1/klines` first, then Binance Spot `/api/v3/klines`, then the public `data-api.binance.vision` mirror.
- Removed the separate `continuousKlines` fallback from this chart path; no UI, layout, styling, or QDOM components were copied.
- Kline parsing keeps valid returned candles in chronological order, including the current in-progress candle, matching QDOM's chart feed behavior.
- The selected timeframe remains mandatory; auxiliary MTF timeframe failures do not prevent the selected chart from loading.
- Source label now identifies the Futures → Spot fallback policy accurately. No paid API/key, cron, or changes to `farid-store/funded-journey`.
- Build, endpoint runtime, and browser validation remain pending; previous Vercel build-rate-limit status means deployment is not yet confirmed.

| 2026-12-22 | Market Analysis | Samakan metode pengambilan OHLC chart dengan QDOM tanpa mengambil UI/UX | `a249b02` + follow-up source-label commit | Source committed; deployment/runtime validation pending |


## Backtest Lab — standalone workspace (22 Desember 2026)
Route: `/t/backtest-lab`
Registry: `src/terminal/meta.ts`, key `backtest-lab`, minimum level `member`.
Workspace: `src/components/BacktestLabWorkspace.tsx` + scoped stylesheet `BacktestLabWorkspace.module.css`.
- [x] Workspace baru terpisah dari halaman legacy `src/terminal/pages/backtest.ts`; file lama dan backup tidak diubah.
- [x] Route dilindungi `requireTradingToolAccess("backtest-lab")`; modul terdaftar untuk level member sesuai kontrol akses berbasis level Admin.
- [x] Import OHLC CSV/TSV ekspor MT5, validasi OHLC, pengurutan timestamp, deduplikasi candle, dan batas minimal 20 candle.
- [x] Candle replay: play/pause, step -1/+1/+10, kecepatan replay, progress, chart candlestick.
- [x] Simulasi posisi BUY/SELL dengan Entry, SL, TP, lot; validasi level entry; spread dan komisi; kalkulasi lot berbasis risk % dan contract size.
- [x] Eksekusi SL/TP candle-by-candle. Bila SL dan TP tersentuh pada candle yang sama, gunakan asumsi konservatif SL lebih dahulu.
- [x] Statistik trade tertutup: net P/L, win rate, profit factor, max drawdown, jumlah win/loss, equity curve, trade history, ekspor CSV.
- [x] Autosave dan pemulihan sesi lokal melalui localStorage browser.
- [x] Cloud save/restore Firestore lintas perangkat memakai Firebase Auth Golden Break yang sudah login (tanpa login kedua): API memverifikasi Firebase ID token, mengambil UID dari token server-side, lalu menyimpan di `users/{uid}/backtestLabSessions/default`. Tidak menerima UID dari client. Local fallback juga dipisahkan per UID.
- [ ] Belum ada multi-session manager (buat/rename/duplikasi beberapa backtest terpisah); saat ini satu sesi default per akun.
| Fitur Backtest Lab | Status | Catatan |
|---|---|---|
| Firestore cloud save/restore | Selesai (source) | Menggunakan sesi login Golden Break yang sama; data terisolasi per UID server-side. State posisi, pending order, chart studies, dan rule settings ikut disimpan. |
| Pending orders dan multi-position | Source selesai | Multi posisi aktif bersamaan; market, limit, dan stop orders; pending order dapat dibatalkan; replay memproses setiap candle termasuk saat step +10. |
| Drawing dan indikator chart | Source selesai | SMA 20/50 dan horizontal price levels manual dengan label, tampil di chart dan tersimpan pada sesi. |
| Prop firm rule engine | Source selesai (guardrail) | Blokir order baru saat daily closed-P/L loss limit, max closed-equity drawdown, profit target, atau max closed trades/day tercapai. Belum meniru semua variasi aturan firm (equity intraday, trailing drawdown, reset timezone, floating loss, news/weekend rules). |
| Build dan pengujian desktop/mobile | Menunggu CI/browser | Workflow GitHub Actions ditambahkan untuk TypeScript dan Next.js production build. Pengujian browser desktop/mobile belum dilakukan; deployment tidak diklaim. |


- [ ] Belum ada pengujian build/TypeScript, browser desktop/mobile, akurasi eksekusi terhadap tick/intrabar, dan production deployment. Candle OHLC saja tidak mengungkap urutan tick di dalam candle; asumsi SL-first menghindari hasil optimistis saat kedua level tersentuh.
- [ ] Contract size, spread, dan komisi harus dikonfigurasi sesuai spesifikasi broker/simbol. Default hanya nilai awal simulasi, bukan spesifikasi universal.

- `77d3bcf` — add authenticated Firestore session API (`GET`/`PUT`/`DELETE`) scoped to the existing Golden Break UID.
- `ef7ef29` — connect Backtest Lab cloud restore/autosave to the existing Firebase Auth session.
- `d459046` — isolate local fallback sessions per authenticated UID and clear cloud + local session together.
### Backtest Lab commits
- `e48688f` — create standalone Backtest Lab workspace and core simulation.
- `c263801` — add responsive Backtest Lab styling.
- `4ee3b25` — wire protected `/t/backtest-lab` route.
- `451c38d` — register Backtest Lab in trading tools.
- `5062c05` — use supported module icon.
- `fa68d09` — normalize dotted MT5 date values and preserve same-candle SL-first explanation.
- `d6ef9cb` — align currently registered tools with the documented roadmap order.

| 2026-12-22 | Backtest Lab | Standalone CSV-driven replay workspace, execution ticket, core stats/equity and local autosave | `e48688f`, `c263801`, `4ee3b25`, `451c38d`, `5062c05` | Source committed; build, browser, data-accuracy and deployment validation pending |

### Cloud identity and ownership
Backtest Lab does not create a separate login. It reuses the existing Golden Break Firebase Auth session. The browser sends its Firebase ID token; API routes verify it through `requireUser`, derive `user.uid` on the server, and only access that UID's `users/{uid}/backtestLabSessions` subcollection. Client-supplied UID is ignored/not accepted. Each member can only read, write, and delete their own Backtest Lab session through the authenticated API.

### Backtest Lab — multi-position, pending orders, chart studies & rule guardrails (22 Desember 2026)
- Menambahkan dukungan beberapa posisi aktif pada waktu bersamaan; masing-masing posisi memiliki ID, side, entry, SL, TP, dan lot sendiri, serta dapat ditutup manual secara terpisah.
- Menambahkan pending LIMIT dan STOP untuk BUY/SELL. Pending dapat dibatalkan dan akan aktif saat rentang candle menyentuh level entry. Simulasi mengevaluasi seluruh candle yang dilewati, termasuk saat replay melompat +10 candle; jika SL dan TP sama-sama tersentuh pada candle yang sama, SL-first tetap dipakai.
- Chart menampilkan SMA 20 dan SMA 50 yang dapat diaktif/nonaktifkan, serta horizontal price level manual dengan label dan remove action.
- Menambahkan prop firm guardrails yang dapat dikonfigurasi: daily closed-P/L loss limit, max drawdown, profit target, dan maksimum trade tertutup per hari. Order baru diblokir ketika salah satu batas terpicu.
- Semua posisi aktif, pending orders, drawings, indikator, dan rule settings dimasukkan ke local autosave dan cloud session Firestore menggunakan sesi Golden Break yang sama.
- Batasan: daily loss saat ini berdasarkan trade tertutup pada tanggal WIB aktif; drawdown berdasarkan equity dari trade tertutup. Floating loss, equity intraday, trailing drawdown, reset day timezone khusus tiap firm, serta aturan news/weekend belum disimulasikan.
- Workflow .github/workflows/backtest-lab-validation.yml ditambahkan untuk npm install, npx tsc --noEmit, dan npm run build. Hasil CI dan browser desktop/mobile masih menunggu; source commit bukan bukti build atau deployment sukses.
- Tidak ada perubahan pada repository farid-store/funded-journey.

| 2026-12-22 | Backtest Lab | Multi-position, LIMIT/STOP pending orders, SMA 20/50, horizontal drawings, prop firm guardrails, CI workflow | f070831, feac406, c78b444, e5ec6b2, eb6fe70 | Source committed; CI/browser/deployment validation pending |


### Market Analyst — TradFi perpetual OHLC symbol fix (22 Desember 2026)
- Memperbaiki normalisasi simbol Binance agar menerima alias UI `XAUUSD` / `QQQUSD` maupun simbol kontrak kanonis `XAUUSDT` / `QQQUSDT`.
- Jalur OHLC Binance kini mencoba endpoint continuous contract dengan `pair` dan `contractType=TRADIFI_PERPETUAL` terlebih dahulu, lalu endpoint USDⓈ-M Futures klines sebagai fallback.
- Menghapus fallback Binance Spot untuk instrumen ini karena XAUUSDT dan QQQUSDT yang digunakan Market Analyst adalah instrumen perpetual, bukan pasangan Spot.
- Error kode Binance `-1121` dipetakan menjadi `binance_tradfi_symbol_unavailable` agar kegagalan kontrak tidak tersamarkan sebagai error Spot.
- Tidak mengubah UI/UX QDOM, endpoint QQQ liquidity walls, sumber MT5, kalkulasi Market Analyst, API berbayar, cron, atau repository `farid-store/funded-journey`.
- Source committed. Build, endpoint runtime terhadap Binance, browser test, dan deployment masih perlu diverifikasi; commit ini belum membuktikan feed aktif pada production.

| 2026-12-22 | Market Analyst | Perbaiki alias simbol dan jalur OHLC khusus TradFi perpetual; hilangkan fallback Spot | `efec469` | Source committed; runtime/build/deployment validation pending |


### Backtest Lab — large MT5 CSV import compatibility (22 Desember 2026)
- Memastikan dataset OHLC besar tetap dapat diproses di sesi aktif tanpa dipatahkan oleh batas penyimpanan sesi.
- Dataset lebih dari 12.000 candle tetap diimpor dan digunakan untuk replay di browser, tetapi localStorage autosave dan Firestore cloud sync dilewati karena API sesi saat ini membatasi payload hingga 12.000 candle / 850 KB.
- UI memberi status eksplisit bahwa dataset besar hanya berada di sesi aktif; dataset kecil tetap memakai autosave lokal dan cloud seperti sebelumnya.
- File NAS100 M5 yang diperiksa adalah export MT5 tab-delimited dengan kolom DATE/TIME terpisah; seluruh 99.851 baris OHLC lolos validasi format dan rentang OHLC.
- Tidak mengubah API session, aturan simulasi, kalkulasi, database, maupun repository `farid-store/funded-journey`.
- Build, browser runtime, dan deployment belum diverifikasi.


### Market Analysis — direct Binance candle retrieval parity with Quantum DOM (22 Desember 2026)
- Mode Binance pada Market Analysis sekarang mengambil OHLC langsung dari browser pengguna, bukan melalui API route Vercel. Ini menghindari ketergantungan candle pada lokasi egress server yang dapat ditolak Binance.
- Urutan host candle disamakan dengan Quantum DOM: Binance USDⓈ-M Futures `/fapi/v1/klines` terlebih dahulu, lalu Binance Spot `/api/v3/klines`; bila request Spot gagal di level jaringan, gunakan `data-api.binance.vision` sebagai mirror.
- Futures memakai limit 1.500 candle dan Spot/mirror 1.000 candle, sesuai pola Quantum DOM desktop. Respons OHLC divalidasi, diurutkan kronologis, dan dipetakan ke format internal Market Analysis.
- MTF M5/M15/M30/H1/H4/D1 juga diambil langsung dari browser dengan host strategy yang sama. Kegagalan timeframe tambahan tidak menggagalkan chart timeframe utama.
- Mode Admin MT5 tetap memakai endpoint server yang lama; tidak mengubah akses, database, webhook, atau kalkulasi analisis. Endpoint QQQ liquidity walls tetap terpisah dan tidak termasuk perubahan pengambilan candle ini.
- Tidak mengubah repo `farid-store/funded-journey`, tidak menambah API key, layanan berbayar, cron, atau scheduler.
- Source commit selesai. Build/TypeScript, pengujian browser pada jaringan pengguna, validasi ketersediaan kontrak XAUUSDT/QQQUSDT di endpoint Futures/Spot, dan deployment masih perlu diverifikasi.


- Follow-up source correction: MTF summary tetap diisi untuk timeframe yang sedang dipilih (termasuk M5/M15/M30/H1/H4/D1), bukan hanya timeframe tambahan; menghindari baris bias timeframe terpilih tampil kosong. Commit `5b63edf`.

| 2026-12-22 | Market Analysis | Samakan pengambilan candle Binance secara langsung dari browser dengan Quantum DOM | `d4f1d23`, `5b63edf` | Source committed; build/runtime/browser/deployment validation pending |


### Market Analysis — QQQ wall feed browser-side & chart drawing tools (22 Desember 2026)
- QQQ Liquidity & Wall Intelligence tidak lagi meminta depth/trades/ticker/klines melalui Vercel route yang sebelumnya mengembalikan `binance_qqq_liquidity_data_unavailable`. Keempat endpoint Binance Futures kini diminta langsung dari browser pengguna, mengikuti pola jaringan QDOM.
- Model browser menghitung kandidat buy/sell wall dari depth, agresor trade flow, traded notional, dan reaksi candle. Skor tetap relatif 0–100. Karena tidak ada persistensi snapshot server pada jalur browser ini, model secara eksplisit menandai data sebagai single live snapshot; withdrawal history dan depth persistence tidak diklaim tersedia.
- Tombol retry ditambahkan pada kondisi wall feed gagal. Server route lama tidak dihapus, tetapi tidak lagi menjadi sumber data UI untuk QQQ wall.
- Chart SVG mendapat drawing toolbar: Cursor, Horizontal Line, Trendline, Rectangle, Fibonacci retracement (0.000–1.000), dan Clear Drawings. Drawing berada di state halaman saat ini dan belum disimpan lintas refresh.
- UI chart/panel/toolbar diperhalus dengan hierarchy, spacing, border, background, dan kontrol responsif. Mode MT5 dan pengambilan candle Binance sebelumnya tetap dipertahankan.
- Commit source: `e33189e`, `093ea1d`, `c53c336`, `373497a`.
- Build/TypeScript, interaksi drawing di browser desktop/mobile, validasi akses Binance dari jaringan pengguna, dan deployment masih perlu diuji.

| 2026-12-22 | Market Analysis | Browser-side QQQ synthetic wall model, retry, chart drawing tools, UI polish | `e33189e`, `093ea1d`, `c53c336`, `373497a` | Source committed; build/runtime/browser/deployment validation pending |


### Build fix — optional endpoint pada Fibonacci drawing
- Memperbaiki TypeScript error pada renderer Fibonacci di `MarketAnalysisWorkspace.tsx`: endpoint kedua (`d.b`) sekarang disalin ke variabel lokal dan diperiksa sebelum dipakai di callback `levels.map`.
- Rumus dan level Fibonacci tetap sama; tidak mengubah alur candle, QQQ wall, MT5, API, atau penyimpanan.
- Commit: `dce4af7`.
- Menunggu verifikasi build Vercel setelah commit.


### Backtest Lab — interactive chart drawing tools
- Menambahkan toolbar drawing pada chart replay: Cursor, Horizontal Line, Trendline, Rectangle, Fibonacci, dan Clear.
- Horizontal Line dibuat dengan satu klik; Trendline, Rectangle, dan Fibonacci dibuat dengan dua klik pada chart.
- Drawing disimpan bersama sesi Backtest Lab melalui struktur `drawings` yang sudah ada (local autosave/cloud session), tanpa mengubah endpoint penyimpanan.
- Drawing horizontal lama dengan struktur `price`/`label` tetap dirender agar sesi tersimpan sebelumnya kompatibel.
- Ditambahkan styling toolbar responsif. Build dan interaksi browser masih menunggu verifikasi deployment.
- Commit implementasi: `bf02c95`, `56cc915`, `891912c`, `8a99e28`, `28a0aee`.


### Backtest Lab — expanded TradingView-style drawing toolkit
- Memperluas toolbar dari lima alat dasar menjadi toolkit drawing: Cursor, Crosshair, Horizontal/Vertical Line, Trendline, Ray, Extended Line, Info Line, Rectangle, Ellipse, Fibonacci Retracement, Fibonacci Extension, Parallel Channel, Andrews Pitchfork, Text, Arrow, Price Range, Date Range, Gann Fan, Fibonacci Time Zones, Long Position, dan Short Position.
- Tool dua titik dan tiga titik memiliki alur klik yang sesuai; tiga titik dipakai untuk Fibonacci Extension, Parallel Channel, dan Pitchfork.
- Drawing tetap masuk ke field `drawings` pada autosave lokal/cloud yang sudah ada. Format drawing lama (`price`/`label` dan horizontal lama) tetap didukung.
- Tab Chart Tools diperbarui agar daftar drawing baru tidak membaca properti lama yang tidak tersedia.
- Build, type-check, dan pengujian interaksi browser belum dijalankan; verifikasi akhir masih menunggu deployment.
- Commit rangkaian: `b457af9`, `1ffc5d3`, `d5eacd8`, `e9260ca`, `e13b41e`.

- Kontrol objek tambahan: Undo drawing terakhir, Hide/Show drawings, Magnet snap ke OHLC candle terdekat, dan Clear all. Toolbar dibuat scrollable agar tetap usable di layar kecil.
- Perbaikan JSX conditional untuk visibilitas drawing: `4930ef2`.

- Penyempurnaan final: skala chart membaca semua anchor drawing baru, marker Arrow SVG disiapkan, dan atribut event SVG dikembalikan ke elemen SVG (bukan child group). Commit: `fc1cf4e`, `29061b8`.

- Crosshair aktif dengan garis vertikal/horizontal dan label harga saat pointer bergerak; Text tool menggunakan label yang diisi pada Chart Tools. Commit: `2dd29ee`, `16423c7`.


### Build fix — Backtest Lab drawing price scale
- Memperbaiki TypeScript error pada pengumpulan rentang harga chart: union type drawing tidak memiliki properti `b` yang terdefinisi, sehingga akses dinamis menghasilkan tipe `unknown`.
- Skala chart sekarang hanya membaca anchor yang memang didefinisikan pada tipe drawing: `price`, `points[].price`, atau `a.price` untuk format horizontal lama.
- Tidak mengubah bentuk drawing, renderer, interaksi, penyimpanan sesi, atau logika trading.
- Commit: `deac33e`.
- Menunggu build Vercel berikutnya untuk memastikan tidak ada error lanjutan.
