# PDF Module — Golden Break Capital

## Status
PDF Module implementation is isolated to PDF-specific routes, pages, helpers, and the small integrations required for navigation and the existing Review Bukti queue. Existing challenge, VIP Indicator, IB/Partner, gacha, reward, and push flows must remain unchanged.

## Access policy
- **Starter:** active VIP is required. The member must click a partner link while logged in, submit IB verification for that exact same partner, and receive admin approval. This is classified as `partner_verification` and may also grant the partner membership level; it is not a VIP Indicator request.
- **Advance:** active VIP is required to open checkout, submit payment proof, and receive admin approval. Each payment request has a unique `requestId` and `featureType: pdf_advance`. Access remains usable only while VIP is active.
- Approved Advance also unlocks Starter documents, but never bypasses active VIP.
- A submission, payment proof, or VIP status alone never activates PDF access.
- Document tier values are `starter` and `advance`.

## Storage and anti-leak controls
- PDF originals and payment proofs are stored in a private Cloudflare R2 bucket.
- Never enable R2 public access or configure a public bucket domain.
- Browser clients never receive R2 credentials, object keys, or public/signed object URLs.
- Authenticated API routes stream files only after checking the user's entitlement.
- Each page is stamped server-side with `NOT FOR REDISTRIBUTION`, account email/UID, and issue date.
- Advance documents support downloading only the stamped output. Starter has reader access only.
- Screenshots, screen recording, and photographing a screen cannot be technically prevented; watermarking is deterrence and traceability, not absolute DRM.

## Environment variables
Set these in the Vercel project connected to `farid-store/mystery-gacha`:
- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME` (expected: `golden-break-pdf`)

Do not set `R2_PUBLIC_BASE_URL`. Keep the R2 bucket private. Scope the Cloudflare Account API token to Object Read & Write for this bucket only.

## Admin setup
Open Dashboard Admin → PDF Module:
1. Set the Advance price (default Rp100,000).
2. The QRIS Statis field is prefilled with the Farid Store static QRIS payload by default. You can replace it with another valid static QRIS payload at any time; custom values are stored server-side in Firestore and returned only to authenticated admins.
3. Upload Starter or Advance PDFs (PDF only, max 20 MB). Existing documents can be edited: change title, description, tier, replace the private PDF file, or soft-delete the document from the same dashboard page.
4. Review documents in the same admin page.

The Advance QRIS is generated from the merchant-provided static EMV payload. The server validates its CRC, changes the point-of-initiation method from static (`11`) to dynamic (`12`), inserts the server-snapshotted amount in tag `54`, and recalculates CRC16. Merchant and routing fields are preserved; the browser cannot set the payable amount.

## Member flow
- Open `/pdf-module`; browse all published Starter and Advance materials, including locked items. The Starter lock card links directly to `/member#verifikasi` for partner verification.
- The API returns all active document metadata with a per-item `accessible` flag; inaccessible content is visible in the catalog as locked, but file streaming remains protected by server-side entitlement checks.
- Advance checkout displays the server-generated QRIS, accepts JPG/PNG/WEBP/PDF proof up to 5 MB, and submits a pending payment.
- Admin review is integrated into Dashboard → Review Bukti as `PDF Module · Advance`. Review cards show the request feature type and unique Request ID. VIP Indicator uses `featureType: vip_indicator` and receives a fresh request ID on each submission; its approval only grants the TradingView invite-only script, not PDF access.
- Approval grants entitlement only if the member is still VIP at review time; rejection records the reason and sends a notification.
- IB review shows reported broker deposit and trading volume, or funded-account details supplied for a Prop Firm. Admin must independently verify these details through the partner portal before approval.
- Reader/download responses are authenticated, private, non-cacheable, and watermarked.

## Firestore collections
- `pdfSettings/checkout`: Advance price and QRIS merchant configuration.
- `pdfDocuments/{id}`: metadata, tier, R2 storage key, page count, active flag.
- `pdfAdvanceCheckouts/{uid}`: server-generated price snapshot and 30-minute checkout expiry.
- `pdfAdvancePayments/{id}`: user, server-snapshotted amount, private proof key/type, review state, unique `requestId`, and `featureType: pdf_advance`.
- `vipIndicatorRequests/{uid}`: current VIP Indicator request state plus a fresh unique `requestId` and `featureType: vip_indicator` for each submission.
- `ibSubmissions/{id}`: unique `requestId` and `featureType: partner_verification`; same-partner click snapshot remains mandatory.
- `pdfPaymentLocks/{uid}`: transaction lock preventing multiple pending payment proofs for one user.
- `pdfEntitlements/{uid}`: approved Advance entitlement.
- `pdfAccessLogs/{id}`: read/download audit events.
- `adminLogs` and `notifications`: audit and user-facing review result.

## API routes
- Admin: `GET/POST/DELETE /api/admin/pdf/documents`
- Admin: `GET/POST /api/admin/pdf/settings`
- Admin proof: `GET /api/admin/pdf/payments/{id}/proof`
- Member catalog: `GET /api/member/pdf`
- Member checkout/proof: `GET/POST /api/member/pdf/advance`
- Member stream: `GET /api/member/pdf/{id}` (Advance download via `?download=1`)
- Existing `/api/admin/submissions` adds a separate `pdf_advance` source; challenge and VIP Indicator branches remain in place.

## Deployment checklist
1. Confirm R2 environment variables are saved in Vercel for Production, Preview, and Development.
2. Confirm the bucket remains private and token is scoped to the single bucket.
3. Run the production build and inspect any errors before updating `main`.
4. Deploy once after the complete PDF Module changes are ready.
5. Test non-VIP; VIP without partner click; VIP clicking partner A then submitting partner B; matching partner click with pending/rejected/approved IB review; broker deposit/volume display; Advance pending/approved/rejected; and VIP expiry after Advance approval.
6. Existing approved IB submissions created before partner-click snapshots do not automatically grant Starter; review/re-submit legacy cases if access is required.
