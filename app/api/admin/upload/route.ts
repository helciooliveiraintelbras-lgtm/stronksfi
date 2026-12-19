import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { isAdmin } from "@/lib/auth";
import { signedPut } from "@/lib/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac",
  "audio/wav": "wav", "audio/x-wav": "wav", "audio/ogg": "ogg", "audio/flac": "flac",
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
  "video/mp4": "mp4", "application/pdf": "pdf", "application/zip": "zip", "application/x-zip-compressed": "zip",
};

/** { kind: "song" | "cover", contentType } → { key, url } para o navegador enviar direto ao R2. */
export async function POST(req: NextRequest) {
  if (!(await isAdmin(req))) return NextResponse.json({ error: "admin" }, { status: 401 });
  const { kind, contentType } = await req.json().catch(() => ({}));
  const ext = TYPES[String(contentType)];
  if (!ext || (kind !== "song" && kind !== "cover" && kind !== "delivery")) return NextResponse.json({ error: "Tipo de arquivo não aceito." }, { status: 400 });
  if (kind === "delivery" ? !/^(audio\/|video\/mp4|application\/(pdf|zip|x-zip-compressed))/.test(String(contentType)) : (kind === "song") !== String(contentType).startsWith("audio/")) return NextResponse.json({ error: "Tipo não confere." }, { status: 400 });
  const key = `${kind === "song" ? "songs" : kind === "delivery" ? "deliveries" : "covers"}/${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
  return NextResponse.json({ key, url: await signedPut(key, String(contentType)) });
}
