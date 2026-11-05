# FAF 2021 — aplicativo APEX 26.2 em APEXlang

Pacote para importação no App Builder (arrastar `faf-2021.zip`).

- Árvore APEXlang: `app/`
- Pacote de importação: `faf-2021.zip` (conteúdo da árvore na raiz do ZIP)
- Script de banco: `01_faf2021_schema_dados.sql` (schema + 148 itens reais)
- CSV de conferência: `faf2021_conferencia.csv`
- Validação: `apex validate -input app` (SQLcl 26.3, APEXlang 26.2.0+3479)

## Atenção ao script de banco

`01_faf2021_schema_dados.sql` contém `DROP TABLE` para `FAF_2021_ITENS` e
`HISTORICO_ALTERACOES`. **Não execute esse script no banco existente:** ele
apagaria as tabelas e seus dados. A instalação inicial em outro ambiente exige
revisão e autorização específicas. Quando as tabelas já existem no esquema de
parsing, a importação do aplicativo não exige reexecutar esse script.


## Páginas

| Página | Nome | Alias | Observação |
|---|---|---|---|
| 1 | Itens FAF 2021 | ITENS | Painel em conteúdo dinâmico e JavaScript, com indicadores, filtros e ações por item |
| 2 | Editar Item | EDITAR | Diálogo modal: campos, histórico e processos |

Páginas 0 (global) e 9999 (login) vêm do esqueleto gerado pelo SQLcl e são de infraestrutura.

## Decisões de implementação

1. **Finais de linha LF.** O parser do APEXlang desta versão do SQLcl rejeita CRLF
   (`token recognition error at: '\r\n'`). Os exemplos oficiais em
   `...\apexlang-example-applications\assets\` estão em CRLF e por isso falham aqui.
   Não converter estes arquivos para CRLF.
2. **Itens displayOnly sem form region.** O APEXlang não tem opção "valor = session state".
   Cada displayOnly usa `source { type: expression, plsqlExpression: :P2_<item> }` para
   preservar o valor carregado pelo processo `Carregar item`.
3. **Processo `Carregar item` (before header)** tem condição
   `requestIsNotContainedInValue: SALVAR`, para não sobrescrever os valores digitados
   quando a página é submetida.
4. **`advanced.executionMappingIdentifier` único por processo.** Sem ele, o validador
   acusa `DUPLICATED_COMPONENT`.
5. **Slots do tema universal 26.x:** página normal usa `body`; região de página normal usa
   `body`; página modal usa `contentBody`, `dialogFooter`; item dentro de região usa `regionBody`.
6. Foram removidos do esqueleto o grupo de páginas, o build option e o esquema de
   autorização (`return true`) não utilizados, para o app importado não carregar
   componentes mortos nem autorização que sempre passa.

## Regenerar / revalidar

```powershell
echo "apex validate -input `"<repo>\apex\faf-2021\app`"
exit" | & "C:\Users\Marcelo-MJ\sqlcl\bin\sql.exe" /nolog
```

O comando `apex validate` funciona offline: não exige conexão com banco.
O SQLcl pode retornar código 0 mesmo quando imprime erros; confirme também a
mensagem `Validação bem-sucedida.`. A cópia de trabalho 200770 compartilha as
tabelas com o aplicativo principal 210042: testes de gravação devem preservar
e restaurar os dados e não constituem um banco isolado.
