# Dokumentasi Teknis — Mystery Gacha & Golden Break Capital

> Dokumentasi ini disusun dari source code repository `farid-store/mystery-gacha` pada branch `main`, serta pemeriksaan terhadap konfigurasi dan modul aplikasi yang tersedia.
>
> **Catatan verifikasi website:** URL produksi `https://golden-break-capital.vercel.app/` tidak berhasil dimuat melalui sarana inspeksi pada saat dokumentasi dibuat. Karena itu, bagian Golden Break Capital di bawah memisahkan hal yang dapat dibuktikan dari source code repository dengan hal yang belum dapat diverifikasi langsung pada tampilan website produksi. Jangan menganggap seluruh tampilan produksi telah diuji.

- Repository: https://github.com/farid-store/mystery-gacha
- Website yang diminta: https://golden-break-capital.vercel.app/
- Branch yang diperiksa: `main`
- Snapshot source code: commit `71fff904ba7292b912921a02d2a08bf6bd0ec8b2` (17 Desember 2026)
- Framework: Next.js 15.5.7, React 19, TypeScript 5.6
- Database / Auth: Firebase Authentication, Cloud Firestore, Firebase Admin SDK
- Deployment target yang tersirat dari konfigurasi: Vercel / Next.js runtime

---

## 1. Ringkasan proyek

Repository ini berisi aplikasi Next.js yang menggabungkan beberapa subsistem:

1. **Golden Break Member Hub** — landing page komunitas trading, direktori partner, pengenalan alat analisis, level member, dan reward.
2. **Trading Terminal** — modul chart, backtest, dashboard akun, Quantum DOM, serta indikator Golden Zone VIP. Sebagian modul terminal disimpan sebagai dokumen HTML besar di `src/terminal/pages/` dan disajikan melalui route dinamis.
3. **Mystery Gacha** — sistem undian kartu/reward berbobot, paket gacha, stok hadiah, pity/guarantee, sesi pembukaan, dan riwayat.
4. **Challenges / Missions** — misi bertahap dengan beberapa metode verifikasi, progres peserta, review manual, dan klaim reward.
5. **Reward & Redemption** — pengelolaan reward, penukaran kartu/collection, klaim hadiah, serta pengurangan stok.
6. **Member & Partner Management** — level Member, Verified, VIP, partner broker/prop firm, referral/IB, dan administrasi.
7. **Realtime Trading Signals** — pengambilan data akun/sinyal, pemantauan posisi dan pending order, feed alert, serta push notification VIP.
8. **Admin Dashboard** — panel internal untuk mengelola challenge, gacha, event, reward, promo, member, notifikasi, submission, redemption, partner, dan data IB.
9. **PWA / Push Notifications** — manifest, ikon aplikasi, service worker Firebase Messaging, dan pengelolaan token notifikasi.

Secara arsitektur, UI berada di `src/app` dan `src/components`, endpoint server berada di `src/app/api`, logika domain berada di `src/lib`, sedangkan dokumen terminal HTML berada di `src/terminal`.

## 2. Teknologi dan konfigurasi

### 2.1 Dependencies utama

| Package | Peran |
|---|---|
| `next` | Framework web, App Router, server routes, rendering |
| `react`, `react-dom` | UI |
| `typescript` | Type checking |
| `firebase` | Firebase client SDK dan Authentication/Messaging |
| `firebase-admin` | Verifikasi token, akses Firestore server-side, admin operations |
| `three`, `@react-three/fiber` | Fondasi/komponen visual 3D |
| `server-only` | Mencegah modul server masuk ke bundle browser |

### 2.2 NPM scripts

- `npm run dev` — menjalankan Next.js development server.
- `npm run build` — membuat production build.
- `npm run start` — menjalankan production server hasil build.

Tidak terlihat script test, lint, atau typecheck khusus pada `package.json` yang diperiksa.

### 2.3 Environment variables

File contoh `.env.example` mendefinisikan:

| Variable | Fungsi |
|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase client API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase Auth domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase project ID untuk client |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Firebase Storage bucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Messaging sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase app ID |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | VAPID key untuk web push |
| `FIREBASE_PROJECT_ID` | Firebase Admin project ID |
| `FIREBASE_CLIENT_EMAIL` | Service account client email |
| `FIREBASE_PRIVATE_KEY` | Service account private key |
| `ADMIN_EMAILS` | Daftar email admin, dipisahkan koma |
| `CRON_SECRET` | Secret untuk endpoint cron/scheduler |

Jangan commit file `.env.local`, private key, token, atau secret ke repository. `NEXT_PUBLIC_*` memang dapat diakses browser; jangan menaruh kredensial rahasia di variable dengan prefix tersebut.

---

## 3. Struktur direktori lengkap

Tree berikut mencantumkan seluruh path yang terdaftar pada Git tree branch `main` saat pemeriksaan. File biner ditandai sebagai asset; direktori ditampilkan dengan akhiran `/`.

```text
mystery-gacha/
├── .env.example
├── .gitignore
├── README.md
├── next.config.mjs
├── package.json
├── tsconfig.json
├── public/
│   ├── firebase-messaging-sw.js
│   ├── manifest.json
│   ├── gb/
│   │   ├── gb.css
│   │   └── theme/
│   │       ├── LETAKKAN-FILE-THEME-DI-SINI.txt
│   │       ├── cert-config.js
│   │       ├── cert-engine.js
│   │       └── dashboard-ui.css
│   └── icons/
│       ├── apple-touch-icon.png
│       ├── icon-192.png
│       ├── icon-512.png
│       └── icons.txt
└── src/
    ├── app/
    │   ├── api/
    │   │   ├── admin/
    │   │   │   ├── challenges/route.ts
    │   │   │   ├── credits/route.ts
    │   │   │   ├── events/route.ts
    │   │   │   ├── gacha/route.ts
    │   │   │   ├── ib/route.ts
    │   │   │   ├── live-portofolio/route.ts
    │   │   │   ├── members/route.ts
    │   │   │   ├── notifications/route.ts
    │   │   │   ├── partners/route.ts
    │   │   │   ├── promos/route.ts
    │   │   │   ├── push-signal/route.ts
    │   │   │   ├── redemptions/route.ts
    │   │   │   ├── rewards/route.ts
    │   │   │   ├── stats/route.ts
    │   │   │   └── submissions/route.ts
    │   │   ├── challenges/
    │   │   │   ├── route.ts
    │   │   │   └── [id]/
    │   │   │       ├── route.ts
    │   │   │       ├── join/route.ts
    │   │   │       ├── claim/route.ts
    │   │   │       └── tasks/[taskId]/route.ts
    │   │   ├── credits/
    │   │   │   ├── daily/route.ts
    │   │   │   └── promo/route.ts
    │   │   ├── cron/
    │   │   │   └── sync-vip-signals/route.ts
    │   │   ├── events/route.ts
    │   │   ├── gacha/
    │   │   │   ├── history/route.ts
    │   │   │   ├── me/route.ts
    │   │   │   ├── open/route.ts
    │   │   │   ├── packages/route.ts
    │   │   │   └── pull/route.ts
    │   │   ├── me/route.ts
    │   │   ├── member/
    │   │   │   ├── ib/route.ts
    │   │   │   ├── me/route.ts
    │   │   │   ├── partners/route.ts
    │   │   │   ├── push-token/route.ts
    │   │   │   ├── realtime-signals/
    │   │   │   │   ├── route.ts
    │   │   │   │   └── route-backup.ts
    │   │   │   ├── test-push/route.ts
    │   │   │   └── vip-indicator/route.ts
    │   │   ├── notifications/route.ts
    │   │   ├── redemptions/
    │   │   │   ├── route.ts
    │   │   │   └── [id]/claim/route.ts
    │   │   ├── referral/route.ts
    │   │   └── session/route.ts
    │   ├── challenges/
    │   │   ├── page.tsx
    │   │   └── [id]/page.tsx
    │   ├── collection/page.tsx
    │   ├── dashboard/
    │   │   ├── page.tsx
    │   │   ├── challenges/page.tsx
    │   │   ├── events/page.tsx
    │   │   ├── gacha/page.tsx
    │   │   ├── ib/page.tsx
    │   │   ├── members/page.tsx
    │   │   ├── notifications/page.tsx
    │   │   ├── promos/page.tsx
    │   │   ├── redemptions/page.tsx
    │   │   ├── rewards/page.tsx
    │   │   └── submissions/page.tsx
    │   ├── events/page.tsx
    │   ├── gacha/page.tsx
    │   ├── hiburan/page.tsx
    │   ├── member/
    │   │   ├── page.tsx
    │   │   └── page-backup.tsx
    │   ├── notifications/page.tsx
    │   ├── partner/page.tsx
    │   ├── rewards/page.tsx
    │   ├── terminal/page.tsx
    │   ├── vip-indicator/page.tsx
    │   ├── t/[name]/route.ts
    │   ├── page.tsx
    │   ├── page-backup.tsx
    │   ├── layout.tsx
    │   ├── globals.css
    │   └── brand.css
    ├── components/
    │   ├── Footer.tsx
    │   ├── Icon.tsx
    │   ├── LiveAdminPortfolio.tsx
    │   ├── Nav.tsx
    │   ├── Nav-backup.tsx
    │   ├── PartnerCard.tsx
    │   ├── RealtimeSignalsSection.tsx
    │   ├── RewardView.tsx
    │   ├── SessionSync.tsx
    │   ├── Toast.tsx
    │   ├── VipIndicatorPanel.tsx
    │   └── gacha/
    │       ├── PackViewer.tsx
    │       └── RarityCard.tsx
    ├── lib/
    │   ├── api.ts
    │   ├── brand.ts
    │   ├── economy.ts
    │   ├── gacha-constants.ts
    │   ├── image.ts
    │   ├── partner.ts
    │   ├── sfx.ts
    │   ├── shareCard.ts
    │   ├── validate.ts
    │   ├── viewas.tsx
    │   ├── vipSignalEngine.ts
    │   ├── auth/
    │   │   ├── AuthProvider.tsx
    │   │   ├── server.ts
    │   │   └── useAdmin.ts
    │   ├── firebase/
    │   │   ├── admin.ts
    │   │   └── client.ts
    │   └── server/
    │       ├── challenges.ts
    │       ├── gacha.ts
    │       ├── members.ts
    │       └── rewards.ts
    ├── styles/
    │   └── pwa-safe-area.css
    └── terminal/
        ├── meta.ts
        ├── pages.ts
        └── pages/
            ├── akun.ts
            ├── backtest.ts
            ├── qdom.ts
            └── terminal.ts
```

### 3.1 Catatan struktur

- `src/app/api/**/route.ts` adalah handler server Next.js App Router. Folder route menentukan URL API.
- Folder dinamis seperti `[id]`, `[taskId]`, dan `[name]` menerima parameter path.
- `src/terminal/pages/*.ts` berisi string/template HTML berukuran besar. Ini berbeda dari halaman React biasa.
- `public/gb/gb.css` dan `public/gb/theme/*` adalah asset statis yang dapat diakses browser.
- File bernama `*-backup.tsx` atau `route-backup.ts` adalah salinan/versi cadangan; keberadaan file tidak berarti file tersebut aktif dipakai.
- `README.md` pada snapshot yang diperiksa hampir kosong, sehingga dokumentasi ini mengisi gap dokumentasi proyek.

---

## 4. Penjelasan folder dan file

### 4.1 Root

| Path | Fungsi |
|---|---|
| `.env.example` | Template variable konfigurasi lokal/deployment. |
| `.gitignore` | Daftar file yang tidak masuk Git. |
| `README.md` | README repository; saat pemeriksaan isinya sangat minim. |
| `next.config.mjs` | Konfigurasi build/runtime Next.js. |
| `package.json` | Metadata package, scripts, dependencies. |
| `tsconfig.json` | Konfigurasi TypeScript dan alias import. |

### 4.2 App shell dan halaman publik

| Path | Fungsi |
|---|---|
| `src/app/layout.tsx` | Root layout; memasang font Playfair Display, DM Sans, JetBrains Mono, CSS global, AuthProvider, ToastProvider, SessionSync, Nav, Footer, metadata dan PWA icons. |
| `src/app/page.tsx` | Homepage/landing Golden Break: hero, chart TradingView XAU/USD dan US100, portfolio, realtime signals, tools, partner, level, reward, dan onboarding. |
| `src/app/page-backup.tsx` | Backup homepage, bukan route utama selama `page.tsx` aktif. |
| `src/app/globals.css` | Styling global aplikasi. |
| `src/app/brand.css` | Styling khusus brand/member hub. |
| `src/app/partner/page.tsx` | Halaman partner broker/prop firm. |
| `src/app/member/page.tsx` | Halaman profil/member dan status akses. |
| `src/app/member/page-backup.tsx` | Backup halaman member. |
| `src/app/terminal/page.tsx` | Halaman pengantar/pintu masuk terminal. |
| `src/app/vip-indicator/page.tsx` | Halaman indikator Golden Zone VIP. |
| `src/app/events/page.tsx` | Daftar event. |
| `src/app/notifications/page.tsx` | Pusat notifikasi pengguna. |
| `src/app/rewards/page.tsx` | Halaman reward dan klaim. |
| `src/app/hiburan/page.tsx` | Area hiburan/reward sampingan. |
| `src/app/gacha/page.tsx` | UI utama Mystery Gacha. |
| `src/app/collection/page.tsx` | Koleksi kartu yang dimiliki user. |
| `src/app/challenges/page.tsx` | Daftar challenge/misi. |
| `src/app/challenges/[id]/page.tsx` | Detail challenge dan progress tugas. |

### 4.3 Admin dashboard pages

Semua halaman di bawah `src/app/dashboard` merupakan UI admin. Perlindungan otorisasi harus tetap dilakukan di API/server; menyembunyikan link UI saja bukan kontrol keamanan.

| Path | Area pengelolaan |
|---|---|
| `dashboard/page.tsx` | Dashboard ringkasan admin. |
| `dashboard/challenges/page.tsx` | Membuat/mengelola challenge. |
| `dashboard/events/page.tsx` | Mengelola event. |
| `dashboard/gacha/page.tsx` | Mengelola paket dan pool gacha. |
| `dashboard/ib/page.tsx` | Data/relasi IB. |
| `dashboard/members/page.tsx` | Member, level, dan akun. |
| `dashboard/notifications/page.tsx` | Pengelolaan notifikasi. |
| `dashboard/promos/page.tsx` | Promo dan kode promo. |
| `dashboard/redemptions/page.tsx` | Penukaran reward. |
| `dashboard/rewards/page.tsx` | Definisi reward dan stok. |
| `dashboard/submissions/page.tsx` | Review submission challenge manual. |

### 4.4 Komponen React

| Path | Peran |
|---|---|
| `Footer.tsx` | Footer global. |
| `Icon.tsx` | Registry/render ikon dan badge level. |
| `LiveAdminPortfolio.tsx` | Panel portfolio/live account yang ditampilkan di homepage/admin context. |
| `Nav.tsx` | Navigasi utama. |
| `Nav-backup.tsx` | Backup navigasi. |
| `PartnerCard.tsx` | Kartu partner broker/prop firm. |
| `RealtimeSignalsSection.tsx` | UI sinyal trading realtime dan status akses. |
| `RewardView.tsx` | Presentasi detail reward. |
| `SessionSync.tsx` | Sinkronisasi Firebase session token/cookie ke server. |
| `Toast.tsx` | Provider dan UI toast/feedback. |
| `VipIndicatorPanel.tsx` | Panel indikator VIP. |
| `gacha/PackViewer.tsx` | Viewer/animasi pack gacha. |
| `gacha/RarityCard.tsx` | Komponen kartu reward dan rarity. |

