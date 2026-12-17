# PDF Module — Golden Break Capital

## Status
PDF Module implementation is isolated to PDF-specific routes, pages, helpers, and the small integrations required for navigation and the existing Review Bukti queue. Existing challenge, VIP Indicator, IB/Partner, gacha, reward, and push flows must remain unchanged.

## Access policy
- **Starter:** the member's effective level must be VIP (expiry is evaluated by `effectiveLevel`) AND the same UID must have at least one `ibSubmissions` record with `status: "approved"`. A VIP level by itself is insufficient.
- **Advance:** a manual payment review must approve the member's record in `pdfAdvancePayments`; approval creates/updates `pdfEntitlements/{uid}`.
- Advance access also unlocks Starter documents.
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
2. Enter QRIS MID, merchant name, city, and postal code. These values are stored in Firestore server-side and are only returned by the admin settings endpoint to an authenticated admin.
3. Upload Starter or Advance PDFs (PDF only, max 20 MB).
4. Review documents in the same admin page.

The Advance QRIS payload uses the same fixed EMV field structure and CRC16 algorithm as `buildQRIS()` in `farid-store/premium-app/index.html`. The amount is read from Firestore configuration on the server; the browser cannot set the payable amount.

## Member flow
- Open `/pdf-module`.
- The API returns only documents the current UID can access.
- Advance checkout displays the server-generated QRIS, accepts JPG/PNG/WEBP/PDF proof up to 5 MB, and submits a pending payment.
- Admin review is integrated into Dashboard → Review Bukti as `PDF Module · Advance`.
- Approval grants entitlement; rejection records the reason and sends a notification.
- Reader/download responses are authenticated, private, non-cacheable, and watermarked.

## Firestore collections
- `pdfSettings/checkout`: Advance price and QRIS merchant configuration.
- `pdfDocuments/{id}`: metadata, tier, R2 storage key, page count, active flag.
- `pdfAdvanceCheckouts/{uid}`: server-generated price snapshot and 30-minute checkout expiry.
- `pdfAdvancePayments/{id}`: user, server-snapshotted amount, private proof key/type, review state.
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
5. Test with: non-VIP, VIP without approved IB record, VIP with approved IB record, Advance pending, Advance approved, and Advance rejected accounts.
