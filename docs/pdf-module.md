# PDF Module — Foundation

## Architecture
- Cloud Firestore stores catalog metadata, access entitlements, orders, review state, and audit records.
- Cloudflare R2 stores original PDF objects in a private bucket. Never configure a public bucket or expose R2 credentials to the browser.
- Server routes authenticate Firebase ID tokens and check entitlement before reading PDF bytes.
- `stampPdfForMember` applies a permanent, repeated per-page watermark before delivery.

## Environment
Configure these server-only Vercel environment variables:
- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`

Do not set an R2 public domain. The application should stream objects through authenticated server routes rather than return public or long-lived object URLs.

## R2 bucket setup
Create a private Standard storage bucket in Cloudflare R2. Create an API token scoped only to Object Read & Write for that bucket. Put the credentials in Vercel Project Settings → Environment Variables. Never commit real credentials.

## Current scope
This foundation adds server-only storage and watermark helpers. It does not yet expose upload, reader, checkout, or review endpoints. Those are added in subsequent stages after this foundation is built and verified.

## Access policy to implement
- Starter: member must have an active VIP level and at least one approved `ibSubmissions` record.
- Advance: a manually approved PDF Advance payment entitlement.
- Payment amount must be loaded from admin-controlled Firestore configuration, never trusted from the browser.
- Payment proof review is integrated into the existing Dashboard → Review Bukti queue; existing challenge and VIP Indicator review logic must remain intact.