### 4.5 Library dan domain logic

| Path | Peran |
|---|---|
| `lib/api.ts` | Helper request API yang membawa kredensial/token pengguna. |
| `lib/brand.ts` | Konfigurasi nama brand, tagline, disclaimer, promo, level dan ranking akses. |
| `lib/economy.ts` | Helper ekonomi/credit. |
| `lib/gacha-constants.ts` | Konstanta rarity, credit awal, cooldown, multi-pull, dan aturan gacha. |
| `lib/image.ts` | Helper gambar/URL gambar. |
| `lib/partner.ts` | Tipe/helper data partner. |
| `lib/sfx.ts` | Sound effect untuk interaksi. |
| `lib/shareCard.ts` | Pembuatan/share card hasil kartu. |
| `lib/validate.ts` | Validasi input request server. |
| `lib/viewas.tsx` | Mode simulasi tampilan level (View As), terutama untuk admin. |
| `lib/vipSignalEngine.ts` | Engine untuk membandingkan snapshot posisi/order dan menghasilkan alert VIP. |
| `lib/auth/AuthProvider.tsx` | Context autentikasi Firebase client. |
| `lib/auth/server.ts` | Verifikasi Bearer ID token, admin guard, dan normalisasi error. |
| `lib/auth/useAdmin.ts` | Hook/helper status admin pada client. |
| `lib/firebase/client.ts` | Inisialisasi Firebase browser SDK dan pengambilan FCM token. |
| `lib/firebase/admin.ts` | Inisialisasi Firebase Admin SDK, Auth dan Firestore. |
| `lib/server/challenges.ts` | Aturan challenge, status task, validasi periode, dan optional user. |
| `lib/server/gacha.ts` | Random weighted draw, pity selection, rarity rate, best reward, session serialization. |
| `lib/server/members.ts` | Helper domain member. |
| `lib/server/rewards.ts` | Pembacaan reward rahasia, alokasi stok, kredit, kepemilikan kartu, progress redemption. |

### 4.6 Terminal HTML modules

| Path | Fungsi |
|---|---|
| `src/terminal/meta.ts` | Daftar modul terminal, deskripsi, level minimum, status ready, href. |
| `src/terminal/pages.ts` | Registry yang memetakan nama modul ke HTML template. |
| `src/terminal/pages/terminal.ts` | Dokumen HTML modul Terminal Chart. |
| `src/terminal/pages/backtest.ts` | Dokumen HTML Backtest Lab. |
| `src/terminal/pages/akun.ts` | Dokumen HTML Dashboard Akun. |
| `src/terminal/pages/qdom.ts` | Dokumen HTML Quantum DOM. |

Catatan: file `akun.ts`, `backtest.ts`, `qdom.ts`, dan `terminal.ts` sangat besar dan berisi markup/logic HTML/JavaScript. Perubahan pada file ini perlu dilakukan hati-hati karena bukan komponen React terpisah dan kemungkinan memuat banyak fungsi dalam satu dokumen.

### 4.7 Public assets

| Path | Fungsi |
|---|---|
| `public/manifest.json` | Metadata PWA. |
| `public/firebase-messaging-sw.js` | Service worker untuk Firebase Cloud Messaging. |
| `public/icons/icon-192.png` | Ikon PWA 192px. |
| `public/icons/icon-512.png` | Ikon PWA 512px. |
| `public/icons/apple-touch-icon.png` | Ikon iOS Home Screen. |
| `public/gb/gb.css` | Stylesheet statis tambahan untuk area Golden Break/terminal. |
| `public/gb/theme/cert-config.js` | Konfigurasi tema/sertifikat. |
| `public/gb/theme/cert-engine.js` | Engine tampilan/pembuatan sertifikat. |
| `public/gb/theme/dashboard-ui.css` | CSS dashboard statis. |
| `public/gb/theme/LETAKKAN-FILE-THEME-DI-SINI.txt` | Placeholder direktori theme. |
| `src/styles/pwa-safe-area.css` | CSS safe-area untuk perangkat mobile/PWA. |

---

## 5. Peta halaman dan URL aplikasi

Berdasarkan struktur App Router:

| URL | Halaman |
|---|---|
| `/` | Homepage Golden Break |
| `/partner` | Partner broker/prop firm |
| `/member` | Area member |
| `/terminal` | Hub alat trading |
| `/t/terminal` | Terminal Chart HTML |
| `/t/backtest` | Backtest Lab HTML |
| `/t/akun` | Dashboard Akun HTML |
| `/t/qdom` | Quantum DOM HTML |
| `/vip-indicator` | Golden Zone Confluence VIP |
| `/gacha` | Mystery Gacha |
| `/collection` | Koleksi kartu |
| `/rewards` | Reward |
| `/challenges` | Daftar challenge |
| `/challenges/:id` | Detail challenge |
| `/events` | Event |
| `/notifications` | Notifikasi |
| `/hiburan` | Area hiburan |
| `/dashboard` | Admin dashboard |
| `/dashboard/*` | Modul admin |

Route `/t/[name]` menggunakan parameter nama modul. Registry `PAGES` pada `src/terminal/pages.ts` saat ini mendefinisikan `terminal`, `backtest`, `qdom`, dan `akun`. `golden-zone-vip` diarahkan ke route React `/vip-indicator`, bukan ke registry HTML tersebut.

---

## 6. Arsitektur autentikasi dan level akses

### 6.1 Alur autentikasi

1. Pengguna login menggunakan Firebase Authentication (client).
2. `AuthProvider` menyediakan status user kepada komponen.
3. Client mengirim Firebase ID token sebagai header `Authorization: Bearer <token>` melalui helper API.
4. API server memanggil `requireUser()` pada `src/lib/auth/server.ts`.
5. Firebase Admin memverifikasi ID token melalui `adminAuth().verifyIdToken()`.
6. Endpoint yang memerlukan admin memanggil `requireAdmin()`.
7. Admin ditentukan dari email terverifikasi yang tercantum di `ADMIN_EMAILS`.
8. `SessionSync` dan `POST /api/session` membuat cookie `gb_session` untuk route terminal tertentu. Cookie memiliki HttpOnly, Secure, SameSite=Lax dan masa berlaku lima hari.
9. Saat logout, `DELETE /api/session` menghapus cookie sesi.

### 6.2 Level akses

Konfigurasi level terpusat di `src/lib/brand.ts`.

| Level | Cara memperoleh | Akses inti |
|---|---|---|
| Member | Login dengan Google | Terminal Chart, Backtest Lab, reward dasar |
| Verified | Membuka akun melalui partner dan mengirim nomor akun untuk verifikasi admin | Semua akses Member + Dashboard Akun |
| VIP | Ditetapkan admin untuk member/partner tertentu; dapat memiliki masa berlaku | Semua akses Verified + Quantum DOM + indikator VIP |

`LEVEL_RANK` memetakan urutan Member = 1, Verified = 2, VIP = 3. `src/terminal/meta.ts` menentukan `minLevel` tiap alat.

**Penting:** pengecekan akses di UI berguna untuk pengalaman pengguna, tetapi akses sebenarnya wajib diperiksa kembali di server/API. Endpoint yang mengirim data VIP atau data akun tidak boleh mengandalkan conditional rendering client saja.

### 6.3 View As

Homepage menggunakan `getViewAs()` untuk membaca simulasi level tampilan. Ini membantu admin memeriksa pengalaman Member/Verified/VIP. Mode ini adalah simulasi UI dan tidak boleh diperlakukan sebagai peningkatan hak akses nyata.

---

## 7. Alur Mystery Gacha

### 7.1 Komponen utama

- UI: `src/app/gacha/page.tsx`
- Animasi pack: `src/components/gacha/PackViewer.tsx`
- Kartu rarity: `src/components/gacha/RarityCard.tsx`
- API paket: `src/app/api/gacha/packages/route.ts`
- API undian: `src/app/api/gacha/pull/route.ts`
- API tandai terbuka: `src/app/api/gacha/open/route.ts`
- API history: `src/app/api/gacha/history/route.ts`
- API profil gacha: `src/app/api/gacha/me/route.ts`
- Engine draw: `src/lib/server/gacha.ts`
- Konstanta: `src/lib/gacha-constants.ts`

### 7.2 Flow pengguna

1. Client meminta daftar paket aktif melalui `GET /api/gacha/packages`.
2. Server membaca koleksi Firestore `gachaPackages`, menyaring paket aktif dan paket yang belum melewati `endAt`.
3. Client menampilkan harga kredit, daftar item, rarity, rates, dan status sold out.
4. Pengguna memilih paket dan jumlah pull (1x atau multi-pull sesuai konstanta).
5. Client mengirim `POST /api/gacha/pull` berisi `packageId`, `requestId`, dan `count`.
6. Server memverifikasi user, memvalidasi payload, lalu menjalankan Firestore transaction.
7. Server memeriksa idempotency session, pending session, cooldown, status/periode paket, kredit, pool dan stok.
8. Engine server memilih item berdasarkan bobot dengan `crypto.randomInt`, bukan random dari browser.
9. Jika aturan pity terpenuhi, pool dibatasi ke rarity minimal yang dijanjikan.
10. Server mengurangi stok pool dan kredit, menyimpan snapshot pool/pity, serta membuat dokumen sesi berstatus `pending`.
11. UI menjalankan animasi pack/reveal.
12. Setelah reveal selesai, client memanggil `POST /api/gacha/open` dengan `sessionId`.
13. Server mengubah status sesi menjadi `opened` dan membersihkan `pendingSessionId` milik user.
14. Riwayat dan collection membaca hasil dari sesi yang telah dibuka.

### 7.3 Aturan integritas

- `requestId` menjadi dasar session ID `uid_requestId`. Request dengan ID sama mengembalikan sesi yang sama, bukan melakukan undian ulang.
- Jika user masih memiliki pending session, server melanjutkan sesi tersebut.
- Pull memiliki cooldown.
- Pull multi hanya menerima jumlah yang ditentukan (default satu atau nilai `MULTI_PULL`).
- Undian dilakukan server-side memakai `node:crypto`.
- Stok finite berkurang di transaction; stok `null` dianggap tidak terbatas.
- Snapshot pool dan pity disimpan untuk audit.
- Status `pending` dan `opened` membedakan hasil yang sudah dialokasikan dengan hasil yang sudah direveal.

### 7.4 Model data Firestore terkait

| Collection | Peran |
|---|---|
| `gachaPackages` | Paket, harga, status, periode, pool, pity, foil/theme. |
| `gachaSessions` | Hasil undian, user, paket, biaya, rewards, snapshot dan status. |
| `users` | Kredit, pending session, pity counter, profil member. |

Nama field yang terlihat pada implementasi antara lain `status`, `pool`, `poolVersion`, `pityRarity`, `pityEvery`, `credits`, `lastPullAt`, `pendingSessionId`, `rewards`, `poolSnapshot`, dan `pitySnapshot`.

---

## 8. Alur Challenge / Mission

### 8.1 Endpoint dan helper

- `GET /api/challenges` — daftar challenge publik dan progress user bila login.
- `GET /api/challenges/[id]` — detail challenge.
- `POST /api/challenges/[id]/join` — bergabung.
- `POST /api/challenges/[id]/tasks/[taskId]` — menyelesaikan/mengirim tugas.
- `POST /api/challenges/[id]/claim` — klaim hadiah.
- Helper: `src/lib/server/challenges.ts`.
- Reward helper: `src/lib/server/rewards.ts`.

### 8.2 Jenis verifikasi task

| Verification | Perilaku |
|---|---|
| `honor` | User menyatakan tugas selesai; ditandai selesai tanpa pemeriksaan otomatis. |
| `code` | User memasukkan kode; server membandingkan dengan secret pada `challengeSecrets`. |
| `manual` | User mengirim bukti teks; dibuat submission untuk direview admin. |

### 8.3 Flow challenge

1. Daftar challenge mengambil dokumen dari `challenges`.
2. Pengguna login dan bergabung.
3. Server membuat `challengeProgress` dengan ID deterministik `uid_challengeId`; join bersifat idempotent.
4. Server memeriksa status challenge, periode, dan participant limit.
5. User mengirim task.
6. Server memvalidasi metode verifikasi:
   - Honor: langsung selesai.
   - Code: membatasi percobaan dan membandingkan kode secara case-insensitive.
   - Manual: menyimpan `challengeSubmissions` dengan status pending.
7. Progress dihitung dengan aturan `all` atau `min`.
8. Jika seluruh syarat terpenuhi, status menjadi completed.
9. User melakukan klaim.
10. Server memeriksa ulang kelengkapan dan reward dalam transaction.
11. Klaim memakai ID deterministik `uid_challengeId` agar retry tidak memberikan hadiah ganda.
12. Reward diberikan, claim dicatat, dan progress menjadi claimed.

### 8.4 Collection Firestore

- `challenges` — definisi challenge, periode, tasks, aturan completion.
- `challengeProgress` — progress masing-masing user.
- `challengeSecrets` — kode/secret verifikasi, tidak boleh diekspos ke endpoint publik.
- `challengeSubmissions` — bukti yang menunggu review admin.
- `challengeClaims` — catatan klaim reward.

---

## 9. Reward, Collection, dan Redemption

Logika reward terpusat di `src/lib/server/rewards.ts`.

### 9.1 Tipe reward dan stok

Helper mendukung reward mode:
- **Shared:** satu payload yang dapat diberikan berulang sampai batas stok tercapai.
- **Unique:** payload unik di subcollection `items`; `nextIndex` menunjuk item berikutnya yang belum dipakai.

Proses klaim dipisah menjadi read dan write agar semua pembacaan transaction dilakukan sebelum penulisan. `applyReward()` memperbarui counter stok atau menandai item unik sebagai terpakai.

### 9.2 Jenis progress redemption

- Redemption kartu tertentu: butuh jumlah salinan kartu tertentu.
- Redemption koleksi: memeriksa apakah semua kartu dalam pool sudah dimiliki.

Kepemilikan kartu dihitung dari sesi gacha yang berstatus `opened`, bukan dari klaim client. Ini mencegah client mengarang jumlah kartu.

### 9.3 Flow umum redemption

1. User membuka daftar redemption.
2. Server menghitung kartu yang dimiliki dari sesi terbuka.
3. Server menghitung progress dan eligibility.
4. User mengirim permintaan penukaran/klaim.
5. Server memeriksa syarat dan stok di transaction.
6. Klaim disimpan dan stok hadiah diperbarui.
7. Admin dapat memproses status fulfillment sesuai tipe hadiah.

Koleksi yang terlibat meliputi `redemptions`, `redemptionClaims` atau struktur claim yang digunakan endpoint, `rewardSecrets`, subcollection `items`, dan `gachaSessions`. Periksa route implementasi sebelum mengubah nama field atau status.

---

## 10. Trading Terminal dan Realtime Signals

### 10.1 Modul alat

Daftar modul berada di `src/terminal/meta.ts`:

