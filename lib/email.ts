/** Envia o código de acesso pelo Resend (https://resend.com). */
export async function sendCode(to: string, code: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY ausente");
  const from = process.env.EMAIL_FROM || "StronksFi <acesso@stronksfi.com.br>";
  const html = `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto;padding:24px;color:#1a0f0a">
    <h2 style="margin:0 0 8px">Seu código do StronksFi</h2>
    <p style="margin:0 0 16px">Use este código para entrar no player. Ele vale por 10 minutos.</p>
    <p style="font-size:34px;font-weight:800;letter-spacing:8px;margin:0 0 16px">${code}</p>
    <p style="font-size:13px;color:#666">Se você não pediu este código, ignore este e-mail.</p></div>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject: `${code} é o seu código do StronksFi`, html, text: `Seu código do StronksFi: ${code} (vale 10 minutos)` }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}
