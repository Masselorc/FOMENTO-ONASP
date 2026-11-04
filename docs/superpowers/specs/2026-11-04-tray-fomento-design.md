# Desenho curto — Tray icon bonito para o FOMENTO-ONASP (2026-11-04)

## Intenção / por que
Hoje o servidor é `node backend/server.js` na porta `8790`, aberto via atalho `FOMENTO ONASP.lnk` → `scripts/windows/fomento-tray.ps1`. O processo `node.exe` fica escondido no Gerenciador de Tarefas; fechar a janela não encerra o servidor, e não há como controlar/abrir de forma visível. O usuário pediu ícone na bandeja do Windows para abrir e encerrar tudo sem caçar processo.

## Estado atual encontrado
- Atalho da Área de Trabalho `FOMENTO ONASP.lnk` (em `C:\Users\Marcelo-MJ\Desktop`) já aponta para `powershell -File ...\scripts\windows\fomento-tray.ps1` com ícone em `%LOCALAPPDATA%\FOMENTO-ONASP\fomento-onasp.ico`.
- `scripts/windows/fomento-tray.ps1` já existe (sem commit): sobe Node oculto, espera HTTP 200 em `http://127.0.0.1:8790/index.html`, abre Chrome, mostra `NotifyIcon` com menu Abrir / Reiniciar / Encerrar, log em `logs/tray-supabase.log` e `logs/launcher-server.*.log`.
- `backend/server.js` escuta `127.0.0.1:8790` (via `HOST`/`PORT`), banco via `DATABASE_URL` (Supabase pooler, senha pedida em `Read-Host` na primeira vez).
- SPA em `frontend/js/app.js`: `toggleView(viewName)` só por JS, sem roteamento por URL. Menus no `index.html`: dashboard, detalhamento, formalizacao, profor2022, faf2021, doacoes2023, contatos, diagnostico-ouvidorias, orcamento, status-sistema, revisao-divergencias.

## Objetivos
- Clique esquerdo no ícone abre o programa em `http://127.0.0.1:8790/index.html`.
- Clique direito abre menu com atalhos diretos aos menus principais (mesmos rótulos do menu lateral) + Encerrar (fecha tudo e mata só o `node` deste projeto).
- Reutilizar o ícone preto/prata já criado para o atalho, com tooltip/balão limpos, estado claro (subindo x no ar) e menu bem acabado.

## Não-objetivos / anti-metas
- Não criar dependência npm nova, não empacotar Electron/Tauri.
- Não mudar regra de negócio, banco, publicação estática ou modo local/API x estático.
- Não matar `node.exe` alheios (só PID da porta 8790 ou PID guardado do launcher).

## Restrições
- Windows only, PowerShell 5.1 + `System.Windows.Forms`/`System.Drawing` nativos.
- Portuguese labels iguais ao menu lateral para não confundir.
- Deep link precisa de leitura de `?view=` no front para o atalho ir direto à tela; sem isso só abre `index.html`.
- Não versionar `*.sqlite`, `.env`, logs, `supabase/.temp/pooler-url`. Não rodar `npm run publicar:dados` por hábito.

## Abordagens consideradas
1. **PowerShell NotifyIcon nativo (escolhida)** — reaproveita `fomento-tray.ps1`, zero dependência, pequeno e reversível. Custo: montar menu em PowerShell.
2. **Biblioteca Node systray** — mais confortável em JS, mas dependência binária nova e risco de manutenção. Descartada pela regra do projeto.
3. **Electron/Tauri** — app pesado para resolver só tray. Descartada por escopo.

## O que foi decidido
- Seguir opção 1, bonito: ícone convertido do `fomento-onasp.ico` existente (16/32/48px), tooltip “FOMENTO ONASP – servidor local (clique direito para opções)”, balão curto de confirmação, menu com separadores, Encerrar com confirmação.
- Clique esquerdo = abrir (com espera do HTTP 200); clique direito = menu.
- Menu direto: Painel Geral, Detalhamento por Estado, Formalização PROFOR 2026, PROFOR 2022, FAF 2021, Doações 2023, Contatos UFs, Parâmetros Mínimos, Orçamento 2026, Sistema, Revisão de divergências, depois separador + Reiniciar servidor + Encerrar servidor.
- Encerrar: para o `node` pela porta 8790 (ou PID salvo), esconde ícone, sai do loop `Application::Run()`. Reiniciar: para e sobe de novo com mesma `DATABASE_URL` em memória, sem pedir senha de novo na mesma sessão.
- Frente com suporte a `?view=dashboard|detalhamento|formalizacao|profor2022|faf2021|doacoes2023|contatos|diagnostico-ouvidorias|orcamento|status-sistema|revisao-divergencias`, chamado após DOM pronto (read-only, preserva fallback estático).
- Auto-início: não cria tarefa agendada agora; só deixa o `.lnk` da Área de Trabalho/default manual. Se quiser autostart, fica como próxima decisão.

## O que resta ao executor
- Completar `scripts/windows/fomento-tray.ps1` (menu acima, single-instance, kill só do projeto, teste de saúde antes de abrir).
- Pequena leitura de `?view=` em `frontend/js/app.js` + teste manual com cada atalho.
- Validar: `node --check` se houver JS tocado, `npm start` local, abrir cada menu via atalho, Encerrar mata só 8790, `git diff --check`, `SKIP_PUBLICAR_DADOS=1` em commit sem dados.
- Rollback: reverter `fomento-tray.ps1` + trecho `?view=` (ou excluir script novo) — nenhum dado publicado é tocado.