| Module key | Nama | Minimum level | Route |
|---|---|---|---|
| `terminal` | Terminal Chart | Member | `/t/terminal` |
| `backtest` | Backtest Lab | Member | `/t/backtest` |
| `akun` | Dashboard Akun | Verified | `/t/akun` |
| `qdom` | Quantum DOM | VIP | `/t/qdom` |
| `golden-zone-vip` | Golden Zone Confluence (VIP) | VIP | `/vip-indicator` |

Terminal Chart menggunakan TradingView embed untuk XAU/USD dan US100 pada homepage, dengan timeframe M15, H1, H4. Homepage menyetel timezone Asia/Jakarta dan locale Indonesia.

### 10.2 Route HTML dinamis

`src/app/t/[name]/route.ts` adalah handler dinamis untuk dokumen HTML terminal. `src/terminal/pages.ts` menghubungkan nama route ke HTML string yang diimpor dari `src/terminal/pages/*.ts`.

Perhatian:
- Periksa validasi nama modul dan autentikasi/session cookie di route sebelum menambah modul baru.
- Tambahkan modul baru ke `meta.ts` dan HTML registry `pages.ts` bila modul menggunakan pola HTML.
- Modul VIP indikator memakai halaman React terpisah, bukan HTML registry.
- Karena dokumen HTML memuat logic yang besar, perubahan sebaiknya dilakukan dengan pencarian fungsi/selector yang spesifik dan regression check.

### 10.3 Realtime signal engine

`src/lib/vipSignalEngine.ts` memproses snapshot akun, posisi terbuka, pending order, dan riwayat untuk mendeteksi perubahan. Pada bagian yang diperiksa, engine mendeteksi antara lain:

- Posisi baru dibuka.
- SL/TP dipasang atau diubah.
- SL dipindahkan ke Break-Even.
- Harga mencapai setidaknya separuh jarak menuju TP.
- Posisi ditutup dan kemungkinan klasifikasi TP, SL, atau manual close.
- Pending order baru, diedit, mendekati harga entry, atau dihapus.

State tracking disimpan di dokumen Firestore `system/vipSignalTracker`. Feed alert dibatasi agar tidak terus bertambah tanpa batas. Untuk push, engine mengambil user berlevel VIP dengan `pushEnabled` dan token FCM, lalu mengirim multicast notification. Token yang tidak valid dapat dibersihkan dari dokumen user.

### 10.4 Push notification

#### Alur aktivasi perangkat

1. Komponen `src/components/RealtimeSignalsSection.tsx` menyediakan kontrol **Aktifkan Notif** untuk akun yang memenuhi entitlement VIP.
2. Fungsi `requestVipFcmToken()` di `src/lib/firebase/client.ts` memeriksa dukungan browser, meminta izin `Notification`, mendaftarkan `/firebase-messaging-sw.js` pada scope `/`, menunggu Service Worker aktif, lalu meminta token melalui Firebase `getToken()` dengan `NEXT_PUBLIC_FIREBASE_VAPID_KEY` dan registration yang sama.
3. Client mengirim token ke `POST /api/member/push-token`.
4. Server menyimpan `pushEnabled: true` dan menambahkan token memakai `FieldValue.arrayUnion` pada dokumen `users/{uid}`. Token perangkat lain yang sudah terdaftar tidak ditimpa.
5. Saat push dimatikan, `DELETE /api/member/push-token` dapat menghapus token perangkat yang diberikan dengan `FieldValue.arrayRemove` dan mengubah `pushEnabled` menjadi `false`.

#### Jalur pengiriman

- **Test seluruh member/level:** `POST /api/admin/notifications/test`. Endpoint memerlukan admin, membuat satu dokumen inbox broadcast ketika target `all`, membaca user dengan `pushEnabled == true`, menerapkan filter level bila dipilih, menggabungkan token duplikat, lalu mengirim batch maksimal 500 token menggunakan Firebase Admin `sendEachForMulticast()`.
- **Notifikasi admin biasa:** `POST /api/admin/notifications`. Dokumen notifikasi disimpan ke koleksi `notifications`; browser push dikirim bila `sendPush === true`.
- **Push sinyal manual admin:** `POST /api/admin/push-signal`.
- **Tes perangkat VIP:** `POST /api/member/test-push`.
- **Sinyal VIP otomatis:** `src/lib/vipSignalEngine.ts` mengantrekan event pada `vipSignalPushQueue`, lalu mengirim push melalui Firebase Admin. Retry dan status antrean tetap dikelola oleh engine tersebut.

Endpoint pengiriman menghapus token hanya jika Firebase mengembalikan error token yang memang tidak valid/tidak terdaftar. Perubahan push ini tidak mengubah struktur koleksi atau menghapus dokumen Firestore.

#### Format payload dan penanganan browser

Pengiriman Web Push yang diperbarui mengirim:
- `data` berisi `title`, `body`, `url`, dan `tag` untuk handler aplikasi.
- `webpush.notification` berisi judul, isi, ikon, badge, tag, serta `data.url` untuk tampilan notifikasi background.
- Path tujuan disimpan pada payload notifikasi, bukan memakai `fcmOptions.link` relatif seperti `/` atau `/notifications`.

Service Worker `public/firebase-messaging-sw.js`:
- Menerima payload JSON dan fallback teks biasa.
- Membaca field dari bentuk `data`, `notification`, maupun root payload.
- Memvalidasi URL agar klik notifikasi hanya menuju origin website yang sama.
- Memanggil `showNotification()` dan mencatat error tampil ke console Service Worker.
- Menangani klik notifikasi dengan membuka/fokus tab website.

Saat halaman website sedang aktif, `src/components/PushMessageHandler.tsx` memakai Firebase `onMessage()` dan menampilkan notifikasi melalui registration Service Worker yang siap.

**Penting untuk diagnosis:** angka `sentCount` / “FCM diterima” adalah jumlah pesan yang diterima oleh layanan FCM untuk diproses, bukan bukti bahwa perangkat benar-benar menerima event push atau menampilkan notifikasi. Status tampil harus diuji di browser/perangkat tujuan.

Pada iOS, implementasi client mensyaratkan web app ditambahkan ke Home Screen dan dibuka dari Home Screen sebelum push diaktifkan.

#### Perubahan payload pada commit 17 Desember 2026

Commit `d6a1ed672cdecd3c029946485f49283bacdbcf93` memperbarui enam file:
- `public/firebase-messaging-sw.js`
- `src/app/api/admin/notifications/test/route.ts`
- `src/app/api/admin/notifications/route.ts`
- `src/app/api/admin/push-signal/route.ts`
- `src/app/api/member/test-push/route.ts`
- `src/lib/vipSignalEngine.ts`

Tujuannya menyamakan format payload data dan Web Push notification serta memperkuat parsing payload Service Worker. Perubahan ini memperbaiki format pengiriman yang sebelumnya menyertakan `fcmOptions.link` dengan path relatif. Namun, commit saja tidak membuktikan masalah pengiriman di seluruh browser telah selesai; hasil tetap harus diverifikasi setelah deployment.

---

## 11. Peta API

Daftar di bawah adalah pemetaan berdasarkan route path pada repository. Method dan detail validasi tiap endpoint perlu dibaca dari file route terkait sebelum integrasi eksternal; jangan mengasumsikan seluruh endpoint menerima GET/POST hanya dari nama folder.

### 11.1 Public/member API

| Endpoint | Domain |
|---|---|
| `/api/challenges` | Daftar challenge dan progress. |
| `/api/challenges/[id]` | Detail challenge. |
| `/api/challenges/[id]/join` | Join challenge. |
| `/api/challenges/[id]/tasks/[taskId]` | Submit/complete task. |
| `/api/challenges/[id]/claim` | Klaim reward challenge. |
| `/api/credits/daily` | Daily check-in/credit. |
| `/api/credits/promo` | Promo credit. |
| `/api/events` | Daftar event. |
| `/api/gacha/packages` | Daftar paket gacha aktif. |
| `/api/gacha/pull` | Melakukan undian. |
| `/api/gacha/open` | Menandai sesi reveal telah dibuka. |
| `/api/gacha/history` | Riwayat undian. |
| `/api/gacha/me` | Profil/status gacha user. |
| `/api/me` | Data user umum. |
| `/api/member/me` | Data member, level dan status admin. |
| `/api/member/partners` | Daftar partner. |
| `/api/member/ib` | Data IB milik member. |
| `/api/member/push-token` | Registrasi/pengelolaan FCM token. |
| `/api/member/realtime-signals` | Data sinyal realtime untuk member. |
| `/api/member/test-push` | Uji push notification. |
| `/api/member/vip-indicator` | Data indikator VIP. |
| `/api/notifications` | Notifikasi user. |
| `/api/redemptions` | Daftar redemption/progress. |
| `/api/redemptions/[id]/claim` | Klaim redemption. |
| `/api/referral` | Data referral. |
| `/api/session` | Membuat/menghapus session cookie. |
| `/api/cron/sync-vip-signals` | Sinkronisasi sinyal terjadwal. |

### 11.2 Admin API

| Endpoint | Domain |
|---|---|
| `/api/admin/challenges` | CRUD challenge. |
| `/api/admin/credits` | Penyesuaian kredit. |
| `/api/admin/events` | CRUD event. |
| `/api/admin/gacha` | Pengelolaan paket/pool gacha. |
| `/api/admin/ib` | Pengelolaan data IB. |
| `/api/admin/live-portofolio` | Data portfolio live. |
| `/api/admin/members` | Pengelolaan member/level. |
| `/api/admin/notifications` | Pengelolaan notifikasi. |
| `/api/admin/partners` | Pengelolaan partner. |
| `/api/admin/promos` | Pengelolaan promo. |
| `/api/admin/push-signal` | Trigger push/signal. |
| `/api/admin/redemptions` | Pengelolaan redemption. |
| `/api/admin/rewards` | Pengelolaan reward dan secret. |
| `/api/admin/stats` | Statistik dashboard. |
| `/api/admin/submissions` | Review submission manual. |

---

## 12. Firebase data model — ringkasan

Collection yang terlihat digunakan oleh modul yang diperiksa:

| Collection / document | Fungsi |
|---|---|
| `users/{uid}` | Profil, level, kredit, pity, push tokens, session state. |
| `gachaPackages/{packageId}` | Paket gacha dan pool hadiah. |
| `gachaSessions/{sessionId}` | Catatan hasil undian dan reveal state. |
| `challenges/{challengeId}` | Definisi misi. |
| `challengeProgress/{uid_challengeId}` | Progres misi user. |
| `challengeSecrets/{challengeId}` | Secret/kode tugas. |
| `challengeSubmissions/{submissionId}` | Bukti tugas manual. |
| `challengeClaims/{uid_challengeId}` | Catatan klaim hadiah challenge. |
| `rewardSecrets/{rewardId}` | Payload dan stok reward. |
| `rewardSecrets/{rewardId}/items/{index}` | Item reward unik. |
| `system/vipSignalTracker` | Snapshot posisi/order dan alert terakhir. |

Daftar ini adalah ringkasan collection yang teridentifikasi dari file yang diperiksa, bukan jaminan seluruh collection di project Firebase. Modul lain dapat menggunakan collection tambahan.

---

## 13. Golden Break Capital — analisis aplikasi

### 13.1 Identitas dan positioning dari source code

Konfigurasi `src/lib/brand.ts` mendefinisikan:
- Nama: Golden Break.
- Suffix: Member Hub.
- Tagline: komunitas trader emas dengan alat analisis profesional, broker rekomendasi, dan reward.
- Level: Member, Verified, VIP.
- Disclaimer risiko trading, afiliasi/IB, serta sifat virtual kredit dan kartu reward.
- Banner promo untuk membuka akun melalui partner dan verifikasi.

### 13.2 Homepage yang dapat diverifikasi dari source

`src/app/page.tsx` menyusun homepage dengan bagian:

1. Hero komunitas trader.
2. CTA membuka akun lewat partner dan membuka alat trading.
3. Statistik jumlah alat analisis, jumlah level, dan status gratis.
4. Dua chart embed TradingView: XAU/USD dan US100.
5. Live admin portfolio.
6. Realtime signals.
7. Banner promo partner.
8. Grid alat trading yang difilter berdasarkan level akses.
9. Daftar partner.
10. Empat langkah onboarding.
11. Matriks perbandingan level.
12. Informasi bonus check-in dan reward.
13. Bagian lain di bawah homepage yang perlu dicocokkan dengan tampilan live untuk audit visual lengkap.

### 13.3 Flow onboarding member

1. Pengguna daftar/login menggunakan akun Google.
2. Member baru memperoleh level Member.
3. Member dapat membuka Terminal Chart dan Backtest Lab.
4. Pengguna memilih broker/prop firm melalui halaman partner.
5. Pengguna membuka akun lewat link partner.
6. Pengguna mengirim nomor akun untuk diverifikasi.
7. Admin melakukan verifikasi dan menaikkan level menjadi Verified.
8. VIP ditetapkan oleh admin untuk member tertentu.
9. Level menentukan akses Dashboard Akun, sinyal EA, Quantum DOM, dan indikator VIP.

### 13.4 Tema visual

Dari source homepage dan root layout, tema yang didefinisikan:
- Latar utama graphite/dark `#101214`.
- Panel `#1C2024`.
- Aksen muted gold `#C5A46D`.
- Teks terang `#F2EFE8`.
- Teks sekunder `#A5A7A8`.
- Typography: Playfair Display, DM Sans, JetBrains Mono.
- PWA viewport theme color `#101214`.

### 13.5 Batas audit live website

Pemeriksaan URL Vercel yang diberikan tidak berhasil menampilkan halaman pada sesi inspeksi ini. Maka hal-hal berikut belum diverifikasi langsung:
- Apakah domain masih menunjuk ke repository ini.
- Apakah deployment production sama persis dengan branch `main`.
- Apakah semua halaman dan API di atas aktif di domain tersebut.
- Kondisi visual, responsive behavior, performa, console errors, dan network requests.
- Konfigurasi domain, environment variables, cron schedule, serta Firebase project production.

Untuk audit penuh, cocokkan deployment source/commit di Vercel dengan commit GitHub, lalu uji setiap route menggunakan browser dan akun dengan level berbeda.

---

## 14. Menjalankan proyek secara lokal

1. Clone repository:

   ```bash
   git clone https://github.com/farid-store/mystery-gacha.git
   cd mystery-gacha
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Salin `.env.example` menjadi `.env.local` dan isi seluruh variable sesuai Firebase project dan deployment.

4. Jalankan development server:

   ```bash
   npm run dev
   ```

5. Buka `http://localhost:3000`.

6. Untuk memeriksa production build:

   ```bash
   npm run build
   npm run start
   ```

Jangan menggunakan kredensial production secara sembarangan pada mesin/dev environment yang tidak aman.

---

## 15. Area penting untuk maintenance dan pengembangan

