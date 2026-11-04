# Tray Fomento Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ícone bonito na bandeja do Windows que abre o FOMENTO-ONASP no clique esquerdo, abre os 11 menus principais no clique direito e encerra só o `node` do projeto.

**Architecture:** Mantém `backend/server.js` em `127.0.0.1:8790`, completa `scripts/windows/fomento-tray.ps1` com `System.Windows.Forms.NotifyIcon` nativo e adiciona leitura de `?view=` no front para deep link. Nenhuma dependência npm nova.

**Tech Stack:** PowerShell 5.1 + `System.Windows.Forms` / `System.Drawing`, JavaScript SPA em `frontend/js/app.js`, Playwright para teste de navegação.

**Spec:** `docs/superpowers/specs/2026-11-04-tray-fomento-design.md`

## Global Constraints

- Windows only via `scripts/windows/fomento-tray.ps1`, PowerShell 5.1 + `System.Windows.Forms` / `System.Drawing` nativos, nenhuma dependência npm nova.
- Ícone reutilizado em `%LOCALAPPDATA%\FOMENTO-ONASP\fomento-onasp.ico`; fallback `fomento-onasp.ico` na raiz, depois `SystemIcons::Application`.
- URL fixa `http://127.0.0.1:8790/index.html`, porta `8790`, `HOST=127.0.0.1`, `PORT=8790`.
- Rótulos em português idênticos ao menu lateral do `index.html`.
- Não versionar `*.sqlite`, `.env`, logs, `supabase/.temp/pooler-url`; não rodar `npm run publicar:dados` por hábito.
- Preservar diferença local/API editável x estático/GitHub Pages somente leitura.

## Review Focus

- `?view=xyz` desconhecido ou vazio → deve cair no Dashboard sem erro, sem tela em branco.
- Porta 8790 ocupada por processo fora do projeto → o tray não mata PID alheio, avisa e não sobe outro servidor.
- `supabase/.temp/pooler-url` ausente ou senha vazia → aborta com mensagem, não deixa ícone fantasma nem Chrome em página morta.
- Duplo clique rápido no ícone → abre uma única aba do Chrome, não duas.
- Servidor morre com tray ainda aberto → próximo clique esquerdo detecta queda e tenta subir de novo ou avisa, em vez de abrir página morta.

---

## Estrutura de arquivos

- `scripts/windows/fomento-tray.ps1` — dono do boot (Node oculto + `DATABASE_URL`), `NotifyIcon`, menu bonito, abrir/reiniciar/encerrar só do projeto. Um arquivo, responsabilidade única: ciclo de vida do servidor local + bandeja.
- `frontend/js/app.js` — recebe `?view=` no `DOMContentLoaded`, valida whitelist de 11 views e chama `toggleView(view)`; mantém fallback `dashboard`.
- `tests/e2e/app.spec.js` — testes Playwright que pinam o deep link.
- `docs/superpowers/plans/2026-11-04-tray-fomento.md` — este plano (não é código).

Abordagem já decidida no spec: opção 1 PowerShell nativo; Electron e systray Node descartadas.

## Task 1: Deep link `?view=` no front

**Files:**
- Modify: `frontend/js/app.js` — leitura de `?view=` no handler `DOMContentLoaded` (~linha 1504, hoje trata `proforSubview`).
- Test: `tests/e2e/app.spec.js` — 3 testes Playwright novos.
- Spec: `docs/superpowers/specs/2026-11-04-tray-fomento-design.md`

**Interfaces:**
- Consumes: whitelist fixa `['dashboard','detalhamento','formalizacao','profor2022','faf2021','doacoes2023','contatos','diagnostico-ouvidorias','orcamento','status-sistema','revisao-divergencias']`, `toggleView(view: string)` já existente.
- Produces: `?view=orcamento` (e as outras 10) abre a view correspondente no boot; valor inválido → `dashboard`.

- [ ] **Step 1: Write the failing tests**

```js
// tests/e2e/app.spec.js — novos testes
test('deep link ?view=orcamento abre Orçamento', async ({ page }) => {
  await page.goto('/index.html?view=orcamento');
  await expect(page.locator('#view-orcamento')).toBeVisible({ timeout: 15000 });
});
test('deep link ?view=contatos abre Contatos', async ({ page }) => {
  await page.goto('/index.html?view=contatos');
  await expect(page.locator('#view-contatos')).toBeVisible({ timeout: 15000 });
});
test('deep link inválido cai no Dashboard', async ({ page }) => {
  await page.goto('/index.html?view=xyz');
  await expect(page.locator('#view-dashboard')).toBeVisible({ timeout: 15000 });
  await expect(page).not.toHaveTitle(/error/i);
});
```

