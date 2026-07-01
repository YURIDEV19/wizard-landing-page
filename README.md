# Wizard Manaus — Landing Page

Landing page estática pronta pra deploy em VPS, com Nginx + SSL automático via Let's Encrypt.

## Stack

- **HTML + CSS + JS puros** — sem framework, sem build
- **Nginx** — servidor web
- **Let's Encrypt** — SSL gratuito com renovação automática
- **Docker Compose** — orquestração

## Estrutura

```
wizard-landing/
├── index.html              # Landing principal
├── obrigado.html           # Pós-cadastro
├── assets/
│   ├── css/style.css       # Identidade visual Wizard
│   ├── js/main.js          # Form, validação, tracking
│   └── img/                # Imagens (placeholder)
├── nginx/wizard.conf       # Config Nginx
├── docker-compose.yml      # Stack completa
├── DEPLOY.md               # Guia detalhado de deploy
└── README.md               # Este arquivo
```

## Setup rápido (após VPS pronta)

```bash
# 1. Clonar/copiar arquivos pra VPS
scp -r wizard-landing/ root@SEU_IP:/opt/

# 2. Conectar e rodar
ssh root@SEU_IP
cd /opt/wizard-landing

# 3. Configurar variáveis (ver DEPLOY.md pra detalhes)
# - Trocar SEU_PIXEL_ID em index.html, obrigado.html e assets/js/main.js
# - Trocar wizardmanaus.com.br em nginx/wizard.conf (se outro domínio)
# - Trocar 5592999999999 em assets/js/main.js pelo seu WhatsApp real

# 4. Subir
docker compose up -d

# 5. Gerar SSL (primeira vez)
docker compose run --rm certbot certonly --webroot -w /var/www/certbot -d wizardmanaus.com.br -d www.wizardmanaus.com.br --email contato@wizardmanaus.com.br --agree-tos --no-eff-email

# 6. Reiniciar Nginx pra carregar SSL
docker compose restart nginx
```

## Editar conteúdo

Tudo é HTML puro. Pra editar texto, abre `index.html` no editor, troca, salva, faz upload. Sem build, sem deploy.

## Variáveis pra configurar antes de subir

| Local | Variável | Onde está |
|-------|----------|-----------|
| `index.html` | `SEU_PIXEL_ID` | Aparece 2 vezes no `<head>` |
| `obrigado.html` | `SEU_PIXEL_ID` | Aparece 1 vez no `<head>` |
| `assets/js/main.js` | `PIXEL_ID` | No objeto CONFIG |
| `assets/js/main.js` | `WHATSAPP_NUMBER` | No objeto CONFIG (formato 5592999999999) |
| `assets/js/main.js` | `LEAD_ENDPOINT` | Vazio por padrão. Quando o webhook n8n estiver pronto, preencher aqui |
| `nginx/wizard.conf` | `wizardmanaus.com.br` | 4 ocorrências — todas no domínio |

## Imagens reais a substituir

Procurar por comentários `PLACEHOLDER` no `index.html`:

1. **Hero**: foto vertical de aluno em sala, 800x1000px, máx 200kb → `assets/img/hero-aluno.jpg`
2. **Galeria estrutura**: 4 fotos quadradas 600x600px, máx 150kb cada
   - `assets/img/escola-1.jpg` (fachada)
   - `assets/img/escola-2.jpg` (sala)
   - `assets/img/escola-3.jpg` (recepção)
   - `assets/img/escola-4.jpg` (biblioteca)

Depois de adicionar as imagens, troque os blocos `<div class="hero__photo-placeholder">` e `<div class="location__photo-placeholder">` por `<img src="..." alt="...">` apropriado.

## Testar localmente

```bash
# Opção 1: Python (já instalado em qualquer Linux/Mac)
python3 -m http.server 8000

# Opção 2: Node
npx serve .

# Opção 3: Docker (sem SSL, modo dev)
docker run --rm -p 8080:80 -v $(pwd):/usr/share/nginx/html:ro nginx:alpine
```

Acessar `http://localhost:8000` no navegador.

## Como o lead funciona hoje

1. Usuário preenche o formulário
2. JS valida os campos
3. **Se LEAD_ENDPOINT estiver configurado**: envia POST com JSON pro endpoint
4. **Independente de sucesso ou falha**: abre WhatsApp do Yuri com ficha pré-formatada
5. Após 1.5s redireciona pra `/obrigado.html`
6. Pixel Meta dispara evento `Lead`

**Por padrão** (sem endpoint), o lead vai direto pro WhatsApp do Yuri. **Quando o n8n estiver pronto**, basta preencher `LEAD_ENDPOINT` no `main.js` e o lead também é enviado pro backend pra automação.

## Performance esperada

- PageSpeed mobile: 90+
- PageSpeed desktop: 95+
- First Contentful Paint: < 1.5s
- Time to Interactive: < 2.5s
- Total page weight: < 100kb (sem imagens reais)

## Segurança

- HTTPS obrigatório
- HSTS habilitado
- CSP restritiva (apenas Meta Pixel e Google Fonts)
- Headers anti-XSS e anti-clickjacking
- Honeypot anti-spam no formulário
- Sem cookies além do consentimento LGPD

## Próximos passos sugeridos

1. Subir a landing como está (lead vai direto pro WhatsApp do Yuri)
2. Testar fluxo completo com lead real (você mesmo)
3. Configurar webhook do n8n quando decidir provedor WhatsApp (WAHA, Z-API, etc)
4. Substituir imagens placeholder por fotos reais da escola
5. Refinar copy com base nas conversões reais

## Suporte

Documentação completa de deploy em `DEPLOY.md`.
