# WhatsApp Chat Parser

Visualizador de conversas do WhatsApp com interface inspirada no app original. Importe exports `.zip` do WhatsApp e navegue por mensagens, mídias, áudios e vídeos diretamente no navegador.

## Features

- **Import de ZIPs** — Upload de arquivos `.zip` exportados pelo WhatsApp (suporta múltiplos simultâneos)
- **Merge inteligente** — Detecta chats duplicados e oferece merge de mensagens novas
- **Chat viewer** — Interface estilo WhatsApp com bolhas, tails, timestamps e avatares coloridos
- **Busca** — Pesquisa de texto dentro das conversas com highlight e navegação entre resultados
- **Mídia** — Exibição inline de imagens, áudios e vídeos com players customizados
- **Painel de mídia** — Grid de todas as fotos, vídeos, áudios e documentos do chat
- **Favoritos** — Marque mensagens com estrela e acesse o painel de favoritos
- **Navegação temporal** — Timeline por ano/mês e filtro por período de datas
- **Virtualização** — Scroll eficiente com carregamento paginado de mensagens
- **Responsivo** — Funciona em desktop e mobile com sidebar colapsável

## Tech Stack

| Camada | Tecnologia |
|--------|------------|
| Frontend | React 19, TypeScript, Vite 7 |
| Backend | Express 4, TypeScript, tsx |
| Banco | SQLite via better-sqlite3 |
| ZIP | unzipper |
| Upload | multer |

## Pré-requisitos

- Node.js v22.22+
- npm

## Setup

```bash
# Instalar dependências (root, client e server)
npm install
cd client && npm install && cd ..
cd server && npm install && cd ..

# Iniciar em modo desenvolvimento (server + client)
npm run dev
```

O client roda em `http://localhost:5173` e o server API em `http://localhost:3001`.

## Build de produção

```bash
# Build do client
npm run build

# Iniciar server (serve o client buildado + API)
npm start
```

## Deploy em Alpine LXC (produção)

Fluxo esperado: `git clone` dentro do container, executar script, e o app já fica rodando via OpenRC.

```bash
git clone <URL_DO_REPO>
cd whatsapp-chat-parser
chmod +x scripts/deploy-alpine-lxc.sh
sudo ./scripts/deploy-alpine-lxc.sh
```

Com porta customizada:

```bash
PORT=8080 sudo ./scripts/deploy-alpine-lxc.sh
```

Comandos úteis de operação:

```bash
rc-service whatsapp-chat-parser status
rc-service whatsapp-chat-parser restart
tail -f /var/log/whatsapp-chat-parser.log /var/log/whatsapp-chat-parser.err
```

## Estrutura do projeto

```
├── client/                  # Frontend React + Vite
│   └── src/
│       ├── api/             # Cliente HTTP para a API
│       ├── components/
│       │   ├── Chat/        # ChatView, MessageBubble, MessageList, DateSeparator
│       │   │                  MediaPanel, StarredPanel, TimeNavigatorPanel
│       │   ├── Media/       # AudioPlayerCustom, VideoPlayerCustom, MediaRenderers
│       │   └── Sidebar/     # Sidebar, ChatList, UploadPanel
│       ├── hooks/           # useChats, useMessages
│       └── styles/          # global.css
├── server/                  # Backend Express + SQLite
│   └── src/
│       ├── db/              # Conexão e schema SQLite
│       ├── routes/          # upload, chats, messages, media
│       ├── services/        # parser, zip-processor, media-store
│       ├── types/           # Tipos compartilhados
│       └── utils/           # text-encoding
└── package.json             # Workspace scripts (dev, build, start)
```

## Como usar

1. Abra o app no navegador
2. (Opcional) Digite seu nome no campo "Seu nome no chat" para alinhar suas mensagens à direita
3. Arraste ou selecione um ou mais arquivos `.zip` exportados do WhatsApp
4. Clique em "Importar N Chats" para processar
5. Navegue pelas conversas na sidebar

## API Endpoints

| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/upload/check` | Upload do ZIP, parse e verificação de duplicata |
| POST | `/api/upload` | Confirma importação (com ou sem merge) |
| DELETE | `/api/upload/check/:token` | Cancela upload pendente |
| GET | `/api/chats` | Lista todos os chats |
| PATCH | `/api/chats/:id` | Atualiza chat (pin, nome) |
| DELETE | `/api/chats/:id` | Remove chat e suas mensagens |
| GET | `/api/chats/:id/messages` | Mensagens paginadas com busca |
| PATCH | `/api/chats/:chatId/messages/:id/star` | Alterna favorito de mensagem |
| GET | `/api/chats/:id/starred` | Lista mensagens favoritas |
| GET | `/api/chats/:id/media` | Lista mídia do chat |
| GET | `/api/chats/:id/timeline` | Dados da timeline (meses/anos) |
| GET | `/api/media/:id` | Serve arquivo de mídia |

## Licença

Uso pessoal.