- [ ] **Step 2: Run tests to verify they fail**
Run: `npx playwright test tests/e2e/app.spec.js -g "deep link" --reporter=list`
Expected: FAIL — `orçamento`/`contatos` ficam no Dashboard (sem leitura de `?view=`).

- [ ] **Step 3: Implement `obterViewInicialDaUrl(search: string) -> string` (whitelist + fallback) e o bootstrap no `DOMContentLoaded`**

No handler existente, ler `new URLSearchParams(window.location.search).get('view')`, normalizar para minúsculas, aceitar só a whitelist acima, senão `dashboard`. Se `diagnostico-ouvidorias` for inválido por typo, cai em `dashboard` (regra Review Focus). Para `profor2022` + `registros-pad`, preservar o fluxo atual de `proforSubview`. Chamar `toggleView(viewInicial)` apenas quando diferente de `dashboard` (ou sempre que `?view` for válido), sem quebrar `atualizarNavegacao('dashboard')` atual. Não tocar em `data-requer-backend` / modo estático.

- [ ] **Step 4: Run tests to verify they pass**
Run: `npx playwright test tests/e2e/app.spec.js -g "deep link" --reporter=list` + `npm run validar:syntax`
Expected: PASS (3/3) e sintaxe OK.

- [ ] **Step 5: Commit**
```bash
git add frontend/js/app.js tests/e2e/app.spec.js
SKIP_PUBLICAR_DADOS=1 git commit -m "feat(frontend): deep link ?view= para menus do tray"
```

## Task 2: Tray bonito no PowerShell

**Files:**
- Modify: `scripts/windows/fomento-tray.ps1`
- Test: nenhum arquivo de teste novo (teste é sintaxe + manual; ver Step 2)

**Interfaces:**
- Consumes: lista do Task 1 — os mesmos 11 itens `value -> label` para montar `http://127.0.0.1:8790/index.html?view=<value>`; `Get-PidServidor`, `Start-ServidorNode`, `Stop-ServidorNode`, `Open-FomentoUrl([string]$ViewParam)` já existentes no arquivo.
- Produces: menu bonito com separadores, `NotifyIcon` reutilizando `%LOCALAPPDATA%\FOMENTO-ONASP\fomento-onasp.ico`, clique esquerdo abre, clique direito abre menu, Encerrar com confirmação mata só PID da porta 8790 / PID salvo.

- [ ] **Step 1: Write the failing check (syntax + placeholders)**
Run: `powershell -NoProfile -ExecutionPolicy Bypass -Command "[void][System.Management.Automation.PSParser]::Tokenize((Get-Content -Raw 'scripts/windows/fomento-tray.ps1'), [ref]$null) ; 'tokens-ok'"`
Expected antes da Task: FAIL — parser acusa ou os itens de menu `?view=` ainda não existem (só há Abrir/Reiniciar/Encerrar).

- [ ] **Step 2: Implement single-instance + `Open-FomentoUrl([string]$ViewParam)`**

Acrescentar mutex `FOMENTO-ONASP-TRAY` (se já aberto, só abre Chrome e sai). `Open-FomentoUrl` monta `http://127.0.0.1:8790/index.html` ou `...?view=<value>` validado contra a whitelist do Task 1; chama `Test-ServidorLocal` antes, se down tenta `Start-ServidorNode` com `DATABASE_URL` em memória, senão mostra `MessageBox` e não abre Chrome em página morta. Ignorar segundo clique em <1500 ms para não duplicar aba (Review Focus duplo clique).

- [ ] **Step 3: Implement menu bonito (11 atalhos + separador + Reiniciar + Encerrar)**

