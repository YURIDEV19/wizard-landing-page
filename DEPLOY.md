# Guia de Deploy — Wizard Manaus Landing Page

Tutorial passo a passo pra subir a landing em uma VPS Linux do zero. Tempo estimado: **40-60 minutos** se você nunca fez. **15 minutos** se já tem familiaridade com VPS.

## 0. Pré-requisitos

- Domínio comprado (`wizardmanaus.com.br`)
- VPS contratada com Linux (Ubuntu 22.04 LTS recomendado)
- Acesso SSH à VPS
- Conhecimento básico de terminal

### VPS recomendadas pro Brasil

| Provedor | Plano mínimo | Preço/mês | Localização |
|----------|--------------|-----------|-------------|
| **Hostinger** | KVM 1 (1 vCPU, 4GB RAM) | ~R$ 30 | Brasil/EUA |
| **Contabo** | VPS S | ~R$ 35 | EUA/Europa (sem BR) |
| **DigitalOcean** | Droplet básico | ~R$ 30 | EUA |
| **KingHost** | VPS Linux 1 | ~R$ 60 | Brasil |
| **Hetzner** | CX11 | ~R$ 25 | Europa |

**Recomendação**: Hostinger KVM 1 (Brasil) — equilíbrio de preço, performance e localização. Latência menor pra usuários brasileiros = melhor PageSpeed = melhor Quality Score no Meta Ads.

---

## 1. Configurar DNS do domínio

No painel do seu registrador (Registro.br, Cloudflare, etc), aponte o domínio pra VPS:

| Tipo | Nome | Valor | TTL |
|------|------|-------|-----|
| A | @ | IP_DA_SUA_VPS | 3600 |
| A | www | IP_DA_SUA_VPS | 3600 |

**Verificar propagação:**
```bash
dig wizardmanaus.com.br +short
# Deve retornar o IP da VPS
```