1. **Auth boundary:** setiap API yang mengembalikan data privat harus memverifikasi ID token di server. Admin endpoint harus memeriksa `requireAdmin()`.
2. **Level entitlement:** pusat definisi level berada di `brand.ts` dan `terminal/meta.ts`; pastikan perubahan level diselaraskan dengan API dan route HTML.
3. **Gacha consistency:** jangan memindahkan weighted draw ke browser. Jaga transaction, idempotency, cooldown, stok, pity, dan pending session.
4. **Reward uniqueness:** semua stok/claim harus diproses di transaction agar tidak terjadi double claim atau oversell.
5. **Challenge verification:** task `honor` bukan bukti otomatis; task `manual` harus direview; kode harus tetap berada di server.
6. **Push notification:** token FCM dapat kedaluwarsa; tangani token invalid dan izin browser.
7. **Realtime signals:** hindari mengirim informasi akun sensitif ke level yang tidak berhak.
8. **Terminal HTML:** file HTML besar di `src/terminal/pages` rawan regresi; lakukan backup, diff, dan uji route terkait setelah edit.
9. **Backup files:** identifikasi apakah `*-backup*` masih dibutuhkan sebelum menghapusnya.
10. **Observability:** tambahkan logging terstruktur, monitoring error API, dan pencatatan hasil cron.
11. **Testing:** repository snapshot tidak menunjukkan suite test yang jelas; pertimbangkan unit test untuk weighted draw, pity, claim idempotency, challenge completion, dan level authorization.
12. **Documentation drift:** update dokumen ini setiap kali menambah route, collection Firestore, level akses, atau modul terminal.

---

## 16. Checklist audit lanjutan

- [ ] Verifikasi domain Vercel terhubung ke repository dan commit yang benar.
- [ ] Catat nama project Firebase production dan environment variables (tanpa menuliskan secret).
- [ ] Audit seluruh admin route untuk memastikan `requireAdmin()` diterapkan.
- [ ] Audit seluruh route member untuk memastikan otorisasi dan ownership dokumen.
- [ ] Audit security rules Firestore; server Admin SDK melewati Firestore Security Rules.
- [ ] Uji gacha: stok habis, cooldown, pity, retry request, pending session, multi-pull.
- [ ] Uji challenge: honor, code, manual review, completion min/all, double claim.
- [ ] Uji redemption: reward shared, unique, stok habis, retry claim.
- [ ] Uji push notification pada Chrome desktop, Android, dan iOS PWA.
- [ ] Uji responsive layout pada mobile/tablet/desktop.
- [ ] Tambahkan automated tests dan CI build check.
- [ ] Perbarui README dengan link dokumentasi dan instruksi setup.

---

## 17. Sumber pemeriksaan

- Git tree: https://github.com/farid-store/mystery-gacha/tree/main
- Homepage source: https://github.com/farid-store/mystery-gacha/blob/main/src/app/page.tsx
- Root layout: https://github.com/farid-store/mystery-gacha/blob/main/src/app/layout.tsx
- Brand configuration: https://github.com/farid-store/mystery-gacha/blob/main/src/lib/brand.ts
- Terminal metadata: https://github.com/farid-store/mystery-gacha/blob/main/src/terminal/meta.ts
- Gacha draw endpoint: https://github.com/farid-store/mystery-gacha/blob/main/src/app/api/gacha/pull/route.ts
- Gacha engine: https://github.com/farid-store/mystery-gacha/blob/main/src/lib/server/gacha.ts
- Challenge engine: https://github.com/farid-store/mystery-gacha/blob/main/src/lib/server/challenges.ts
- Reward engine: https://github.com/farid-store/mystery-gacha/blob/main/src/lib/server/rewards.ts
- VIP signal engine: https://github.com/farid-store/mystery-gacha/blob/main/src/lib/vipSignalEngine.ts
- Production URL yang diminta: https://golden-break-capital.vercel.app/

---

**Akhir dokumentasi.**


# 18. Audit teknis mendalam — hasil pemeriksaan source code

> Audit ini merupakan **static source-code review** terhadap branch `main` pada saat pemeriksaan. Tidak ada perubahan pada fitur aplikasi dalam audit ini. Build, test suite, penetration test, Firebase Security Rules, dan Vercel runtime belum dapat dijalankan/diverifikasi dari sesi ini. Karena website production yang diberikan tidak dapat dimuat oleh alat inspeksi, hasil production harus dianggap belum terverifikasi.

## 18.1 Ringkasan status audit

| Area | Status source review | Kesimpulan |
|---|---|---|
| Repository & struktur | Diperiksa | 131 file Git tree; tree tidak terpotong. |
| Authentication | Diperiksa | Firebase ID token untuk API, session cookie untuk `/t/*`. |
| Admin API | Diperiksa | Hampir semua route admin memakai guard; portfolio endpoint adalah pengecualian. |
| Member access / entitlements | Diperiksa | Ada ketidakkonsistenan pemeriksaan expiry dan admin role. |
| Gacha | Diperiksa | Undian server-side, transaction, request idempotency, pending reveal. Ada edge case pity. |
| Challenge | Diperiksa | Join dan claim transaksional; metode honor/code/manual. |
| Reward / redemption | Diperiksa | Shared/unique inventory dan claim transaction; ada limit riwayat dan race window. |
| Realtime signals | Diperiksa | Snapshot comparison, alert feed, FCM. |
| Terminal HTML | Static inspection | Empat dokumen HTML besar; integrasi eksternal dan konfigurasi client tertanam. |
| UI pages | Sampling source | Homepage, member, gacha, terminal hub, VIP indicator, navigation. |
| Production website | Belum terverifikasi | URL tidak berhasil dimuat saat audit. |
| Firebase rules / indexes | Tidak tersedia di repository | Tidak ada file rules/indexes yang ditemukan pada Git tree. |
| Build / runtime tests | Belum dijalankan | Tidak ada test/lint/typecheck script khusus di package.json. |

## 18.2 Temuan keamanan dan reliabilitas

Severity yang dipakai:
- **Critical** — jalur yang berpotensi mengekspos kredensial atau memberi akses tanpa otorisasi yang memadai.
- **High** — akses data/fitur privat dapat terbuka atau kontrol keamanan dapat dilewati dalam kondisi tertentu.
- **Medium** — integritas data, konsistensi, atau reliabilitas dapat terganggu.
- **Low** — hardening, maintainability, atau UX.

### AUD-01 — Parameter `api` dapat mengalihkan request terminal ke host arbitrer

<badge color="danger">High</badge> <badge color="warning">Perlu perbaikan</badge>

**Lokasi:** `src/terminal/pages/akun.ts`, blok `API_BASE`, `EP`, `callApi()`, dan modul yang mengirim data ke `/api/webhook`.

**Bukti implementasi:**
- Base API diambil dari query parameter URL `api`, lalu fallback ke `https://funded-journey-nu.vercel.app`.
- Fungsi kontrol mengirim POST ke `API_BASE + '/api/commands'`.
- PIN kontrol dimasukkan pengguna, disimpan di `sessionStorage`, lalu disertakan dalam body request.
- Kunci owner/portfolio tertentu juga disimpan di `sessionStorage` untuk request webhook.

**Dampak:** pengguna yang membuka link terminal dengan parameter `?api=https://host-yang-tidak-dipercaya` dapat diarahkan mengirim PIN atau data autentikasi ke host tersebut ketika memakai fungsi kontrol/sinkronisasi. Ini merupakan risiko credential exfiltration melalui link yang tampak berasal dari domain aplikasi.

**Rekomendasi:**
1. Hapus override host dari query parameter untuk production.
2. Gunakan satu base URL yang dikonfigurasi server-side atau allowlist origin eksplisit.
3. Tolak protocol selain HTTPS dan host yang tidak masuk allowlist.
4. Jangan pernah mengirim PIN/owner key ke host yang ditentukan oleh URL pengguna.
5. Jika override diperlukan untuk development, aktifkan hanya pada environment development dan tampilkan origin tujuan sebelum mengirim data.
6. Setelah perubahan, uji link berparameter `api` dari browser bersih dan pastikan request tetap menuju host resmi.

### AUD-02 — Endpoint cron fail-open jika `CRON_SECRET` kosong

<badge color="danger">High</badge> <badge color="warning">Perlu perbaikan</badge>

**Lokasi:** `src/app/api/cron/sync-vip-signals/route.ts`, fungsi `isAuthorizedCron()`.

Saat environment variable `CRON_SECRET` tidak diatur, fungsi mengembalikan `true`. Artinya endpoint GET/POST dapat dijalankan tanpa autentikasi ketika konfigurasi secret hilang atau salah nama.

**Dampak:** pihak luar dapat memicu pembacaan data akun eksternal, sinkronisasi tracker, dan pengiriman push alert berulang. Ini juga dapat menambah biaya/kuota dan menimbulkan spam notifikasi.

**Rekomendasi:**
- Ubah perilaku menjadi fail-closed: jika secret kosong, tolak request (misalnya 503/401).
- Gunakan hanya header `Authorization: Bearer ...`; hindari secret di query string karena URL dapat masuk log.
- Tambahkan rate limit dan log timestamp/hasil eksekusi.
- Pastikan konfigurasi Vercel production memiliki secret yang benar sebelum deploy.

### AUD-03 — Hak akses VIP tidak konsisten terhadap masa berlaku level

<badge color="danger">High</badge>

**Lokasi:**
- `src/app/api/member/realtime-signals/route.ts`
- `src/app/api/member/push-token/route.ts`
- `src/app/api/member/test-push/route.ts`
- `src/app/api/member/vip-indicator/route.ts`
- `src/lib/vipSignalEngine.ts`

Helper `effectiveLevel()` di `src/lib/server/members.ts` memeriksa `levelExpiresAt`. Helper tersebut dipakai oleh `/api/member/me`, check-in, dan sebagian alur IB. Namun beberapa route VIP membaca `users.level` langsung dan tidak memanggil `effectiveLevel()`.

**Dampak:** akun VIP/Verified yang sudah kedaluwarsa dapat tetap memperoleh akses pada endpoint tertentu atau tetap menerima push. Contoh: query pengiriman alert memilih user dengan `level == "vip"` dan `pushEnabled == true`, tanpa memeriksa expiry.

**Rekomendasi:**
- Jadikan `effectiveLevel()` satu-satunya sumber level otoritatif pada semua endpoint dan proses background.
- Buat helper server `resolveAccess(uid, decoded)` untuk level, expiry, admin dan entitlement.
- Untuk query push, jangan hanya query `level == vip`; filter expiry di server atau gunakan status entitlement yang diperbarui secara terjadwal.
- Tambahkan test: VIP aktif, VIP expired, Verified expired, admin, user tanpa dokumen.

### AUD-04 — Model admin berbeda antar-endpoint

<badge color="danger">High</badge>

**Lokasi:** `src/lib/auth/server.ts`, `src/app/api/admin/push-signal/route.ts`, `src/app/api/member/vip-indicator/route.ts`, `src/app/api/member/realtime-signals/route.ts`, `src/app/api/member/push-token/route.ts`, `src/app/api/member/test-push/route.ts`.

Guard standar `requireAdmin()` menggunakan email terverifikasi yang terdaftar pada `ADMIN_EMAILS`. Tetapi beberapa endpoint tambahan juga menganggap `users.isAdmin === true` sebagai admin. Endpoint VIP indicator bahkan memeriksa `users.role === "admin"`, properti token `isAdmin/admin`, dan fallback `NEXT_PUBLIC_ADMIN_EMAILS`.

**Dampak:** status admin dapat berbeda antarhalaman/API. Ini membuat entitlement sulit diaudit dan membuka risiko privilege escalation apabila field admin pada dokumen user dapat ditulis oleh jalur lain atau Firebase rules salah konfigurasi. Prefix `NEXT_PUBLIC_` juga berarti daftar email admin berpotensi terekspos ke browser bila digunakan pada build.

**Rekomendasi:**
- Gunakan satu fungsi otorisasi server yang sama untuk seluruh route.
- Utamakan Firebase custom claims atau allowlist server-side terverifikasi.
- Hapus fallback `NEXT_PUBLIC_ADMIN_EMAILS`.
- Jangan menganggap field profil `role` atau `isAdmin` sebagai otoritas kecuali hanya dapat ditulis oleh admin melalui server.
- Audit Firestore rules untuk memastikan user tidak dapat mengubah `level`, `isAdmin`, `role`, `credits`, `fcmTokens`, `referralCount`, dan field ekonomi miliknya secara bebas.

### AUD-05 — Portfolio live sengaja tersedia melalui endpoint publik

<badge color="warning">High — konfirmasi kebijakan publikasi</badge>

**Lokasi:** `src/app/api/admin/live-portofolio/route.ts`; dipanggil oleh `src/components/LiveAdminPortfolio.tsx`.

Route ini tidak memakai `requireUser()` atau `requireAdmin()`. Komponen homepage memanggilnya tanpa token. Ini tampaknya disengaja agar portfolio dapat ditampilkan sebagai showcase publik.

Payload mencakup account ID, label, broker, leverage, balance, equity, floating P/L, profit, drawdown guard, win rate, profit factor, jumlah posisi, top pair, dan beberapa trade terbaru. Data diambil dari Firestore project eksternal `funded-journey` melalui REST API key yang tertanam pada source.

**Dampak:** semua field yang dikembalikan endpoint dapat dibaca siapa pun, termasuk bot dan scraper. Data akun trading dapat bersifat sensitif meskipun halaman memang ditujukan sebagai bukti publik.

**Rekomendasi:**
- Konfirmasi secara eksplisit bahwa pemilik akun menyetujui seluruh field untuk publikasi.
- Buat DTO publik terpisah: hilangkan account ID, nomor login, server, detail ticket, dan data yang tidak perlu.
- Pertimbangkan agregasi/rounding nilai serta delay data.
- Tambahkan cache-control yang tepat dan rate limiting.
- Jika portfolio tidak dimaksudkan publik, pindahkan ke endpoint terautentikasi dan jangan dipanggil dari homepage anonim.
- Dokumentasikan bahwa route ini bukan endpoint admin privat meskipun berada di folder `api/admin`.

### AUD-06 — Session cookie Terminal tidak memeriksa revocation

<badge color="warning">Medium</badge>

**Lokasi:** `src/app/api/session/route.ts`, `src/app/t/[name]/route.ts`, `src/components/SessionSync.tsx`.

Session cookie dibuat dengan masa berlaku lima hari. Route terminal menggunakan `verifySessionCookie(sess, false)`, sehingga tidak memeriksa apakah refresh token/session telah dicabut. Logout menghapus cookie melalui request DELETE dari browser, tetapi tidak mencabut session cookie di server. Request DELETE pada client juga bersifat fire-and-forget.

**Dampak:** sesi lama masih dapat berlaku sampai cookie dihapus atau kedaluwarsa, terutama pada logout yang gagal terkirim, perangkat lain, atau akun yang aksesnya dicabut.

**Rekomendasi:**
- Pertimbangkan `verifySessionCookie(cookie, true)` untuk route yang membutuhkan pencabutan segera.
- Saat admin mencabut akses/akun dinonaktifkan, lakukan revoke refresh tokens dan pertimbangkan denylist/session version.
- Pastikan logout menunggu penghapusan cookie selesai sebelum navigasi.
- Refresh session cookie secara terkontrol saat token Firebase diperbarui; saat ini `SessionSync` hanya bereaksi pada perubahan user/loading.
- Pertimbangkan nama cookie `__Host-` bila kompatibel dan tetapkan Path=/, Secure, HttpOnly, SameSite.

### AUD-07 — Chat AI Terminal memanggil route yang tidak ada di repository

<badge color="warning">Medium — potensi fitur tidak berfungsi</badge>

**Lokasi:** `src/terminal/pages/terminal.ts`, fungsi chat yang memanggil `fetch('/api/gemini')`.

