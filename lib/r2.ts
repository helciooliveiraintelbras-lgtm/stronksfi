import { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

let client: S3Client | null = null;
function s3() {
  if (!client) {
    client = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
      },
    });
  }
  return client;
}
const Bucket = () => process.env.R2_BUCKET || "stronksfi";

/** Link temporário (1 h) para tocar/baixar um arquivo do R2. */
export const signedGet = (key: string) =>
  getSignedUrl(s3(), new GetObjectCommand({ Bucket: Bucket(), Key: key }), { expiresIn: 3600 });

/** Link temporário (15 min) para o admin enviar um arquivo ao R2. */
export const signedPut = (key: string, contentType: string) =>
  getSignedUrl(s3(), new PutObjectCommand({ Bucket: Bucket(), Key: key, ContentType: contentType }), { expiresIn: 900 });

export const removeObject = (key: string) => s3().send(new DeleteObjectCommand({ Bucket: Bucket(), Key: key }));

/** Grava um arquivo pequeno direto do servidor (ex.: foto de um anúncio). */
export const putObject = (key: string, body: Uint8Array, contentType: string) =>
  s3().send(new PutObjectCommand({ Bucket: Bucket(), Key: key, Body: body, ContentType: contentType }));

/** Link temporário (1 h) que baixa o arquivo com o nome dado, em vez de tocar no navegador. */
export const signedDownload = (key: string, filename: string) =>
  getSignedUrl(s3(), new GetObjectCommand({
    Bucket: Bucket(), Key: key,
    ResponseContentDisposition: `attachment; filename="${filename.replace(/[^\w.\- ]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
  }), { expiresIn: 3600 });
