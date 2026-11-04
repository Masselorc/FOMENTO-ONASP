# Remanejamento removido Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remover dividir/alocar e cadastrar novo processo com valor previsto direto contra o crédito de 6.100.000.

**Architecture:** Conversão idempotente de vinculados para autônomos no boot; rotas de remanejo retornam 410; novos processos aceitam previsto com trava; frontend sem filhos/movimentações na conta.

**Tech Stack:** Node, Postgres/Supabase via backend/services, frontend/js/app.js.

**Spec:** docs/superpowers/specs/2026-11-04-remanejamento-removido-design.md

## Global Constraints
- Nao rodar `npm run publicar:dados` sem ordem expressa.
- Nao apagar historico_alteracoes ou orcamento_2026_movimentacoes.

## Review Focus
- Cadastro sem previsto deve falhar, nao salvar zero.
- Cadastro que estoura o credito deve bloquear.
- Conversao nao pode reverter edicao de estimado ja corrigida.
- Filho convertido nao pode duplicar previsto do pai no total oficial sem criterio.
- Rota antiga nao pode criar vinculo/movimentacao.

---
### Task 1: Backend converter e cadastrar com previsto

**Files:**
- Modify: `backend/services/orcamento-2026-service.js`
- Modify: `backend/server.js`
- Test: `tests/services/auditoria-logs-operacionais.test.js`

**Interfaces:**
- Consumes: `inicializarOrcamento2026()`, `validarNovos(novos)`, `salvarOrcamento2026()`
- Produces: `converterVinculadosAutonomos()` interna, `validarNovos` com `valor_previsto`/`valorPrevisto`, trava `saldoDisponivel`

- [ ] **Step 1: Write failing test** – novo com `valor_previsto:55000` compoe true; listar converte VINCULADO para PRINCIPAL.
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement minimal backend change**
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**

### Task 2: Frontend sem dividir/alocar e com previsto no novo

**Files:**
- Modify: `frontend/js/app.js`
- Test: `tests/services/remanejamento-removido.test.js`

**Interfaces:**
- Consumes: payload de `listarOrcamento2026()` (itens principais)
- Produces: sem botoes dividir/alocar; novo envia `valor_previsto`; saldo sem filhos/moviments

- [ ] **Step 1: Write failing test** – app.js sem `DividirRecurso`/`AlocarSaldo`
- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement minimal frontend change**
- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit**
