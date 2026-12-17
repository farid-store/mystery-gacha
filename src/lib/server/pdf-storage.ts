import "server-only";
import { DeleteObjectCommand, GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

let client: S3Client | null = null;
function config() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) throw new Error("Konfigurasi Cloudflare R2 belum lengkap.");
  return { accountId, accessKeyId, secretAccessKey, bucket };
}
function r2() {
  if (client) return client;
  const c = config();
  client = new S3Client({ region: "auto", endpoint: "https://" + c.accountId + ".r2.cloudflarestorage.com", credentials: { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey } });
  return client;
}
function safeKey(key: string) {
  if (!key || key.startsWith("/") || key.includes("..") || key.includes("\\")) throw new Error("Kunci file tidak valid.");
  return key;
}
export async function putPrivateObject(key: string, bytes: Buffer, contentType: string, metadata: Record<string, string> = {}) {
  const c = config();
  await r2().send(new PutObjectCommand({ Bucket: c.bucket, Key: safeKey(key), Body: bytes, ContentType: contentType, ContentLength: bytes.byteLength, Metadata: metadata }));
}
export async function putPrivatePdf(key: string, bytes: Buffer, metadata: Record<string, string> = {}) {
  return putPrivateObject(key, bytes, "application/pdf", metadata);
}
export async function getPrivateObject(key: string) {
  const c = config();
  return r2().send(new GetObjectCommand({ Bucket: c.bucket, Key: safeKey(key) }));
}
export async function getPrivatePdf(key: string) { return getPrivateObject(key); }
export async function deletePrivatePdf(key: string) {
  const c = config();
  await r2().send(new DeleteObjectCommand({ Bucket: c.bucket, Key: safeKey(key) }));
}

export async function listPrivateObjects(maxKeys = 500) {
  const c = config();
  const result = await r2().send(new ListObjectsV2Command({ Bucket: c.bucket, MaxKeys: Math.min(1000, Math.max(1, maxKeys)) }));
  return {
    truncated: Boolean(result.IsTruncated),
    items: (result.Contents ?? []).map((item) => ({
      key: String(item.Key ?? ""),
      size: Number(item.Size ?? 0),
      lastModified: item.LastModified?.toISOString() ?? "",
      etag: String(item.ETag ?? "").replaceAll('"', ""),
    })).filter((item) => item.key),
  };
}
export async function deletePrivateObject(key: string) {
  const c = config();
  await r2().send(new DeleteObjectCommand({ Bucket: c.bucket, Key: safeKey(key) }));
}
