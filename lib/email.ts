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

const SITE = "https://stronksfi.com.br";

function welcomeHtml() {
  return `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:480px;margin:auto;padding:28px 22px;color:#1A1028">
  <img src="${SITE}/media/logo-192.png" width="64" height="64" alt="StronksFi" style="display:block;border-radius:16px;margin:0 0 16px">
  <h2 style="margin:0 0 10px;font-size:22px">Seu player StronksFi mudou de casa</h2>
  <p style="margin:0 0 14px;line-height:1.6">Oi! Obrigado por ter comprado a PlaylistIA. O player agora fica no nosso site próprio, mais rápido e com músicas novas. O link antigo vai deixar de funcionar.</p>
  <p style="margin:0 0 8px;font-weight:700">Como entrar:</p>
  <ol style="margin:0 0 18px;padding-left:20px;line-height:1.7">
    <li>Acesse <a href="${SITE}/entrar" style="color:#8237F2;font-weight:700">stronksfi.com.br/entrar</a></li>
    <li>Digite este mesmo e-mail (o da sua compra)</li>
    <li>Digite o código de 6 números que chega no seu e-mail</li>
  </ol>
  <p style="margin:0 0 22px"><a href="${SITE}/entrar" style="display:inline-block;background:#8237F2;color:#fff;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:999px">Entrar no player</a></p>
  <p style="margin:0 0 8px;font-weight:700">Dica: deixe como app na tela inicial</p>
  <p style="margin:0 0 6px;line-height:1.6"><b>Android:</b> no Chrome, toque nos três pontinhos ⋮ e em "Instalar e criar atalho".</p>
  <p style="margin:0 0 18px;line-height:1.6"><b>iPhone:</b> no Safari, toque em Compartilhar (quadrado com seta para cima) e em "Adicionar à Tela de Início".</p>
  <p style="font-size:13px;color:#666;margin:0">Seu acesso continua garantido, sem pagar nada a mais.</p></div>`;
}
const WELCOME_TEXT = `Seu player StronksFi mudou de casa. Acesse ${SITE}/entrar, digite o e-mail da sua compra e o código de 6 números que chega no seu e-mail. Dica: no Android, Chrome > ⋮ > Instalar e criar atalho. No iPhone, Safari > Compartilhar > Adicionar à Tela de Início.`;

/** Envia o aviso de mudança para até 100 e-mails numa chamada (lote do Resend). */
export async function sendWelcomeBatch(emails: string[]) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY ausente");
  const from = process.env.EMAIL_FROM || "StronksFi <acesso@stronksfi.com.br>";
  const html = welcomeHtml();
  const r = await fetch("https://api.resend.com/emails/batch", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(emails.map((to) => ({ from, to, subject: "Seu player StronksFi mudou de endereço", html, text: WELCOME_TEXT }))),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}
