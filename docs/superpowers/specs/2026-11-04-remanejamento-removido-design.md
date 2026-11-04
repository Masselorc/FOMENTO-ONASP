# Remanejamento removido — desenho curto

**Intento:** tirar pai/filho e remanejo do Orçamento 2026. Cadastro novo é direto com valor previsto que abate do crédito total de R$ 6.100.000.

**Objetivos:** sem botões Dividir/Alocar; processo novo salva como principal compondo o orçamento; vinculados existentes viram autônomos.

**Não objetivos:** apagar histórico/movimentações; mudar empenho/executado; republicar JSONs sem ordem expressa.

**Abordagens:** (1) corte limpo com conversão e rotas 410 — escolhida; (2) só esconder botões — descartada, mantém regra dupla.

**Como:** em `inicializar`, converter `VINCULADO` ativos para `PRINCIPAL` compondo; bloco de rotas `vinculados/criar` e `saldos/alocar` retorna `410 Gone`; `validarNovos` aceita `valor_previsto` e salva `compoe=true` com trava de crédito (frentes ou 6.100.000); frontend remove modais/botões e filhos dentro do pai, cálculo de saldo passa a ser previsto-empenhado-executado.

**Riscos:** reservado sobe ao converter F01 (R$ 14.416) — saldo livre cai para ~R$ 331 mil, ainda positivo. Sem crédito, bloqueia.