Git tree tidak memiliki `src/app/api/gemini/route.ts`, dan `next.config.mjs` hanya mengaktifkan `reactStrictMode` tanpa rewrite. Dengan konfigurasi repository saat ini, request same-origin ke `/api/gemini` tidak memiliki handler yang terlihat.

**Dampak:** fitur asisten AI pada Terminal Chart berpotensi menerima 404 kecuali ada konfigurasi deployment eksternal yang tidak tersimpan di repository.

**Rekomendasi:**
- Tambahkan route proxy Gemini server-side, atau ubah client ke endpoint resmi yang memang tersedia.
- Simpan API key hanya di environment server.
- Validasi ukuran prompt, jumlah request, model yang diizinkan, dan user entitlement.
- Tambahkan rate limit dan batas biaya/token.
- Tambahkan test integrasi untuk respons sukses, unauthorized, rate limit, dan provider error.

### AUD-08 — Pity gacha tidak menjamin rarity jika stok pity habis

<badge color="warning">Medium</badge>

**Lokasi:** `src/app/api/gacha/pull/route.ts`, `pickAtLeast()` di `src/lib/server/gacha.ts`.

Saat counter pity mencapai ambang, server mencoba memilih item dengan rarity minimal. Jika semua item yang memenuhi syarat sudah habis, `pickAtLeast()` mengembalikan null dan kode jatuh kembali ke `pickEntry()`. Jika masih ada item rarity rendah, pull tetap berhasil tanpa hadiah pity yang dijanjikan.

**Dampak:** klaim garansi pity tidak selalu benar ketika stok item rarity tinggi habis.

**Rekomendasi:**
- Saat pity aktif tetapi tidak ada stok rarity yang memenuhi syarat, hentikan pull dengan pesan yang jelas atau nonaktifkan paket.
- Jangan fallback ke rarity lebih rendah saat UI/admin menyatakan garansi.
- Validasi ketersediaan stok pity ketika paket diaktifkan dan setiap kali restock/pool berubah.
- Tambahkan test stok pity habis, sebagian habis, dan multi-pull yang mencapai pity di tengah batch.

### AUD-09 — Perhitungan kepemilikan kartu dibatasi 2.000 sesi

<badge color="warning">Medium</badge>

**Lokasi:** `ownedCounts()` di `src/lib/server/rewards.ts`.

Fungsi membaca maksimal 2.000 dokumen `gachaSessions` per user tanpa pagination atau cursor. Semua redemption menghitung kepemilikan dari hasil query tersebut.

**Dampak:** pengguna dengan riwayat lebih dari 2.000 sesi dapat memperoleh progress kartu yang tidak lengkap. Hasil query juga tidak menjamin bahwa sesi paling relevan selalu masuk ke 2.000 dokumen yang dipilih.

**Rekomendasi:**
- Simpan inventory/collection per user yang diperbarui secara atomik saat sesi dibuka.
- Alternatif: lakukan pagination sampai seluruh sesi yang relevan terhitung.
- Gunakan counter per `uid + packageId + entryId` dan rekonsiliasi berkala dengan sesi.
- Tambahkan test user dengan jumlah sesi di atas batas lama.

### AUD-10 — Redemption memeriksa status sebelum transaksi, bukan di dalam transaksi

<badge color="warning">Medium</badge>

**Lokasi:** `src/app/api/redemptions/[id]/claim/route.ts`.

Dokumen redemption dibaca dan status `active` diperiksa sebelum transaction. Di dalam transaction, route membaca claim dan user, lalu membaca reward, tetapi tidak membaca ulang dokumen redemption. Jika admin mengarsipkan/menghapus redemption setelah pre-check tetapi sebelum claim transaction selesai, klaim dapat berlomba dengan perubahan status.

**Dampak:** klaim dapat lolos berdasarkan status lama. Ini merupakan race condition pada operasi admin-vs-member.

**Rekomendasi:**
- Baca `redRef` di dalam transaction bersama claim/user.
- Validasi status masih active dan ambil rewardId/requirement dari snapshot transaction.
- Pastikan seluruh read transaction selesai sebelum write.
- Uji klaim bersamaan dengan admin archive/delete.

### AUD-11 — Batas 5 pengajuan IB pending dapat dilampaui pada request bersamaan

<badge color="warning">Medium</badge>

**Lokasi:** `src/app/api/member/ib/route.ts`.

Jumlah pengajuan pending dihitung sebelum transaction. Dua atau lebih request bersamaan dapat membaca jumlah pending yang sama lalu masing-masing membuat pengajuan baru.

**Dampak:** batas 5 pending bukan batas atomik.

**Rekomendasi:**
- Gunakan counter pending per user yang diperbarui di transaction, atau transaksi yang mengunci dokumen quota.
- Pertahankan constraint unik untuk nomor akun melalui `ibAccounts`.
- Tambahkan rate limit submit dan validasi ulang partner.
- Uji 6 request simultan dari akun yang sama.

### AUD-12 — Penghapusan paket gacha dapat merusak redemption yang masih aktif

<badge color="warning">Medium</badge>

**Lokasi:** `src/app/api/admin/gacha/route.ts`, method DELETE; `src/lib/server/rewards.ts`, `progressOf()`.

Admin dapat menghapus dokumen `gachaPackages` tanpa memeriksa apakah sudah ada session atau redemption yang mengacu pada package tersebut. Redemption tipe set memerlukan pool package untuk menghitung total kartu.

**Dampak:** setelah package dihapus, endpoint redemption tidak dapat menghitung pool dan progress set dapat menjadi nol/tidak eligible. Data historis juga kehilangan sumber definisi pool saat ini.

**Rekomendasi:**
- Jadikan archive sebagai default dan larang delete jika package sudah dipakai.
- Simpan immutable pool snapshot pada dokumen redemption saat dibuat.
- Tambahkan validasi dependency sebelum delete.

### AUD-13 — Click counter partner dapat dimanipulasi dari endpoint publik

<badge color="info">Low–Medium</badge>

**Lokasi:** `src/app/api/member/partners/route.ts`, method POST.

Endpoint menerima partner ID dan menaikkan counter klik tanpa autentikasi atau rate limit. Endpoint ini memang dapat dipakai sebagai tracking klik publik, tetapi request dapat dipalsukan berulang kali.

**Rekomendasi:** gunakan signed click token, rate limit, deduplikasi per session/IP hash dengan kebijakan privasi yang sesuai, dan validasi bahwa partner masih aktif sebelum increment.

### AUD-14 — Public Firebase config tertanam pada dokumen Terminal

<badge color="info">Hardening</badge>

**Lokasi:** `src/terminal/pages/akun.ts`, `backtest.ts`, `qdom.ts`, dan `terminal.ts`.

Keempat dokumen HTML memuat konfigurasi Firebase client dan memuat Firebase compat SDK dari CDN. Firebase API key pada client config bukan service-account secret, tetapi tetap harus dibatasi dengan API restrictions/referrer restrictions dan Firestore Security Rules yang benar.

**Rekomendasi:**
- Jangan memperlakukan API key Firebase sebagai password.
- Batasi API key berdasarkan API dan domain bila memungkinkan.
- Pastikan Firestore rules menolak pembacaan/penulisan yang tidak berwenang.
- Jangan menyimpan data rahasia hanya dengan mengandalkan UI hide/lock.
- Pertimbangkan menyatukan konfigurasi client dari satu modul agar tidak ada salinan config yang berbeda.

### AUD-15 — Ketergantungan terminal pada backend eksternal tidak berada di repository ini

<badge color="info">Arsitektur / operasional</badge>

**Lokasi utama:** `src/terminal/pages/akun.ts`, `src/terminal/pages/terminal.ts`, `src/terminal/pages/qdom.ts`.

Terminal Akun memakai backend default `https://funded-journey-nu.vercel.app` untuk `/api/webhook` dan `/api/commands`. Source route backend tersebut tidak ada pada repository `mystery-gacha`.

**Dampak:** perubahan di repository ini tidak otomatis mengubah perilaku webhook, MT5 command execution, secret PIN, atau schema akun pada backend eksternal. Kedua sistem harus diaudit sebagai dua deployment terpisah.

**Rekomendasi:** dokumentasikan repository/backend pemilik webhook secara terpisah; tetapkan kontrak API, auth, rate limit, CORS, command allowlist, audit log, dan versioning payload.

## 18.3 Alur autentikasi aktual

### A. Browser login dan API

1. `AuthProvider` menginisialisasi Firebase Auth client.
2. Login menggunakan Google popup.
3. `onAuthStateChanged` memperbarui user/loading.
4. `apiFetch(user, path)` mengambil ID token terbaru melalui `user.getIdToken()`.
5. Token dikirim pada header `Authorization: Bearer ...`.
6. `requireUser()` memverifikasi token dengan Firebase Admin.
7. `requireAdmin()` memanggil `requireUser()`, lalu memeriksa email verified dan allowlist `ADMIN_EMAILS`.

### B. Session cookie dan terminal HTML

1. `SessionSync` mendeteksi user login.
2. Browser mengirim ID token ke `POST /api/session`.
3. Server membuat cookie `gb_session` HttpOnly, Secure, SameSite=Lax dengan Max-Age lima hari.
4. Browser membuka `/t/[name]`.
5. Server memeriksa nama modul, `MODULES`, `PAGES`, cookie, session cookie Firebase, dan level user.
6. HTML dikirim dengan `Cache-Control: private, no-store` dan `X-Robots-Tag: noindex`.

### C. Batas otorisasi penting

- Login Firebase client tidak sama dengan izin admin.
- Menyembunyikan tombol/menu bukan otorisasi server.
- `gb_viewas` hanya dimaksudkan untuk simulasi tampilan admin pada route terminal.
- Jangan mempercayai `level`, `role`, atau `isAdmin` dari client payload.
- Setiap endpoint harus memeriksa level yang berlaku pada saat request, termasuk expiry.

## 18.4 Alur data dan domain

### A. Member dan level

- `users/{uid}` menyimpan email, displayName, level, levelExpiresAt, credits, checkin, referral, push tokens, dan status terkait.
- `touchMember()` memastikan dokumen member tersedia dan menambahkan initial credits bila belum ada.
- `effectiveLevel()` menurunkan level menjadi Member jika masa berlaku sudah lewat.
- Admin mengubah level melalui `POST /api/admin/members`.
- Verifikasi partner masuk melalui `ibSubmissions`, lalu admin approve/reject melalui `POST /api/admin/ib`.

### B. Daily credits

- Hari dihitung dengan offset WIB UTC+7 melalui `wibDay()`.
- Hadiah dasar siklus 7 hari: 5, 5, 10, 10, 15, 15, 50 kredit.
- Multiplier: Member 1x, Verified 1.5x, VIP 2x.
- Transaction menyimpan `checkin.lastDay`, `checkin.streak`, dan balance.
- Claim kedua pada hari WIB yang sama ditolak.

### C. Promo credits

- Kode disimpan di `promoCodes/{CODE}`.
- Penggunaan dicatat pada `promoRedemptions/{uid_CODE}`.
- Transaction memeriksa active, expiry, maxUses, duplicate claim dan saldo.
- Percobaan gagal dibatasi 8 per hari per user berdasarkan field `promoFailDay/promoFails`.

### D. Referral

- Kode 7 karakter dibuat dengan `crypto.randomInt`.
- Mapping disimpan di `referralCodes/{code}`.
- Kode hanya bisa digunakan dalam 7 hari pertama akun.
- Bonus 20 kredit untuk pengundang dan pengguna baru.
- Maksimum 50 referral berhasil per pengundang.
- `referredBy` menjadi idempotency guard agar user tidak memakai kode dua kali.

### E. Partner / IB verification

1. User melihat partner aktif melalui endpoint publik.
2. Klik partner dicatat dengan counter publik.
3. User mengirim partnerId, accountNo, serverName dan note.
4. Account key dibuat dari partnerId + accountNo lowercase.
5. Transaction memeriksa partner aktif dan nomor akun belum pernah dipakai.
6. Admin review pengajuan.
7. Approve dapat menaikkan level sesuai `grantLevel`, memberi masa berlaku dan bonus credits.
8. Reject menghapus reservation `ibAccounts` agar nomor dapat diajukan ulang.
9. Notifikasi personal dikirim ke user.

### F. Gacha

- Initial credits: 100.
- Cooldown pull: 1.500 ms.
- Multi pull: 10 kartu.
- Rarity: common, rare, epic, legendary.
- Weighted random menggunakan `crypto.randomInt`.
- Stock finite dikurangi di transaction.
- Pull menyimpan session pending; reveal memanggil endpoint open.
- Riwayat hanya menampilkan session opened.
- Pity counter disimpan per package pada dokumen user.

### G. Challenge

- Status challenge: draft, active, paused, ended, archived.
- Verification: honor, code, manual.
- Kode jawaban disimpan di `challengeSecrets`.
- Manual evidence masuk `challengeSubmissions`.
- Admin review mengubah status task dan membuat notifikasi.
- Completion rule: semua task atau minimal sejumlah task.
- Claim ID deterministik `uid_challengeId` mencegah reward ganda.

### H. Reward inventory

- Reward shared: satu payload dengan stok/claimed counter.
- Reward unique: item payload disimpan pada subcollection `items`, pointer `nextIndex`.
- Payload reward tidak dikirim ke daftar admin secara penuh; hanya preview.
- Klaim reward memproses inventory dan klaim dalam transaction.
- Reward type yang didukung: url, code, text, image, credits.

### I. Redemption

- Tipe `card`: perlu sejumlah salinan kartu tertentu.
- Tipe `set`: perlu memiliki semua kartu di pool package.
- Kepemilikan dihitung dari sesi gacha yang sudah opened.
- Claim ID deterministik `uid_redemptionId`.
- Stok reward dialokasikan melalui helper reward transaction.

## 18.5 Peta Firestore yang diperluas

Daftar berikut adalah collection/path yang teridentifikasi dari source yang diperiksa. Struktur aktual dapat memiliki field tambahan dari backend/console.

| Path | Dibaca/ditulis oleh | Data / fungsi |
|---|---|---|
| `users/{uid}` | member, admin, economy, gacha, referral, push | profil, level, expiry, credits, pity, check-in, referral, token FCM |
| `gachaPackages/{id}` | admin gacha, public package, pull, redemption | harga, status, jadwal, pool, stok, pity |
| `gachaSessions/{id}` | pull, open, history, collection | hasil pull, reward snapshot, status pending/opened |
| `challenges/{id}` | admin challenge, public challenge, join/task/claim | metadata challenge, task, status, limit |
| `challengeSecrets/{id}` | admin challenge, task submit | kode jawaban privat |
| `challengeProgress/{uid_id}` | join, task, admin review, claim | task states, overall status, accepted revision |
| `challengeSubmissions/{id}` | task submit, admin review | jawaban manual dan status review |
| `challengeClaims/{uid_id}` | challenge claim/detail | payload dan bukti klaim reward |
| `rewardSecrets/{id}` | admin reward, claim helper | payload rahasia, mode, stok, claimed |
| `rewardSecrets/{id}/items/{index}` | admin reward, claim helper | payload item unik |
| `redemptions/{id}` | admin redemption, member redemption | syarat kartu/set, reward, status, claimedCount |
| `redemptionClaims/{uid_id}` | member claim/list | payload reward yang dimiliki user |
| `promoCodes/{CODE}` | admin promo, redeem promo | kredit, expiry, maxUses, used |
| `promoRedemptions/{uid_CODE}` | redeem promo | idempotency record |
| `referralCodes/{code}` | referral | mapping kode ke uid |
| `ibSubmissions/{id}` | member IB, admin IB | nomor akun, partner, status review |
| `ibAccounts/{accountKey}` | member IB, admin IB | reservasi unik nomor akun |
| `partners/{id}` | public partner, admin partner, IB | URL, grant level, bonus, active, clicks |
| `events/{id}` | public events, admin events | jadwal dan link event |
| `notifications/{id}` | admin, IB, review, referral, member | broadcast/personal notification |
| `notificationReads/{uid_id}` | member notifications | receipt status read |
| `adminLogs/{id}` | admin endpoints | jejak tindakan admin |
| `vipIndicatorRequests/{uid}` | member VIP indicator, admin submissions | username TradingView dan review |
| `system/vipSignalTracker` | signal engine | posisi/order snapshot dan recent alerts |

