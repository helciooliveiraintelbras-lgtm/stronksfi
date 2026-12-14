# StronksFi

Player de músicas com acesso só para compradores do Kirvano.

- `/` ou `/entrar`: login com o e-mail da compra + código enviado por e-mail (sessão de 30 dias)
- `/player`: o player (músicas vêm do Cloudflare R2, com link temporário só para quem está logado)
- `/admin`: painel com senha: compradores (liberar, bloquear, excluir), avisos do Kirvano e músicas (enviar, ordenar, renomear, excluir)
- `/api/kirvano`: webhook do Kirvano. Compra aprovada libera o e-mail; reembolso e chargeback cortam o acesso. Os outros avisos (carrinho abandonado, Pix gerado/expirado, compra recusada) só ficam registrados e alimentam a aba Desistentes do painel.

Compradores de antes do site (variável `LEGACY_SALES`, dados mascarados do Kirvano) entram sozinhos:
o e-mail precisa bater com a máscara da venda e a pessoa confirma os 4 últimos números do celular da compra.

## Configuração

1. **Neon**: na Vercel, Storage › Create › Neon (cria `DATABASE_URL`). As tabelas são criadas sozinhas no primeiro acesso.
2. **Cloudflare R2**: crie o bucket `stronksfi` e um token de API (R2 › Manage API tokens, permissão *Object Read & Write*).
   Em Settings › CORS policy do bucket, cole:
   ```json
   [{"AllowedOrigins":["https://stronksfi.com.br","https://www.stronksfi.com.br"],"AllowedMethods":["GET","PUT"],"AllowedHeaders":["Content-Type"],"MaxAgeSeconds":3600}]
   ```
3. **Resend**: crie a conta, adicione o domínio `stronksfi.com.br`, coloque no registro.br os registros DNS que o Resend mostrar e crie uma API key.
4. **Variáveis na Vercel** (Settings › Environment Variables): veja `.env.example`.
5. **Domínio**: Vercel › Settings › Domains › `stronksfi.com.br`, e no registro.br use os DNS que a Vercel indicar.
6. **Kirvano**: Integrações › Webhook com a URL `https://stronksfi.com.br/api/kirvano`, o mesmo token de `KIRVANO_WEBHOOK_TOKEN`
   e os eventos *Compra aprovada*, *Reembolso*, *Chargeback*, *Carrinho abandonado*, *Pix gerado*, *Pix expirado* e *Compra recusada*, só para o produto StronksFi.
