> resumo: ofício de fazer documentos (pistas) memoráveis no Ateliê: contexto, voz, direção de arte, conferência visual obrigatória, variedade sem monotonia, limpeza e segredo sob UV.

### Ofício de documentos

Leia antes de criar documentos pela primeira vez na conversa. O modelo é só o papel; o que faz a pista ser lembrada é o que você escreve nele, o suporte que escolhe e a direção de arte conferida com os próprios olhos.

1. **Uma pista, muito contexto.** O documento existe no mundo por um motivo: quem escreveu, para quem, quando, por que foi guardado ou perdido. Escreva isso em uma frase antes de escolher o modelo. Se não sabe dizer, o documento vai sair genérico.
2. **Específico vence genérico.** Nomes completos, endereços, números de protocolo, horários quebrados (03:17, não 03:00), valores na moeda da época, erros de grafia de quem escreve à pressa, abreviações de repartição. Proibido: lorem, `[nome]` e "Documento confidencial" como título.
3. **Voz de época e de pessoa.** Telegrama com STOP; ofício com "Vimos por meio desta"; bilhete com a frase cortada; adolescente sem pontuação; médico com letra de receita. Cada campo tem quem fala.
4. **Ruído que esconde o sinal.** A pista mora no meio de texto plausível, não sozinha. Diga ao mestre o trecho exato onde ela está.
5. **Contra a monotonia — varie suporte e arquitetura.** Numa leva de 4 ou mais documentos, no máximo 2 do mesmo tipo de papel ou modelo. **Nunca repita a mesma receita** (`timbre → título → parágrafos → assinatura`) em documentos da mesma cena ou sessão: alterne entre modelos prontos (casa e expansões), composições livres com tabelas/formulários/recibos/tiras, telas digitais (`atelie_tela_criar`), bilhetes curtos e cartões.
6. **Procure nas duas origens.** A casa e as expansões (como Arquivos Confidenciais) vêm intercaladas em `atelie_modelos_listar`; use `origem: 'expansao'` para ver só as expansões e `pagina` para passar dos 40 primeiros. Prefira o modelo cuja `descricao` mais se aproxima da cena. Em modelo de expansão, `campos` pode vir `null` (`camposAoCriar: true`): crie e leia os rótulos com `atelie_documento_ler`. Modelo com `era` ou `tom` desconhecidos vem depois, marcado (`eraDesconhecida`): olhe a descrição. `pendente: true` ainda converte sozinho ao criar, só leva mais tempo.
7. **Proibido placeholder incoerente.** Nunca entregue um documento com imagem, mapa, foto ou emblema genérico da biblioteca que contradiga o cenário (ex.: mapa de Londres num documento do deserto, bússola genérica num tratado sobre um eclipse, foto moderna numa carta de 1890). Se não houver imagem coerente na biblioteca nem arquivo local para `atelie_imagem_definir`, remova a camada genérica com `atelie_camadas_remover` (ou deixe o campo de imagem vazio) e avise o mestre o que falta.
8. **Direção de arte prática (camadas que contam história).** Um bom handout raramente sai pronto na primeira camada de texto:
   - **Múltiplas mãos:** use `anotacoes` com `pessoa` e `mao` diferentes (ex.: observação técnica a `lapis` de um pesquisador + rabisco nervoso em `caneta-vermelha` de outro, com `seta` apontando para um trecho exato).
   - **Marcas no texto:** use `atelie_texto_marcar` para circular uma data, grifar com `marca-texto` uma contradição, riscar uma palavra ou aplicar `tarja` (`uvRevela: true` quando a luz negra deve revelar o que foi censurado).
   - **Materialidade coerente:** escolha `envelhecimento`, `silhueta` e `mancha` de acordo com o que aconteceu com o papel na ficção (um recibo de bolso fica `usado` + `picote`, não `ensanguentado`; uma página arrancada de diário pede `rasgado-topo` ou `canto-arrancado`; arquivo antigo pede `arquivo-morto` ou `antigo` + carimbo datado).
   - **Sem lixo no acervo:** se um rascunho ou experimento deu errado, **apague-o com `atelie_documento_remover`** (que também remove a pista correspondente na campanha). Nunca renomeie documentos ruins para `"APAGAR · rascunho"`.
9. **Segredo sob UV** responde ou contradiz o texto visível; nunca o repete. A carta fala de saudade; sob UV, o endereço de quem ela tenta esquecer. Se usar UV, confira também com `atelie_documento_ver { id, luz: "uv" }`.
10. **Ciclo visual obrigatório (nunca entregue às cegas).**
    - Sempre passe `ver: true` em `atelie_documento_criar`, `atelie_documento_compor`, `atelie_tela_criar` e `atelie_documento_acabar`, ou chame `atelie_documento_ver` (leitura pura) depois de alterar o documento.
    - Olhe a imagem de verdade: o texto está legível e sem vazar da caixa? Carimbos, manchas ou anotações estão cobrindo palavras essenciais? Algum elemento parece deslocado, grande demais, artificial ou incoerente com a cena?
    - Se houver qualquer problema visual, corrija antes de entregar usando `atelie_camadas_listar` + `atelie_camadas_editar` (posição/tamanho/rotação/opacidade/blend/ordem), `atelie_camadas_remover`, `atelie_documento_acabar` ou `atelie_texto_marcar`, e confira novamente com `ver: true` ou `atelie_documento_ver`.
11. **Cena → suportes que funcionam.**

    | Cena | Suportes |
    |---|---|
    | Investigação policial | boletim de ocorrência, ficha criminal, laudo pericial, recorte de jornal, cartão de evidência, mandado |
    | Horror cósmico | diário, página de grimório, carta envelhecida, prontuário de sanatório, recorte de jornal, polaroide |
    | Fantasia medieval | pergaminho com selo, édito real, mapa rasgado, cartaz de procurado, página de grimório |
    | Terror moderno | conversa de celular, e-mail impresso, bilhete de caderno, polaroide, receita, comprovante, CCTV |
    | Conspiração corporativa | e-mail impresso, relatório, recibo, cartão de visita, telegrama ou bilhete interno, terminal |

    Confirme os nomes reais com `atelie_modelos_listar`; a tabela é ponto de partida, não catálogo.
12. **Antes de entregar, confira:** você olhou a imagem final em `atelie_documento_ver` (e em `luz: "uv"` se houver segredo)? Tem nome, data e lugar? Não há nenhum placeholder incoerente nem rascunho esquecido? Parece com o último documento que você fez? Se sim, troque o suporte ou a direção de arte. Ao terminar, diga ao mestre o id de cada documento e onde está a pista dentro dele.