### Data eksternal Terminal Akun

Terminal Akun membaca/menggunakan data dari Firebase project eksternal `funded-journey`. Source HTML dan helper engine menunjukkan path antara lain:
- `accounts/{accountId}`
- `accounts/{accountId}/history`
- `accounts/{accountId}/dailyPnl`
- `accounts/{accountId}/equityCurve`
- `accounts/{accountId}/signals`
- `accounts/{accountId}/commands` atau koleksi command yang terhubung pada account
- `/api/webhook` sebagai jalur sinkronisasi backend
- `/api/commands` sebagai jalur instruksi kontrol

Schema dan rules untuk project eksternal ini tidak tersimpan di repository Mystery Gacha dan perlu diaudit terpisah.

## 18.6 Audit modul Terminal per halaman

### Terminal Chart — `src/terminal/pages/terminal.ts`

- Dokumen HTML tunggal dengan chart/market widgets TradingView.
- Menyediakan dashboard market, watchlist/overview, berita, heatmap, dan asisten AI.
- Menggunakan beberapa embed TradingView untuk chart dan widgets.
- Memuat data harga dari layanan eksternal.
- Fitur AI mengirim `contents` ke `POST /api/gemini`; route proxy tersebut belum ditemukan dalam repository.

**Dependensi:** TradingView, Binance/market data, Google Fonts/CDN, Firebase client config, route Gemini yang belum terdefinisi.

### Backtest Lab — `src/terminal/pages/backtest.ts`

- Mengambil OHLC historis Binance Spot.
- Menggunakan host utama `api.binance.com` dan fallback `data-api.binance.vision`.
- Mendukung import CSV.
- Memiliki candle replay, rewind/step, order simulation, risk/lot sizing, SL/TP, margin, equity curve, serta aturan prop-firm.
- Menyimpan konfigurasi/indikator tertentu di localStorage.

**Batasan:** data harga berasal dari provider eksternal dan ketersediaan wilayah/rate limit. Simulasi tidak sama dengan eksekusi broker live. Data lokal browser dapat hilang saat cache/storage dibersihkan.

### Dashboard Akun — `src/terminal/pages/akun.ts`

- Menggunakan Firebase compat SDK untuk membaca data akun realtime.
- Menampilkan overview, positions, pending orders, history, equity curve, calendar PnL, signals, journal, dan analitik.
- Menggunakan `funded-journey-nu.vercel.app/api/webhook` untuk data sinkronisasi.
- Menggunakan `/api/commands` untuk perintah kontrol yang dilindungi PIN.
- Menyimpan sejumlah preferensi, account selection, PIN, owner key, dan konfigurasi di localStorage/sessionStorage.
- Memiliki kalkulator biaya/ROI, wallet tracker, data harga, dan generator sertifikat.
- Menggunakan `public/gb/theme/cert-config.js` serta `cert-engine.js` untuk visual sertifikat.

**Batasan:** backend webhook/commands tidak berada di repository ini. Semua operasi sensitif harus diaudit di backend eksternal, bukan hanya dari form PIN di browser.

### Quantum DOM — `src/terminal/pages/qdom.ts`

- Memuat data market dari Binance Spot/Futures.
- Menggunakan REST dan WebSocket.
- Memiliki order-flow/DOM, depth, liquidity walls, zona, analisis multi-timeframe, signal events, parameter preset, dan Monte Carlo.
- Menyimpan parameter/preset tertentu di localStorage.

**Batasan:** Binance market depth adalah data exchange tertentu, bukan keseluruhan order flow pasar global atau order book broker MT5. Perlu tampilkan sumber market dan timestamp data secara jelas.

## 18.7 Integrasi eksternal

| Provider / service | Pemakaian | Risiko operasional |
|---|---|---|
| Firebase Auth | Google login | authorized domains, OAuth popup, token lifecycle |
| Firebase Admin / Firestore | server data Mystery Gacha | service-account secrets, rules, indexes, backup |
| Firebase project `funded-journey` | Terminal Akun dan signal engine | project eksternal; rules/schema perlu audit terpisah |
| Vercel backend `funded-journey-nu` | webhook dan command API | bukan bagian repository ini; endpoint harus diaudit |
| TradingView | chart embeds dan invite-only indicator | widget availability, terms, external scripts |
| Binance Spot API | market OHLC/price | rate limit, CORS, regional availability |
| Binance Futures API | market/depth data | rate limit, exchange-specific data |
| Etherscan V2 | EVM token balance/transactions | API key milik pengguna, quota |
| BSC RPC providers | blockchain RPC | rate limits, provider uptime |
| Blockstream | Bitcoin address/transaction lookup | public API availability |
| TronGrid / Tronscan | TRON wallet data | API quota and key policy |
| Coinbase spot price | reference BTC price | external dependency |
| gold-api.com | reference XAU price | external dependency |
| Google Fonts / jsDelivr / CDNJS | fonts and JS libraries | availability, supply-chain, CSP/SRI |
| Gemini API proxy | AI chat | route missing from repository snapshot |

## 18.8 UI, styling, PWA, dan asset audit

- Root layout memasang Playfair Display, DM Sans, JetBrains Mono.
- Global styles berada di `globals.css`, brand styles di `brand.css`, safe-area di `src/styles/pwa-safe-area.css`.
- `public/gb/gb.css` berukuran sekitar 397 KB; ini asset CSS besar dan perlu dipertimbangkan untuk pemecahan/minification.
- Terminal HTML pages sangat besar: akun sekitar 614 KB, qdom sekitar 478 KB, backtest sekitar 194 KB, terminal sekitar 156 KB pada Git tree snapshot. Karena tiap file merupakan string HTML satu dokumen, review diff dan debugging lebih sulit.
- PWA manifest dan icon tersedia.
- Service worker menggunakan Firebase compat SDK versi 10.14.1, sedangkan halaman terminal dan client SDK lain memuat versi 10.13.0. Perbedaan versi ini perlu diseragamkan dan diuji.
- Service worker mengambil konfigurasi Firebase dari query string URL registrasi. Pastikan tidak ada secret yang dimasukkan ke parameter tersebut.
- Tidak ditemukan CSP, SRI manifest, atau konfigurasi security headers khusus di `next.config.mjs` pada snapshot yang diperiksa.

## 18.9 Repository hygiene dan developer workflow

Pada Git tree yang diperiksa:
- Total 131 file.
- `README.md` hanya 15 byte; belum menjadi panduan setup yang memadai.
- `package.json` hanya memiliki script dev/build/start.
- Tidak ditemukan script test, lint, typecheck, atau format.
- Tidak ditemukan `firebase.json`, `firestore.rules`, `firestore.indexes.json`, atau `vercel.json`.
- Tidak ditemukan GitHub Actions workflow dalam tree.
- Ada file backup: `page-backup.tsx`, `member/page-backup.tsx`, `Nav-backup.tsx`, dan `route-backup.ts`.

**Rekomendasi engineering:**
1. Tambahkan `README.md` berisi setup, arsitektur, environment, deploy, dan link ke dokumentasi ini.
2. Tambahkan ESLint, typecheck, unit test dan CI build.
3. Tambahkan test untuk transaksi gacha, pity, promo, referral, IB, challenge, reward dan redemption.
4. Simpan Firestore rules dan indexes di repository.
5. Tambahkan security headers/CSP secara bertahap; karena Terminal memakai inline HTML/JS dan CDN, lakukan migrasi nonce/hash dengan hati-hati.
6. Pecah HTML terminal menjadi modul yang lebih kecil sebelum perubahan besar.
7. Hapus file backup hanya setelah memastikan tidak ada import/referensi dan salinan historis sudah aman.
8. Tambahkan schema/versioning pada payload webhook dan dokumen Firestore.
9. Tambahkan structured logging dan monitoring cron/FCM.
10. Simpan snapshot konfigurasi package gacha dan redemption agar data historis tidak bergantung pada dokumen aktif.

## 18.10 Urutan prioritas perbaikan

| Prioritas | Item | Tindakan utama |
|---|---|---|
| P0 | AUD-01 host API arbitrer di Terminal Akun | Hapus/allowlist query override sebelum membagikan link terminal. |
| P0 | AUD-02 cron fail-open | Wajibkan secret; tolak jika env kosong. |
| P1 | AUD-03 expiry VIP | Terapkan `effectiveLevel()` di seluruh endpoint dan push engine. |
| P1 | AUD-04 admin authorization | Satukan admin guard dan hapus fallback publik. |
| P1 | AUD-05 portfolio publik | Konfirmasi consent dan minimalkan field yang terekspos. |
| P1 | Firestore rules eksternal | Audit rules project Mystery Gacha dan funded-journey. |
| P2 | AUD-06 session revocation | Cek revocation dan rapikan logout/session refresh. |
| P2 | AUD-07 Gemini route | Implementasikan route atau hapus tombol AI yang tidak aktif. |
| P2 | AUD-08 pity guarantee | Jangan fallback ke rarity lebih rendah jika pity wajib. |
| P2 | AUD-09 inventory cap | Buat inventory counters atau pagination. |
| P2 | AUD-10 redemption race | Validasi status di dalam transaction. |
| P2 | AUD-11 IB pending cap | Buat quota atomik. |
| P2 | AUD-12 package deletion | Archive-only jika sudah direferensikan. |
| P3 | AUD-13 partner click abuse | Rate limit dan dedupe. |
| P3 | AUD-14 Firebase config hardening | Restrict API key, rules, CSP. |
| P3 | AUD-15 backend dependency docs | Pisahkan dokumentasi backend eksternal. |
| P3 | CI/testing/docs | Tambahkan workflow dan automated tests. |

**Catatan prioritas:** P0 pada tabel ini berarti tindakan yang sebaiknya dilakukan sebelum membagikan URL Terminal Akun secara luas atau mengandalkan cron production. Klasifikasi ini adalah prioritas mitigasi, bukan bukti bahwa serangan telah terjadi.

## 18.11 Test plan minimum sebelum menyatakan production aman

### Authentication / authorization
- [ ] API privat tanpa token mengembalikan 401.
- [ ] Token user biasa pada endpoint admin mengembalikan 403.
- [ ] Admin allowlist dapat mengakses dashboard.
- [ ] Email belum verified tidak dapat menjadi admin.
- [ ] User expired turun ke Member pada seluruh endpoint.
- [ ] Logout menghapus akses terminal; revoke session memutus sesi lama.
- [ ] `gb_viewas` tidak pernah meningkatkan izin API.

### Terminal / webhook
- [ ] URL `/t/akun?api=https://attacker.example` tidak mengalihkan request.
- [ ] PIN dan owner key tidak pernah dikirim ke origin selain backend resmi.
- [ ] Command endpoint menolak PIN salah, command tak dikenal, dan request tanpa auth.
- [ ] CORS, rate limit, replay protection, dan audit log backend diverifikasi.
- [ ] `/api/gemini` memberikan respons valid atau fitur dinonaktifkan.

### Gacha / economy
- [ ] Request ID sama tidak membuat pull kedua.
- [ ] Pending session dapat dilanjutkan setelah refresh/browser close.
- [ ] Session user lain tidak dapat dibaca atau dibuka.
- [ ] Stock 0 tidak pernah terpilih.
- [ ] Pity guarantee benar ketika stock rarity target habis.
- [ ] Multi-pull atomic; saldo dan stock tidak pernah negatif.
- [ ] Promo maxUses tidak dapat terlampaui oleh request paralel.
- [ ] Check-in tidak dapat diklaim dua kali pada hari WIB sama.
- [ ] Referral self-referral, double-referral, dan max referral ditolak.

### Challenge / reward / redemption
- [ ] Code secret tidak pernah keluar pada API publik.
- [ ] Honor task diberi label jelas sebagai self-attestation.
- [ ] Manual submission hanya dapat direview sekali.
- [ ] Claim challenge tidak dapat memberikan reward dua kali.
- [ ] Unique reward item tidak pernah diberikan dua kali.
- [ ] Shared stock tidak oversell pada request paralel.
- [ ] Redemption status dicek di transaction.
- [ ] Set/card ownership akurat pada user dengan riwayat lebih dari 2.000 sesi.
- [ ] Package yang direferensikan tidak dapat dihapus secara tidak aman.

### Realtime / PWA
- [ ] User expired tidak lagi menerima VIP push.
- [ ] User Verified hanya menerima data yang memang termasuk entitlement Verified.
- [ ] Aktivasi push menghasilkan token FCM dan menyimpannya pada `users/{uid}.fcmTokens`.
- [ ] Dua perangkat pada satu akun tetap memiliki token masing-masing setelah aktivasi ulang di salah satu perangkat.
- [ ] Test push admin membuat inbox broadcast saat target `all` dan menampilkan ringkasan token eligible, sent, failed, serta failure reason.
- [ ] Test push admin benar-benar menampilkan notifikasi pada setiap perangkat tujuan; jangan menyimpulkan delivery hanya dari `sentCount`.
- [ ] Test perangkat VIP menampilkan notifikasi pada perangkat yang meminta tes.
- [ ] Pesan foreground dan background sama-sama menampilkan notifikasi tanpa duplikasi.
- [ ] Klik notifikasi membuka route internal yang sesuai.
- [ ] Invalid FCM token dibersihkan.
- [ ] Cron tanpa secret ditolak.
- [ ] Cron paralel tidak menggandakan alert.
- [ ] PWA push diuji di Chrome desktop, Android, dan iOS Home Screen.

### Production deployment
- [ ] Commit Vercel cocok dengan commit GitHub yang diaudit.
- [ ] Semua environment variables tersedia dan tidak kosong.
- [ ] Firebase project ID production cocok dengan target.
- [ ] Firestore rules/indexes sudah deploy.
- [ ] Build production berhasil.
- [ ] Semua route publik dan privat diuji.
- [ ] Tidak ada error browser console/network yang belum dijelaskan.

## 18.12 Batas audit dan item yang masih dibutuhkan

Audit ini tidak dapat menyimpulkan keamanan penuh tanpa:
1. Source repository backend `funded-journey-nu.vercel.app` yang menyediakan `/api/webhook` dan `/api/commands`.
2. Firestore Security Rules dan indexes untuk project Mystery Gacha.
3. Firestore Security Rules dan schema project `funded-journey`.
4. Environment variable names/configuration Vercel (nilai secret tidak perlu dibagikan).
5. Konfirmasi commit production Vercel.
6. Hasil build dan runtime logs.
7. Pengujian browser untuk user Member, Verified, VIP, dan admin.