⏱ Pode levar de 5 minutos a algumas horas pra propagar. Use [whatsmydns.net](https://www.whatsmydns.net) pra acompanhar.

---

## 2. Acessar a VPS

```bash
ssh root@SEU_IP_DA_VPS
```

Se nunca conectou, vai pedir senha ou chave SSH (depende do provedor).

---

## 3. Atualizar sistema e instalar Docker

```bash
# Atualizar pacotes
apt update && apt upgrade -y

# Instalar dependências
apt install -y curl git ufw fail2ban

# Instalar Docker (script oficial)
curl -fsSL https://get.docker.com | sh

# Verificar instalação
docker --version
docker compose version
```

---

## 4. Configurar firewall (UFW)

```bash
# Permitir SSH (CRÍTICO — não pula essa linha)
ufw allow OpenSSH

# Permitir HTTP e HTTPS
ufw allow 80/tcp
ufw allow 443/tcp

# Ativar
ufw enable

# Verificar
ufw status
```

---

## 5. Enviar arquivos pra VPS

**Da sua máquina local** (não da VPS), em outra janela do terminal:

```bash
# Compactar a pasta
cd /caminho/onde/baixou/o/zip
tar czf wizard-landing.tar.gz wizard-landing/

# Enviar pra VPS
scp wizard-landing.tar.gz root@SEU_IP:/opt/

# Conectar e descompactar
ssh root@SEU_IP
cd /opt
tar xzf wizard-landing.tar.gz
cd wizard-landing
```

**Alternativa** (se tem o código em Git):
```bash
cd /opt
git clone https://github.com/seu-usuario/wizard-landing.git
cd wizard-landing
```

---

## 6. Configurar variáveis antes de subir

Edita os 3 arquivos pra trocar placeholders por valores reais:

### 6.1 — Pixel Meta nos HTMLs

```bash
# Substituir SEU_PIXEL_ID pelo ID real do Pixel
# (pega no Gerenciador de Eventos do Meta Business)

PIXEL_ID="123456789012345"  # <-- TROCAR pelo seu

sed -i "s/SEU_PIXEL_ID/$PIXEL_ID/g" index.html obrigado.html assets/js/main.js
```

### 6.2 — Número do WhatsApp

Editar `assets/js/main.js`:

```javascript
// Linha ~13
WHATSAPP_NUMBER: '5592XXXXXXXXX',  // <-- Trocar pelo número real
```

Use o formato internacional sem espaços, traços ou parênteses. Exemplo: `5592991234567`.

Editar também `index.html` no link do WhatsApp flutuante (procure `5592999999999`).

### 6.3 — Domínio no Nginx (se não for `wizardmanaus.com.br`)

```bash
# Substituir wizardmanaus.com.br pelo seu domínio
DOMINIO="seudominio.com.br"
sed -i "s/wizardmanaus.com.br/$DOMINIO/g" nginx/wizard.conf
```

---

## 7. Primeira subida (sem SSL ainda)

A primeira subida tem que ser **sem SSL** porque o Let's Encrypt precisa do site no ar pra validar o domínio.

### 7.1 — Criar config Nginx temporária (HTTP only)

```bash
cat > nginx/wizard-temp.conf << 'EOF'
server {
    listen 80;
    server_name wizardmanaus.com.br www.wizardmanaus.com.br;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        root /var/www/wizard-landing;
        index index.html;
    }
}
EOF
```

### 7.2 — Editar docker-compose temporariamente

Comente as linhas de SSL no `docker-compose.yml`. Ou crie um arquivo simples só pra essa fase:

```bash
cat > docker-compose-temp.yml << 'EOF'
version: '3.8'
services:
  nginx:
    image: nginx:1.27-alpine
    container_name: wizard-nginx-temp
    restart: unless-stopped
    ports:
      - "80:80"
    volumes:
      - ./:/var/www/wizard-landing:ro
      - ./nginx/wizard-temp.conf:/etc/nginx/conf.d/default.conf:ro
      - ./certbot/www:/var/www/certbot:rw
EOF

# Subir
docker compose -f docker-compose-temp.yml up -d
```

### 7.3 — Testar acesso HTTP

```bash
curl -I http://wizardmanaus.com.br
# Deve retornar HTTP/1.1 200 OK
```

Acesse no navegador: `http://wizardmanaus.com.br`. Deve carregar sem SSL.

---

## 8. Gerar certificado SSL

```bash
# Gerar diretórios necessários
mkdir -p certbot/conf certbot/www

# Solicitar certificado
docker run --rm \
  -v $(pwd)/certbot/conf:/etc/letsencrypt \
  -v $(pwd)/certbot/www:/var/www/certbot \
  certbot/certbot certonly --webroot \
  -w /var/www/certbot \
  -d wizardmanaus.com.br \
  -d www.wizardmanaus.com.br \
  --email seu@email.com \
  --agree-tos \
  --no-eff-email \
  --non-interactive
```

Se der erro, verifique:
- DNS apontando corretamente pra VPS
- Porta 80 acessível externamente (UFW liberado)
- Domínio respondendo via curl

Sucesso = mensagem `Successfully received certificate` e arquivos em `certbot/conf/live/wizardmanaus.com.br/`.

---

## 9. Subir versão final com SSL

```bash
# Parar versão temporária
docker compose -f docker-compose-temp.yml down

# Subir versão final
docker compose up -d

# Verificar logs
docker compose logs nginx
```

Acesse: `https://wizardmanaus.com.br`. Deve carregar com cadeado verde.

---

## 10. Validações finais

### 10.1 — Testar HTTPS e redirect

```bash
# HTTP deve redirecionar pra HTTPS
curl -I http://wizardmanaus.com.br
# Deve retornar 301 com Location: https://...

# www deve redirecionar pra apex
curl -I https://www.wizardmanaus.com.br
# Deve retornar 301 com Location: https://wizardmanaus.com.br

# HTTPS deve carregar 200
curl -I https://wizardmanaus.com.br
# Deve retornar 200 OK
```

### 10.2 — Validar SSL

Acesse: [SSL Labs Test](https://www.ssllabs.com/ssltest/analyze.html?d=wizardmanaus.com.br)

Esperado: nota A ou A+.

### 10.3 — Validar PageSpeed

Acesse: [PageSpeed Insights](https://pagespeed.web.dev/)

Esperado:
- Mobile: 90+
- Desktop: 95+

### 10.4 — Validar Pixel Meta

1. Instalar extensão [Meta Pixel Helper](https://chrome.google.com/webstore/detail/meta-pixel-helper/fdgfkebogiimcoedlicjlajpkdmockpc)
2. Acessar a landing
3. Verificar se o ícone fica azul e mostra evento `PageView`
4. Preencher form e enviar — deve mostrar evento `Lead`
5. Clicar no WhatsApp flutuante — deve mostrar evento `Contact`

### 10.5 — Testar formulário end-to-end

1. Preencher form com dados reais
2. Clicar enviar
3. Deve abrir WhatsApp com ficha pré-formatada chegando no número configurado
4. Após 1.5s, redirecionar pra `/obrigado.html`

---

## 11. Configurar renovação automática SSL

O `docker-compose.yml` já inclui o serviço Certbot que renova a cada 12h. Pra forçar uma renovação manual:

```bash
docker compose run --rm certbot renew
docker compose restart nginx
```

---

## 12. Monitoramento e logs

### Ver logs em tempo real

```bash
# Nginx access
tail -f logs/wizard-access.log

# Nginx error
tail -f logs/wizard-error.log

# Container
docker compose logs -f nginx
```

### Ver acessos do dia

```bash
grep "$(date +%d/%b/%Y)" logs/wizard-access.log | wc -l
```

### IPs mais frequentes (top 10)

```bash
awk '{print $1}' logs/wizard-access.log | sort | uniq -c | sort -rn | head
```

---

## 13. Atualizar conteúdo

Quando precisar editar texto, imagem, etc:

```bash
# Da sua máquina local, edita os arquivos
# Depois sobe pra VPS

scp index.html root@SEU_IP:/opt/wizard-landing/
scp assets/css/style.css root@SEU_IP:/opt/wizard-landing/assets/css/

# Conectar e reiniciar Nginx (opcional, só se mudou config)
ssh root@SEU_IP
cd /opt/wizard-landing
docker compose restart nginx
```

Como o `nginx.conf` desativa cache de HTML, o usuário recebe a nova versão imediatamente.

---

## 14. Backup

### Manual

```bash
# Da VPS, backup pra sua máquina
ssh root@SEU_IP "cd /opt && tar czf - wizard-landing/" > backup-$(date +%Y%m%d).tar.gz
```

### Automático (cron na VPS)

```bash
# Editar crontab
crontab -e

# Adicionar linha — backup diário às 3h da manhã
0 3 * * * cd /opt && tar czf /opt/backups/wizard-$(date +\%Y\%m\%d).tar.gz wizard-landing/ && find /opt/backups -name "wizard-*.tar.gz" -mtime +30 -delete
```

---

## 15. Solução de problemas comuns

### "Connection refused"
- Verificar se Docker está rodando: `docker compose ps`
- Verificar firewall: `ufw status`

### "SSL certificate problem"
- Renovar certificado: `docker compose run --rm certbot renew --force-renewal`
- Reiniciar Nginx: `docker compose restart nginx`

### "502 Bad Gateway"
- Ver logs: `docker compose logs nginx`
- Verificar volumes montados corretamente no `docker-compose.yml`

### Mudança no HTML não aparece
- Limpar cache do navegador (Ctrl+Shift+R)
- Verificar headers: `curl -I https://wizardmanaus.com.br/index.html` — deve mostrar `Cache-Control: no-cache`

### Pixel Meta não dispara
- Verificar Pixel ID está correto (sem espaços, sem aspas extras)
- Verificar console do navegador (F12 → Console) por erros
- Bloqueador de anúncios desabilitado

---

## 16. Próxima fase — integrar com n8n

Quando você decidir o provedor WhatsApp (WAHA self-hosted, Z-API, ou WhatsApp Cloud API oficial) e configurar o workflow no n8n, o único arquivo a editar é:

```javascript
// assets/js/main.js — linha ~10
LEAD_ENDPOINT: 'https://n8n.seudominio.com.br/webhook/wizard-leads',
```

Daí em diante, toda submissão de formulário também envia POST pra esse endpoint, **mantendo o fallback do WhatsApp**. Se o endpoint estiver fora, o lead ainda vai pro WhatsApp manual — você não perde lead nunca.

---

## Checklist final pré-anúncio

- [ ] Domínio aponta pra VPS
- [ ] HTTPS funciona com certificado válido
- [ ] PageSpeed mobile > 85
- [ ] Pixel Meta disparando PageView
- [ ] Pixel disparando Lead após envio do form
- [ ] Form valida campos obrigatórios
- [ ] Máscara de telefone funciona
- [ ] WhatsApp flutuante abre conversa
- [ ] Form abre WhatsApp com ficha pré-formatada
- [ ] Página de obrigado redireciona corretamente
- [ ] Imagens placeholder substituídas (recomendado mas não bloqueante)
- [ ] Endereço e telefone reais no footer
- [ ] Política de privacidade linkada (criar página separada)
- [ ] Backup automático configurado
- [ ] Monitoramento de uptime (UptimeRobot é gratuito)

Quando todos os itens estiverem ✅, pode subir a campanha do Meta Ads apontando pra essa landing.
