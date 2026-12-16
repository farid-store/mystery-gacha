# Dokumentasi Teknis — Mystery Gacha & Golden Break Capital

> Dokumentasi ini disusun dari source code repository `farid-store/mystery-gacha` pada branch `main`, serta pemeriksaan terhadap konfigurasi dan modul aplikasi yang tersedia.
>
> **Catatan verifikasi website:** URL produksi `https://golden-break-capital.vercel.app/` tidak berhasil dimuat melalui sarana inspeksi pada saat dokumentasi dibuat. Karena itu, bagian Golden Break Capital di bawah memisahkan hal yang dapat dibuktikan dari source code repository dengan hal yang belum dapat diverifikasi langsung pada tampilan website produksi. Jangan menganggap seluruh tampilan produksi telah diuji.

- Repository: https://github.com/farid-store/mystery-gacha
- Website yang diminta: https://golden-break-capital.vercel.app/
- Branch yang diperiksa: `main`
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

- Browser mendaftarkan `/firebase-messaging-sw.js`.
- Client meminta izin Notification dan mengambil FCM token menggunakan VAPID key.
- Token disimpan melalui endpoint member push-token.
- Admin/cron dapat memicu sinkronisasi atau push.
- Service worker menangani pesan di background.

Pada iOS, implementasi client mensyaratkan web app ditambahkan ke Home Screen sebelum push diaktifkan.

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