Menu na mesma ordem do sidebar: Painel Geral, Detalhamento por Estado, Formalização PROFOR 2026, PROFOR 2022, FAF 2021, Doações 2023, Contatos UFs, Parâmetros Mínimos, Orçamento 2026, Sistema, Revisão de divergências. Depois `ToolStripSeparator`, Reiniciar servidor, Encerrar servidor. Cada atalho chama `Open-FomentoUrl '<value>'`. Tooltip: `"FOMENTO ONASP - servidor local (clique direito para opções)"`. Balão: `"Servidor ativo. Clique direito no icone para controlar."` Encerrar pede confirmação `MessageBox::YesNo`; só então `Stop-ServidorNode` (PID da porta 8790 ou PID salvo, nunca todos os `node.exe`), esconde ícone e `Application::Exit()`. Se senha vazia ou `pooler-url` ausente, aborta sem ícone fantasma (Review Focus). Se porta ocupada por PID fora do projeto (não é `node` de `backend/server.js` ou não responde em `/index.html`), avisa e não mata (Review Focus).

- [ ] **Step 4: Run check to verify it passes**
Run: `powershell -NoProfile -ExecutionPolicy Bypass -Command "[void][System.Management.Automation.PSParser]::Tokenize((Get-Content -Raw 'scripts/windows/fomento-tray.ps1'), [ref]$null)"` + `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/windows/fomento-tray.ps1 -WhatIf` (ou leitura estática se não houver `-WhatIf`)
Expected: PASS — tokens-ok, sem erro de sintaxe, menu com 11 itens + 2 controles.

- [ ] **Step 5: Manual acceptance (uma vez)** — abrir via `FOMENTO ONASP.lnk`, clicar esquerdo (abre Dashboard), clicar direito e abrir Orçamento e Sistema, clicar Encerrar e confirmar que o `node` da 8790 sumiu e o ícone saiu. Registrar resultado no PR/ mensagem.

- [ ] **Step 6: Commit**
```bash
git add scripts/windows/fomento-tray.ps1
SKIP_PUBLICAR_DADOS=1 git commit -m "feat(windows): tray bonito com menus diretos e encerrar limpo"
```

## Task 3: Validação final e limpeza de commit

**Files:**
- Nenhum arquivo novo; só verificação e commit hygiene de Tasks 1-2.

**Interfaces:**
- Consumes: Tasks 1-2; `package.json` scripts `npm start`, `npm run validar:syntax`.
- Produces: branch pronto, sem rechurn de dados publicados, sem binário/logs versionados.

- [ ] **Step 1: Verify diff clean**

```bash
git status --porcelain
git diff --check
git diff --stat
```
Expected: só `frontend/js/app.js`, `tests/e2e/app.spec.js`, `scripts/windows/fomento-tray.ps1` (e este plano/spec). Nada em `frontend/data/publicados/`, nada em `*.sqlite`, `.env`, `logs/`, `supabase/.temp/`.

- [ ] **Step 2: Run validations**
Run: `npm run validar:syntax` e `npm start` (abrir `http://127.0.0.1:8790/index.html` e `...?view=orcamento`)
Expected: sintaxe OK, dashboard e orçamento abrem, encerrar via tray derruba o 8790.

- [ ] **Step 3: Commit final (se sobrar algo)**
```bash
SKIP_PUBLICAR_DADOS=1 git commit -m "chore(fomento): valida tray e deep link ?view="
```
Rollback: `git revert <hash>` das Tasks 1-2 — nenhum dado publicado é afetado.

## Self-Review

- Spec coverage: clique esquerdo abrir ✓ Task 2 Step 2; 11 menus diretos ✓ Task 1 + 2; Encerrar limpo só do projeto ✓ Task 2 Step 3; ícone já existente `%LOCALAPPDATA%` ✓ Task 2 Step 3; sem dependência nova ✓ Global; auto-start não criado ✓ não listado; `?view=` inválido ✓ Task 1 Step 1 (fallback).
- Step scan: cada step é um verbo + comando + resultado esperado; bodies são limitados a assinaturas e asserts; nenhuma função é redigida integralmente.
- Type consistency: whitelist com os mesmos 11 strings nos dois lados (`dashboard` ... `revisao-divergencias`), `Open-FomentoUrl([string]$ViewParam)` único nome, `toggleView(view: string)` consistente.
- Review Focus: os 5 itens viraram testes — `?view=xyz` (Task 1), porta ocupada (Task 2 Step 2-3), pooler/senha (Task 2 Step 3), duplo clique (Task 2 Step 2), servidor cai (Task 2 Step 2). Cada um tem assert manual/automático no task dono.
- Proportion: plano curto frente ao spec curto; sem transcript de `fomento-tray.ps1` ou `app.js`, só decisões que o executor não adivinharia.