Jangan mengirim private key, service account JSON, PIN, owner key, Gemini API key, atau secret cron ke chat/dokumentasi.

---

# 19. Catatan perubahan dokumentasi

Bagian 18–19 ditambahkan setelah pemeriksaan source code branch `main`. Bagian sebelumnya tetap dipertahankan sebagai peta awal repository dan aplikasi. Jika temuan diperbaiki, update status AUD terkait dengan commit perbaikannya; jangan menghapus riwayat temuan tanpa catatan.

### 19.1 Update Push Notification — 17 Desember 2026

**Referensi kode:** commit `d6a1ed672cdecd3c029946485f49283bacdbcf93`.

- Dokumentasi alur registrasi token, penyimpanan multi-perangkat, pengiriman admin/member, format payload, Service Worker, dan handler foreground diperinci pada §10.4.
- Test plan §18.11 diperluas agar memeriksa hasil pada perangkat nyata, bukan sekadar respons sukses FCM.
- Enam file kode pada commit tersebut diperbarui; `dokumentasi.md` tidak termasuk dalam commit kode itu dan diperbarui terpisah melalui catatan dokumentasi ini.
- Pada saat catatan ini ditulis, commit kode telah masuk ke branch `main`. Status deployment production harus diperiksa terpisah di Vercel; dokumentasi ini tidak menyatakan push telah lulus uji produksi.

**Dokumen ini bukan pengganti pengujian production atau audit backend eksternal.**



### 19.2 Hasil troubleshooting push PWA desktop dan iPhone — 17 Desember 2026

**Status pengujian perangkat:** berhasil untuk Test Push pada PWA desktop dan iPhone setelah langkah pemulihan di bawah. Ini adalah hasil uji perangkat yang dilaporkan pengguna, bukan klaim bahwa seluruh jenis event trading MT5 sudah diuji.

#### Hasil yang terkonfirmasi

- **Desktop:** PWA menampilkan push notification sebagai notifikasi sistem.
- **iPhone sebelum pemulihan:** pesan masuk ke Inbox/lonceng aplikasi, tetapi banner notifikasi iOS tidak tampil.
- **iPhone setelah instalasi ulang:** banner push berhasil tampil setelah PWA dihapus dari Home Screen, dipasang ulang melalui Safari, izin notifikasi diminta kembali, lalu pengguna memilih Allow dan mengaktifkan Push Notification di aplikasi.
- Test Push setelah langkah tersebut berhasil menampilkan notifikasi pada **kedua perangkat**.

#### Prosedur pemulihan iPhone jika Inbox masuk tetapi banner tidak tampil

1. Hapus ikon PWA Golden Break Capital dari Home Screen.
2. Jangan menghapus data Safari atau website data sebagai langkah awal.
3. Buka URL `https://golden-break-capital.vercel.app` menggunakan **Safari**.
4. Gunakan Share → Add to Home Screen untuk memasang PWA kembali.
5. Jalankan aplikasi dari ikon Home Screen.
6. Saat prompt izin notifikasi muncul, pilih **Allow**.
7. Login, buka Realtime Signals, lalu aktifkan Push Notification.
8. Jalankan Test Push dan pastikan banner tampil di iPhone.

#### Catatan diagnosis

- Jika notifikasi sudah tersimpan di Inbox tetapi banner tidak tampil, pisahkan diagnosis antara backend/inbox delivery dan izin/registrasi Web Push pada instalasi PWA iOS.
- Instalasi ulang PWA dapat memunculkan kembali prompt izin dan memungkinkan registrasi push perangkat dilakukan ulang.
- Keberhasilan di desktop tidak otomatis membuktikan registrasi perangkat iPhone sudah benar; setiap perangkat harus diuji sendiri.
- Pada kasus yang dicatat di sini, pemulihan dilakukan melalui instalasi ulang dan pemberian izin. **Tidak ada perubahan kode Service Worker atau konfigurasi backend yang dilakukan sebagai bagian dari langkah pemulihan iPhone ini.**
- Pertahankan implementasi yang sudah berjalan; jangan mengubah Service Worker hanya untuk mengatasi kasus instalasi/izin perangkat sebelum ada bukti masalah kode.

#### Pengujian lanjutan yang masih diperlukan

- [ ] Uji push otomatis dari event posisi MT5.
- [ ] Uji push otomatis saat pending order dibuat/dihapus/berubah.
- [ ] Uji push saat SL/TP dimodifikasi.
- [ ] Uji push saat posisi ditutup dan event history terkait.
- [ ] Uji kondisi PWA tertutup/background pada desktop dan iPhone.
- [ ] Pastikan tidak ada notifikasi ganda dan Inbox tetap konsisten dengan banner sistem.

## 19. Event-driven push trading MT5

Push trading otomatis dipicu oleh backend MT5, bukan oleh browser yang sedang terbuka dan bukan oleh Vercel Cron.

### Alur

1. EA MT5 tetap mengirim snapshot ke `funded-journey/api/webhook.js` seperti sebelumnya.
2. Backend menyimpan snapshot pada `accounts/{accountId}`.
3. Saat state posisi/pending order berubah, backend mengirim `POST` server-to-server ke `/api/webhooks/mt5-signal` pada Member Hub.
4. Member Hub membaca dokumen akun yang spesifik dari Firestore project `funded-journey`, menjalankan `syncAndDispatchVipAlerts()`, lalu menyimpan event ke inbox dan mengirim FCM.
5. Hash state terakhir yang berhasil diproses disimpan pada dokumen akun untuk mencegah duplikasi. Bila request ke Member Hub gagal, hash delivered tidak diperbarui sehingga snapshot EA berikutnya mencoba ulang.

### Environment variables

Pada Vercel project **Golden Break Member Hub**:

- `MT5_SIGNAL_WEBHOOK_SECRET`: secret acak untuk autentikasi server-to-server.

Pada Vercel project **funded-journey**:

- `GBC_SIGNAL_WEBHOOK_URL`: `https://golden-break-capital.vercel.app/api/webhooks/mt5-signal`.
- `GBC_SIGNAL_WEBHOOK_SECRET`: isi sama persis dengan `MT5_SIGNAL_WEBHOOK_SECRET`.
- `GBC_SIGNAL_WEBHOOK_TIMEOUT_MS`: opsional, default 8000 ms.

Jangan gunakan `EA_WEBHOOK_SECRET` untuk integrasi antar-project ini. Secret tidak boleh diletakkan di URL, source browser, atau dikirim ke client.

### Catatan operasional

- Tidak perlu Vercel Cron dan tidak membutuhkan paket Vercel Pro.
- Endpoint hanya menerima HTTPS POST dengan Bearer secret.
- Snapshot ditargetkan berdasarkan `accountId` agar tidak salah memilih akun lain yang lebih baru.
- Polling halaman Realtime Signal tetap dipertahankan sebagai fallback saat halaman dibuka.
- Tidak ada collection, dokumen, history, ataupun data MT5 yang dihapus.


---

# 20. Inventaris fitur untuk materi promosi — 17 Desember 2026

Bagian ini merangkum fitur yang dapat dijadikan materi pengenalan Golden Break Capital Member Hub. Daftar disusun dari konfigurasi brand, metadata modul terminal, peta route, dan dokumentasi domain. Ini adalah inventaris fitur pada source code, **bukan sertifikasi bahwa setiap fitur telah diuji atau sedang aktif di production**.

## 20.1 Trading tools

| Fitur | Ringkasan |
|---|---|
| Terminal Chart | Chart trading multi-timeframe, TradingView, market overview, heatmap, berita, dan asisten AI (route AI perlu diverifikasi terpisah). |
| Backtest Lab | Replay pasar, simulasi order, risk/lot sizing, SL/TP, equity curve, dan aturan prop firm. |
| Dashboard Akun | Overview akun, posisi, pending order, history, analitik, risk, kalender PnL, sinyal EA, key levels, liquidity, jurnal, dan sertifikat. |
| Quantum DOM | Order flow/DOM, market depth, liquidity walls/zones, panel signal events, dan Monte Carlo. |
| Golden Zone Confluence (VIP) | Indikator TradingView eksklusif dengan konfluensi SMC, OTE, dan FVG. |

## 20.2 Trading intelligence

- Realtime Trading Signals dan feed alert VIP.
- Pemantauan perubahan posisi, pending order, SL/TP, Break-Even, dan penutupan posisi.
- Key Levels, Liquidity, analitik risiko, dan jurnal pada Dashboard Akun.
- Push notification untuk event trading sesuai level akses dan konfigurasi perangkat.

## 20.3 Partner dan membership

- Direktori partner broker dan prop firm.
- Pendaftaran serta pengajuan nomor akun untuk verifikasi IB/partner.
- Level akses Member, Verified, dan VIP.
- Akses modul dan bonus check-in mengikuti level yang ditetapkan.

## 20.4 Learning, gacha, dan reward

- PDF Learning Module dengan materi Starter dan Advance (akses mengikuti konfigurasi/approval).
- Daily check-in dan promo credits.
- Mystery Gacha dengan paket, rarity, sesi reveal, riwayat, dan mekanisme pity/guarantee sesuai aturan paket.
- Collection kartu, Reward Collection, Redemption, dan klaim hadiah.
- Challenges/Missions dengan verifikasi honor, code, atau manual review.
- Events dan reward event.

## 20.5 Member experience dan support

- Member dashboard dan profil/level.
- Notification Center dan PWA push notifications.
- Live Chat untuk percakapan cepat dengan admin.
- Ticket Support untuk pengajuan dan tindak lanjut bantuan.
- Admin dashboard untuk pengelolaan member, partner/IB, gacha, reward, redemption, challenge, event, promo, submission, dan notifikasi.

## 20.6 Susunan kategori yang disarankan untuk materi Instagram Story

Agar banner tidak padat, kelompokkan fitur menjadi enam kategori visual:
1. **Trading Tools** — Terminal Chart, Backtest Lab, Dashboard Akun, Quantum DOM, Golden Zone VIP.
2. **Trading Intelligence** — Realtime Signals, EA Signals, Key Levels, Liquidity, Risk Analytics.
3. **Partner Network** — Broker & Prop Firm, IB Verification.
4. **Learning Center** — PDF Learning Module Starter & Advance.
5. **Rewards & Engagement** — Mystery Gacha, Collection, Redemption, Daily Check-in, Challenges, Missions, Events.
6. **Member Experience** — Member/Verified/VIP Access, Notification Center, Push Notifications, Live Chat, Ticket Support.

URL promosi: https://golden-break-capital.vercel.app/

## 20.7 Arah visual materi promosi

- Format utama: Instagram Story 9:16.
- Arah desain: premium editorial, minimalis, bersih, dan mudah dipindai.
- Palet: graphite/charcoal, off-white, dan muted gold sebagai aksen terbatas.
- Gunakan hierarki tipografi yang jelas, ruang kosong yang cukup, serta maksimal enam kelompok fitur.
- Hindari panel bertumpuk, glow berlebihan, ornamen dekoratif ramai, dan daftar fitur berupa paragraf panjang.
- CTA cukup satu, dengan alamat website terbaca.
- Materi promosi harus menghindari klaim bahwa fitur sudah aktif/teruji jika status production belum diverifikasi.

Catatan: konsep banner dibuat dalam percakapan sebagai aset visual. Gambar tersebut belum ditambahkan ke folder asset repository pada pembaruan dokumentasi ini.

---

# 21. Master checklist redesign UI/UX

Redesign UI/UX direncanakan sebagai pekerjaan visual dan pengalaman pengguna. Jangan mengubah business logic, struktur database, autentikasi, payment/QRIS, perhitungan gacha/reward, API contract, entitlement level, atau workflow yang telah berjalan kecuali ada instruksi eksplisit.

## 21.1 Daftar halaman

| No. | Halaman / area | Status |
|---:|---|:---:|
| 1 | Homepage | ☐ |
| 2 | Dashboard Member | ☐ |
| 3 | Admin Member | ☐ |
| 4 | IB & Partner | ☐ |
| 5 | Review Bukti / Submissions | ☐ |
| 6 | PDF Module Member | ☐ |
| 7 | Admin PDF | ☐ |
| 8 | Banner Partner | ☐ |
| 9 | Gacha & Rewards | ☐ |
| 10 | Challenges & Events | ☐ |
| 11 | Notification Center | ☐ |
| 12 | Trading Tools | ☐ |
| 13 | Audit mobile seluruh halaman | ☐ |
| 14 | Admin Dashboard / Overview | ☐ |
| 15 | Live Chat Member | ☐ |
| 16 | Live Chat Admin | ☐ |
| 17 | Support / Ticket Member | ☐ |
| 18 | Support / Ticket Admin | ☐ |
| 19 | Login, Register & Authentication | ☐ |
| 20 | Profile / Account Settings Member | ☐ |
| 21 | Admin Settings & Configuration | ☐ |
| 22 | Global Navigation, Header, Footer | ☐ |

Status ☐ berarti belum dinyatakan selesai melalui audit khusus. Perubahan global CSS atau revisi sebagian halaman tidak otomatis menandai halaman sebagai selesai.

## 21.2 Audit komponen lintas halaman

- [ ] Loading state dan skeleton.
- [ ] Empty state dan first-use guidance.
- [ ] Error state serta feedback sukses/gagal.
- [ ] Modal, confirmation dialog, dropdown, dan tooltip.
- [ ] Konsistensi SVG icons (hindari emoji sebagai ikon UI).
- [ ] Konsistensi typography, spacing, card, button, form, badge, dan table.
- [ ] Focus state, keyboard navigation, dan reduced motion.
- [ ] Responsive desktop, tablet, dan mobile.
- [ ] Safe-area dan PWA display pada iOS/Android.
- [ ] Navigasi dan alur antarhalaman.

## 21.3 Prinsip pengerjaan

1. Pertahankan identitas graphite/navy dan muted gold; perbaiki layout, hierarki, keterbacaan, dan konsistensi tanpa mengganti identitas brand.
2. Audit satu kelompok halaman pada satu waktu dan lakukan regression check setelah perubahan.
3. Prioritaskan komponen global yang benar-benar dipakai bersama, tetapi jangan menganggap perubahan CSS global sebagai penyelesaian audit semua halaman.
4. Periksa desktop dan mobile untuk setiap halaman.
5. Jangan menghapus atau mengubah fitur hanya demi menyederhanakan tampilan.
6. Catat halaman yang sudah diperiksa, file yang berubah, hasil build, dan hasil uji visual secara terpisah.
7. Jangan menyatakan selesai sebelum halaman terkait diperiksa langsung dan alur utamanya diuji.

**Status saat catatan ini ditambahkan:** master checklist telah disusun; redesign halaman secara menyeluruh belum dinyatakan selesai.

---

# 22. Push opt-in, moderator access, dan mobile safe area

## 22.1 Pemantauan Push Notification
- Admin memiliki halaman **Status Push Member** pada `/dashboard/push-members`.
- Status dihitung dari `users.pushEnabled === true` dan adanya minimal satu token pada `users.fcmTokens`.
- Data yang ditampilkan: nama/email, level, jumlah token, dan waktu pembaruan terakhir.
- Inventaris saat ini memindai maksimum 1.000 dokumen user per permintaan; UI memberi penanda jika batas tersebut tercapai.
- Status token tersimpan bukan jaminan perangkat sedang online atau izin browser masih aktif. Token invalid dibersihkan saat proses pengiriman push mendeteksinya.

## 22.2 Reminder aktivasi push untuk member
- Reminder non-blocking muncul setelah jeda 18 detik jika member login belum memiliki push aktif.
- Tombol aktivasi meminta izin browser hanya setelah tindakan langsung dari member, kemudian mendaftarkan token ke endpoint push yang sudah ada.
- Tombol Nanti / tutup menyimpan jeda reminder selama tujuh hari pada browser tersebut.
- Jika izin browser sudah ditolak, reminder tidak dipaksakan muncul kembali. Pengguna perlu mengubah izin melalui pengaturan browser.
- Pada iPhone/iPad, aktivasi mengikuti batasan PWA yang sudah ada: website harus ditambahkan ke Home Screen dan dibuka dari ikon Home Screen.
- Service worker PWA yang sudah berjalan tidak diganti.

## 22.3 Moderator Support
- Admin dapat memberi atau mencabut role `moderator` dari halaman Member.
- Pemberian role dicatat ke `adminLogs` sebagai `moderator.grant` / `moderator.revoke`.
- Moderator hanya memiliki akses Live Chat dan Ticket Support, termasuk membaca/membalas, mengubah status, mengirim lampiran, dan meneruskan chat menjadi tiket.
- Moderator tidak dapat mengakses dashboard admin penuh, pengaturan, pembayaran, membership, reward, verifikasi, PDF, Cloud Storage, atau mengangkat moderator lain.
- Server memeriksa role Firestore pada setiap endpoint Support Staff; menyembunyikan menu di frontend bukan satu-satunya lapisan keamanan.
- Workspace moderator tersedia di `/moderator`.

## 22.4 Footer mobile
- Footer dan konten utama diberi ruang tambahan di mobile untuk menghindari tabbar bawah.
- Perhitungan memperhitungkan `env(safe-area-inset-bottom)` untuk perangkat dengan home indicator.
- Pengujian visual di perangkat nyata tetap diperlukan setelah deployment.

**Catatan verifikasi:** perubahan kode sudah dikirim ke branch `main`. Build dan pengujian production belum dapat dinyatakan lolos selama deployment Vercel masih terkena rate limit.


---

# 23. Community Hub — fondasi tahap pertama

## 23.1 Fitur yang ditambahkan
- Halaman `/community` untuk feed komunitas.
- Member dapat membuat posting teks dengan tipe Post, Trading Setup, Diskusi, atau Artikel.
- Like/unlike dan komentar dasar pada postingan.
- Follow akun dengan status `active` untuk profil publik dan `pending` untuk profil private.
- Pengaturan akun sosial pada `/community/settings`: nickname, username unik, bio, profil publik/private, kebijakan DM, serta preferensi notifikasi like/komentar/follower/mention.
- Aktivitas like, komentar, dan follower menggunakan helper `notifyUser` agar masuk ke inbox dan mengikuti sistem FCM yang telah ada.
- Menu Community Hub dan Pengaturan Sosial ditambahkan ke navigasi akun.
- Reminder PWA dirancang berurutan: tawaran instalasi lebih dahulu, kemudian pengingat push; tidak menampilkan dua reminder bersamaan.

## 23.2 Model data awal
- `communityProfiles/{uid}`: nickname, username, bio, visibility, dmPolicy, preferensi notifikasi.
- `communityUsernames/{username}`: pemetaan username unik ke UID.
- `communityPosts/{postId}`: authorUid, body, type, status, visibility, counters, createdAt, archiveAt.
- `communityPosts/{postId}/likes/{uid}`: satu dokumen per akun agar like idempotent.
- `communityPosts/{postId}/comments/{commentId}`: komentar teks.
- `communityFollows/{followerUid_followingUid}`: relasi follow dan status active/pending.

## 23.3 Batas tahap pertama dan pekerjaan lanjutan
Tahap pertama ini adalah fondasi feed teks dan pengaturan profil, bukan rilis lengkap semua fungsi sosial. Upload gambar R2 (maksimal 3 gambar, WebP/JPEG/PNG), balasan komentar bertingkat, persetujuan follow request, profil publik dinamis, share card, pencarian/halaman eksplorasi, artikel editor, moderation center, storage lifecycle, dan DM belum dinyatakan selesai.

DM sengaja belum dibuka. Pengaturan `dmPolicy` baru menyimpan preferensi akun. Pesan pribadi baru boleh diaktifkan setelah enkripsi end-to-end, manajemen kunci multi-perangkat, pelaporan pesan oleh peserta, rate limit, serta penghapusan 3–6 bulan diuji. Admin tidak boleh memiliki endpoint untuk membaca plaintext DM.

## 23.4 Retensi dan storage
- Post teks diberi metadata `archiveAt` 90 hari; belum ada job penghapusan otomatis pada tahap ini.
- Gambar komunitas belum diunggah ke R2 pada tahap ini. Jangan menerapkan lifecycle ke seluruh bucket R2 karena bucket yang sama juga menyimpan PDF dan lampiran Live Chat.
- Cleanup harus memeriksa referensi dokumen sebelum menghapus objek.
- Scheduler dan kuota free-tier harus diverifikasi sebelum diaktifkan agar tidak menimbulkan biaya yang tidak disengaja.

## 23.5 Pengujian
- Perubahan source telah dikomit, tetapi build, emulator Firestore, pengujian multi-akun, push lintas perangkat, dan uji keamanan belum dijalankan.
- Periksa aturan Firestore/indeks sebelum rilis; seluruh operasi sensitif dilakukan melalui API server yang memverifikasi Firebase ID token.
- Deployment production belum dikonfirmasi.


## Community Hub — Tahap Media (17 Desember 2026)
- Composer Community mendukung maksimal 3 gambar per postingan, format WebP/JPEG/PNG, maksimal 2 MB per file.
- Upload dilakukan melalui endpoint terautentikasi dan file disimpan privat di Cloudflare R2 pada prefix `community/{uid}/`; tidak menyimpan binary/base64 di Firestore.
- File diperiksa MIME, ukuran, dan signature dasar di server. Metadata key disimpan pada dokumen postingan.
- Media disajikan melalui endpoint terautentikasi. Postingan private hanya dapat menampilkan media kepada pemilik sampai sistem persetujuan follower selesai.
- Batasan: belum ada kompresi/resizing otomatis di browser, penghapusan orphan upload saat posting gagal, moderation queue/report, dan cleanup terjadwal. Jangan pasang lifecycle rule bucket secara global; setiap pembersihan harus dibatasi prefix `community/` dan memeriksa referensi Firestore.


## Community Hub — Profil dan relasi follower (17 Desember 2026)
- Halaman profil publik tersedia di `/community/u/{username}` dengan bio, jumlah follower/following, dan postingan.
- Profil private menampilkan halaman terkunci sampai permintaan follow disetujui.
- Permintaan follow private dapat dilihat di `/community/requests`, lalu diterima atau ditolak.
- Relasi follower menggunakan dokumen `communityFollows/{followerUid}_{followingUid}` dengan status `pending` atau `active`.
- Feed dan media privat kini memeriksa status follow aktif sebelum menampilkan konten profil private.
- Catatan operasional: query agregasi follower dan query daftar postingan perlu diperiksa terhadap Firestore indexes pada deploy; persetujuan follow dan akses konten perlu diuji dengan dua akun berbeda.


## Community Hub — Balasan komentar (17 Desember 2026)
- Komentar mendukung balasan satu tingkat melalui subcollection `comments/{commentId}/replies/{replyId}`.
- Counter komentar postingan menghitung komentar dan balasan.
- Notifikasi balasan dikirim ke penulis komentar asal; jika penulis balasan membalas komentarnya sendiri, notifikasi diarahkan ke pemilik postingan (selama bukan akun yang sama).
- API interaksi memeriksa status postingan dan akses profil private sebelum like, komentar, atau balasan.
- Feed menampilkan hingga 3 komentar terbaru dan hingga 5 balasan awal untuk setiap komentar yang ditampilkan.
- Batasan: belum ada pagination thread, edit/hapus komentar, report, rate limiting khusus, atau uji multi-akun. Komentar lama yang memiliki balasan lebih banyak dari batas tampilan tidak hilang dari database.


## Community Hub — Moderation Center (17 Desember 2026)
- Member dapat melaporkan postingan atau komentar dengan keterangan singkat; API juga menerima target balasan komentar.
- Laporan disimpan di `communityReports` dengan pelapor, target, pemilik konten, alasan, status, dan waktu.
- Admin dapat meninjau laporan pada `/dashboard/community-moderation`, menyembunyikan konten, memulihkan konten postingan/komentar, menyelesaikan laporan tanpa tindakan, atau membuka kembali laporan.
- Postingan yang disembunyikan menggunakan status `hidden`; komentar/balasan memakai `moderationStatus: hidden`. Data tidak dihapus permanen sehingga dapat dipulihkan.
- Setiap tindakan moderasi ditulis ke `adminLogs`.
- **Batas akses:** halaman dan API moderasi hanya menggunakan `requireAdmin`. Role moderator saat ini tetap khusus Live Chat/Ticket Support; tidak diperluas diam-diam ke moderasi komunitas. Akses moderator komunitas memerlukan permission terpisah yang dapat diberikan admin.
- Belum ada rate limiting, deduplikasi laporan per pengguna/target, notifikasi admin otomatis, atau pengujian multi-akun. Build dan production belum diverifikasi.


---

## 20. Community Hub — implementasi dan status (17 Desember 2026)

> Bagian ini merupakan addendum berdasarkan source code branch `main` pada commit `80b272cf80625d5f4c33f164aed751ab764c867d`. Fitur yang tercatat di sini sudah ada di source, tetapi tidak otomatis berarti sudah lolos build, pengujian emulator, atau pengujian produksi.

### 20.1 Halaman dan API

| Path | Fungsi |
|---|---|
| `src/app/community/page.tsx` | Feed, composer, like, komentar, balasan satu tingkat, report, dan lampiran gambar. |
| `src/app/community/settings/page.tsx` | Nickname, username, bio, visibilitas profil, preferensi DM, dan preferensi notifikasi. |
| `src/app/community/requests/page.tsx` | Daftar permintaan follow untuk profil private dan tindakan approve/reject. |
| `src/app/community/u/[username]/page.tsx` | Profil publik/private, statistik follower/following, follow/unfollow, dan daftar postingan. |
| `src/app/dashboard/community-moderation/page.tsx` | Antrean laporan dan tindakan moderasi untuk admin. |
| `src/app/api/community/profile/route.ts` | GET/PUT profil dan preferensi sosial. |
| `src/app/api/community/profile/[username]/route.ts` | Membaca profil berdasarkan username dan menerapkan pembatasan profil private. |
| `src/app/api/community/posts/route.ts` | Feed dan pembuatan postingan. |
| `src/app/api/community/posts/[id]/route.ts` | Like, komentar, dan balasan komentar. |
| `src/app/api/community/follow/route.ts` | Follow, unfollow, dan permintaan follow. |
| `src/app/api/community/follow-requests/route.ts` | Membaca dan memproses permintaan follow. |
| `src/app/api/community/reports/route.ts` | Membuat laporan postingan, komentar, atau balasan. |
| `src/app/api/admin/community-moderation/route.ts` | Membaca laporan dan menjalankan tindakan moderasi khusus admin. |
| `src/app/api/community/media/upload/route.ts` | Upload gambar privat ke R2. |
| `src/app/api/community/media/route.ts` | Mengambil gambar privat dengan autentikasi dan pemeriksaan akses. |
| `src/components/CommunityImage.tsx` | Mengambil media privat melalui request terautentikasi dan blob URL. |

### 20.2 Profil, follow, dan privasi

- Username unik disimpan melalui koleksi `communityUsernames`; profil berada di `communityProfiles`.
- Profil publik dapat diikuti langsung. Profil private membuat status follow `pending` sampai pemilik menyetujui.
- Relasi follow disimpan di `communityFollows` dengan ID gabungan follower dan following.
- Konten profil private hanya boleh dilihat pemilik atau follower berstatus `active`.
- Preferensi DM (`everyone`, `followers`, `following`, `none`) baru disimpan sebagai pengaturan akun. Fitur pengiriman DM belum aktif; jangan menganggap pengaturan ini sebagai sistem pesan yang sudah berjalan.

### 20.3 Postingan, komentar, dan notifikasi

- Jenis postingan: `post`, `setup`, `article`, dan `discussion`; isi postingan maksimal 3.000 karakter.
- Feed mengambil postingan terbaru dan membatasi hasil yang ditampilkan.
- Like menggunakan dokumen per-user agar operasi like tidak menggandakan relasi.
- Komentar berada di subcollection `comments`; balasan berada di subcollection `replies` dengan satu tingkat balasan.
- Notifikasi interaksi mengikuti preferensi pada profil komunitas jika preference key terkait digunakan oleh pemanggil notifikasi.
- Metadata `archiveAt` bukan scheduler penghapusan. Tidak ada klaim bahwa postingan otomatis terhapus setelah 90 hari.

### 20.4 Media komunitas dan R2

- Maksimal 3 gambar per postingan.
- Format yang diterima: WebP, JPEG, PNG; batas upload saat ini 2 MB per file.
- Object disimpan di prefix `community/{uid}/` pada bucket R2 privat.
- Media disajikan melalui endpoint terautentikasi; jangan mengubah bucket menjadi publik untuk menampilkan gambar.
- Bucket yang sama juga digunakan area lain. Setiap pekerjaan inventaris/pembersihan Community wajib dibatasi pada prefix `community/` dan memeriksa referensi Firestore sebelum menghapus object.
- Belum ada kompresi gambar client otomatis dan belum ada pembersihan object yatim terjadwal.

### 20.5 Pelaporan dan moderasi

- Member dapat membuat laporan untuk postingan, komentar, dan balasan komentar.
- Laporan tersimpan di `communityReports` dan dapat ditinjau melalui `/dashboard/community-moderation`.
- Tindakan yang tersedia: hide, restore, resolve tanpa tindakan, dan reopen.
- Hide menggunakan soft-hide/status moderasi; konten tidak langsung dihapus permanen.
- Setiap tindakan moderasi dicatat ke `adminLogs`.
- Akses API moderasi menggunakan `requireAdmin`. Role Moderator Support/Live Chat tidak otomatis mendapatkan akses moderasi komunitas.

### 20.6 Batasan dan pemeriksaan yang masih diperlukan

1. Belum ada rate limiting khusus untuk posting, komentar, follow, report, dan upload media.
2. Belum ada pagination feed/thread dan kontrol edit/hapus mandiri untuk posting/komentar.
3. Belum ada pencarian member atau halaman daftar follower/following.
4. Belum ada DM; enkripsi end-to-end, pelaporan pesan, dan TTL belum dibangun.
5. Belum ada job cleanup untuk metadata arsip atau object R2 yatim.
6. Query agregasi dan kombinasi filter/order Firestore dapat memerlukan composite indexes; kebutuhan index harus dikonfirmasi lewat pengujian.
7. Belum ada hasil build, test otomatis, emulator test, pengujian multi-akun, atau verifikasi produksi untuk rangkaian fitur Community ini.

**Aturan pengembangan:** pertahankan alur autentikasi, pembayaran, reward, gacha, PDF, Live Chat, push notification, dan storage yang sudah ada. Perubahan Community harus dibatasi pada modul terkait, kecuali ada instruksi eksplisit untuk mengubah subsistem lain.
