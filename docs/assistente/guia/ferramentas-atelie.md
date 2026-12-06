> resumo: ajuda completa das ferramentas Ateliê (descrição longa, parâmetros, valores aceitos e exemplos), uma seção por ferramenta.

# Ferramentas do Ateliê

O texto abaixo saiu das descrições do catálogo para o catálogo ficar enxuto. Consulte a seção da ferramenta antes de usá-la pela primeira vez.

## atelie_modelos_listar

Lista os modelos de documento do Ateliê (cartas, bilhetes, jornais, laudos, fichas…) com `id`, `nome`, `categoria`, `era`, `tom`, `origem`, `descricao`, `pendente`, `frenteVerso` e `campos` (os rótulos para `atelie_documento_criar`). Devolve 40 por página; `total`, `paginas` e `porOrigem` resumem o conjunto (casa e expansões vêm intercaladas). Em modelos de expansão, `campos` pode vir `null` (`camposAoCriar: true`): crie e leia os rótulos com `atelie_documento_ler`.

Parâmetros:

- `busca`: texto livre (nome, categoria, campos, tags, época, tom), sem diferenciar maiúsculas e acentos.
- `categoria`: nome da categoria (ex.: `"Cartas e bilhetes"`, `"Imprensa"`).
- `era`: `medieval` (Medieval), `1890` (Anos 1890), `1920` (Anos 1920), `1950` (Anos 1950), `1980` (Anos 1980), `hoje` (Hoje).
- `tom`: `investigação` (Investigação), `horror` (Horror), `fantasia` (Fantasia), `cotidiano` (Cotidiano), `sci-fi` (Ficção científica).
- `origem`: `"casa"`, `"expansao"` (todas as expansões) ou o id de uma expansão específica.
- `semPendentes`: omite modelos ainda não convertidos (padrão `false`).
- `pagina`: página dos resultados (padrão `1`). Modelos sem `era`/`tom` aparecem depois dos que batem, marcados com `eraDesconhecida` / `tomDesconhecido`.

Exemplo:
```json
{ "busca": "laudo", "era": "1980", "tom": "investigação" }
```

## atelie_documento_criar

Cria um documento (pista) a partir de um modelo do Ateliê: preenche os campos, aplica opcionalmente `acabamento`, `anotacoes` à mão e `textoUV`, arquiva (publicando para o Atlas e o Tabletop) e registra a pista na campanha ativa da Mesa. Campos inexistentes no modelo voltam em `ignorados`.

Parâmetros:

- `modelo` (obrigatório): id ou nome do modelo (de `atelie_modelos_listar`).
- `nome` (obrigatório): nome do documento (ex.: `"Laudo Necroscópico · Caso 44-B"`).
- `campos`: `{ "<rótulo>": "texto" }`. Os rótulos vêm de `atelie_modelos_listar` ou `atelie_documento_ler`.
- `textoUV`: texto escondido, visível só sob luz UV.
- `categoria`, `tags`: metadados organizacionais.
- `variar`: sorteia manchas, carimbos e ângulos sutis do modelo (padrão `true`).
- `acabamento`: `{ papel?, idade?, envelhecimento?, intensidade?, silhueta?, semente? }` (veja valores em `atelie_documento_acabar`).
- `anotacoes`: lista de até 20 anotações à mão `{ texto, onde?, mao?, pessoa?, seta?, inclinacao?, tamanho?, cor? }` (veja valores em `atelie_documento_acabar`).
- `ver`: `true` devolve também a imagem renderizada do documento pronto para conferência visual imediata.

Exemplo:
```json
{
  "modelo": "casa-tpl-carta",
  "nome": "Carta de Clarice · 14/08",
  "campos": { "Data": "14 de agosto de 1987", "Corpo": "Não volte ao galpão depois das 23h15." },
  "acabamento": { "envelhecimento": "antigo", "silhueta": "rasgado-topo" },
  "anotacoes": [{ "texto": "ela mentiu sobre a hora!", "mao": "caneta-vermelha", "seta": "23h15" }],
  "ver": true
}
```

## atelie_documento_compor

Monta um documento do zero, sem modelo, empilhando blocos editoriais sobre um papel da casa. A folha cresce ou a letra encolhe automaticamente para caber sem cortar texto. Use quando nenhum modelo de `atelie_modelos_listar` atender à cena — e evite repetir a mesma sequência de blocos em vários documentos.

Parâmetros:

- `nome` (obrigatório): nome do documento.
- `blocos` (obrigatório): lista de 1 a 40 blocos.
- `formato`: `A4` (padrão), `carta`, `bilhete`, `cartao`, `recibo`, `quadrado`, `tira`.
- `papel`: papel da casa (`oficio-branco`, `oficio-creme`, `papel-jornal`, `kraft`, `pergaminho`, `carta-pautada`, `caderno`, `quadriculado`, `milimetrado`, `almaco`, `telegrama`, `cartolina`, `papel-de-seda`, `papel-fotografico`, `papel-maquina`, `papel-carbono`, `planta-azul`, `papel-de-arroz`, `papelao`, `papel-de-fax`, `formulario-continuo`, `almaco-de-prova`, `papel-de-embrulho`, `papel-timbrado-bancario`, `papel-de-recibo`).
- `idade`: `novo`, `usado` (padrão), `antigo`.
- `fonte`: `maquina` (padrão), `maquina-antiga`, `mono`, `manuscrita`, `caligrafia`, `impressa-antiga`, `jornal`, `serifada`, `gotica`, `estencil`, `cartaz`, `tela`, `moderna`, `codigo-de-barras`.
- `tinta`: cor padrão do texto em `#rrggbb`.
- `categoria`, `tags`, `textoUV`, `acabamento`, `anotacoes`, `ver`: mesmos parâmetros de `atelie_documento_criar`.

### Tipos de bloco (`blocos[].tipo`)

- `timbre`: `{ tipo: "timbre", texto, subtitulo?, emblema?, fonte?, cor? }` (`emblema` é um id de `atelie_elementos_listar`).
- `titulo`: `{ tipo: "titulo", texto, fonte?, tamanho?: "pequeno"|"medio"|"grande", alinhamento?: "esquerda"|"centro"|"direita", cor? }`.
- `paragrafos`: `{ tipo: "paragrafos", texto? | textos?: string[], campo?, fonte?, tamanho?, alinhamento?, cor? }`.
- `formulario`: `{ tipo: "formulario", pares: [{ rotulo, valor }], colunas?: 1|2, fonte?, cor? }`.
- `tabela`: `{ tipo: "tabela", colunas: [{ titulo, largura?, alinhar? }], linhas: string[][], total?, fonte?, cor? }`.
- `assinatura`: `{ tipo: "assinatura", nome, cargo?, data?, assinado?, fonte?, cor? }`.
- `foto` / `ilustracao`: `{ tipo: "foto"|"ilustracao", imagem?: "<id da biblioteca>", legenda?, largura?: "pequeno"|"medio"|"grande"|"total", alinhamento? }`. Nunca use uma imagem genérica incoerente com a cena — se não houver imagem adequada, omita `imagem` e use `atelie_imagem_definir` depois ou dispense o bloco.
- `separador`: `{ tipo: "separador", estilo?: "linha"|"dupla"|"pontilhada"|"ornamento"|"espaco", texto? }`.
- `rodape-codigo`: `{ tipo: "rodape-codigo", texto?, codigo? }` (`codigo` sai em código de barras).

Exemplo:
```json
{
  "nome": "Recibo · Depósito 19",
  "formato": "recibo",
  "papel": "papel-de-recibo",
  "fonte": "maquina-antiga",
  "blocos": [
    { "tipo": "timbre", "texto": "ARMAZÉM PORTO VELHO", "subtitulo": "Cais 4 · Docas Sul" },
    { "tipo": "formulario", "colunas": 2, "pares": [{ "rotulo": "Data", "valor": "03/11/1994" }, { "rotulo": "Box", "valor": "19-B" }] },
    { "tipo": "tabela", "colunas": [{ "titulo": "Volume" }, { "titulo": "Peso" }], "linhas": [["Caixa lacrada (chumbo)", "42 kg"]], "total": "PAGO EM ESPÉCIE — Cr$ 180.000" },
    { "tipo": "rodape-codigo", "codigo": "DOC-19B-94", "texto": "Via do portador · Conferido às 02:14" }
  ],
  "acabamento": { "envelhecimento": "usado", "silhueta": "picote" },
  "ver": true
}
```

## atelie_tela_criar

Cria uma tela digital como pista (mensageiro, e-mail, post, celular bloqueado, chamadas, comprovante bancário, fórum, terminal, CCTV…), sozinha como print ou dentro de um aparelho sobre a mesa, com efeitos opcionais de vidro rachado ou foto tirada da tela.

Parâmetros:

- `nome` (obrigatório): nome do documento.
- `tipo` (obrigatório): `conversa`, `lista-conversas`, `email-leitura`, `email-caixa`, `bloqueio`, `chamadas`, `post`, `perfil`, `comentarios`, `noticia-web`, `forum`, `busca`, `historico`, `localizacao`, `galeria`, `notas-app`, `comprovante`, `sms-retro`, `pager`, `irc`, `terminal`, `janela-retro`, `cctv`.
- `dados` (obrigatório): objeto estruturado conforme o `tipo`. Se faltar campo obrigatório ou houver formato inválido, o erro lista o esquema exato daquele tipo.
- `pele`: `tucano`, `correio-azul`, `bolha`, `sms`, `vila-mail`, `impresso`, `retrato`, `mural`, `forum-aurora`, `navegador`, `sistema`, `banco`, `retro`, `terminal`, `cctv`.
- `tema`: `claro` (padrão) ou `escuro`.
- `aparelho`: `celular` (`celular-grafite`), `celular-grafite-capinha`, `celular-prata`, `celular-prata-capinha`, `celular-coral`, `celular-coral-capinha`, `celular-de-abrir` (`flip`), `celular-de-teclas` (`celular-antigo`), `notebook`, `monitor-crt-bege` (`monitor`/`crt`), `tablet`, `pager` — ou `null` para só o print.
- `fundo`: com aparelho, `mesa` (padrão), `nenhum` ou `#rrggbb`.
- `efeitos`: lista com `tela-rachada` e/ou `foto-de-tela`.
- `textoUV`, `categoria`, `tags`, `ver`: opcionais.

Exemplo:
```json
{
  "nome": "Conversa · Grupo Vigília",
  "tipo": "conversa",
  "pele": "tucano",
  "tema": "escuro",
  "aparelho": "celular-grafite",
  "efeitos": ["tela-rachada"],
  "dados": {
    "contato": { "nome": "Lucas" },
    "mensagens": [
      { "de": "Lucas", "texto": "As luzes do corredor apagaram às 03:17", "hora": "03:18" },
      { "de": "Lucas", "tipo": "apagada", "hora": "03:19" },
      { "de": "eu", "texto": "Lucas? Você tá aí?", "hora": "03:24", "estado": "enviada" }
    ]
  },
  "ver": true
}
```

## atelie_documento_editar

Edita um documento existente: renomeia, altera texto dos campos, substitui dados de telas, define/remove `textoUV` (`""` remove) e acrescenta ou substitui anotações à mão; arquiva em seguida. Campos omitidos não mudam.

Parâmetros:

- `id` (obrigatório): id do documento (de `atelie_documentos_listar`).
- `nome`: novo nome do documento.
- `campos`: `{ "<rótulo>": "novo texto" }` (rótulos via `atelie_documento_ler`).
- `telas`: `{ "<rótulo da tela>": dados }` (troca os dados inteiros da tela).
- `textoUV`: texto sob UV; `""` remove a camada UV.
- `anotacoes`: lista de novas anotações à mão.
- `limparAnotacoes`: `true` remove as anotações anteriores antes de aplicar as novas.

Exemplo:
```json
{ "id": "3f1c0b2e-0000-4000-8000-000000000000", "campos": { "Corpo": "Texto revisado." }, "limparAnotacoes": true, "anotacoes": [{ "texto": "conferir assinatura", "mao": "lapis", "onde": "margem-dir" }] }
```

## atelie_documento_acabar

Aplica acabamento físico a um documento existente: troca o papel/idade (quando o documento usa papel da casa), aplica receita de envelhecimento, recorta a silhueta das bordas e/ou acrescenta anotações à mão. Reaplicar envelhecimento ou silhueta substitui o acabamento anterior sem duplicar camadas.

Parâmetros:

- `id` (obrigatório): id do documento.
- `papel`: nome do papel da casa (ex.: `"oficio-creme"`, `"pergaminho"`, `"kraft"`, `"papel-jornal"`, `"caderno"`). Só vale onde há papel da casa.
- `idade`: `novo`, `usado`, `antigo`.
- `envelhecimento`: `novo`, `usado`, `antigo`, `arquivo-morto`, `queimado`, `molhado`, `ensanguentado`, `destruido`, ou `nenhum` (remove).
- `intensidade`: `0` a `1.5` (padrão `1`).
- `silhueta`: `rasgado-topo`, `rasgado-bordas`, `queimado`, `recorte-tesoura`, `picote`, `deckle`, `canto-arrancado`, `meia-folha`, ou `nenhuma` (remove).
- `semente`: inteiro para reproduzir exatamente o mesmo desgaste.
- `anotacoes`: lista de até 20 anotações à mão:
  - `texto` (obrigatório): o que a pessoa escreveu.
  - `onde`: `margem-dir`, `margem-esq`, `topo`, `rodape`, `canto-sup-esq`, `canto-sup-dir`, `canto-inf-esq`, `canto-inf-dir`, `centro`, `livre`, `perto:<trecho>` ou `sobre:<campo>`.
  - `mao`: `caneta-azul` (padrão), `caneta-vermelha`, `caneta-preta`, `lapis`, `marcador`, `giz-de-cera`, `sangue`.
  - `pessoa`: nome de quem escreve (a mesma pessoa mantém a mesma caligrafia no documento; pessoas diferentes ganham letras diferentes).
  - `seta`: trecho literal do texto até onde desenhar uma seta à mão (ou `true` para apontar ao trecho de `perto:`).
  - `inclinacao`: graus (`-45` a `45`).
  - `tamanho`: `pequeno`, `medio`, `grande`.
  - `cor`: `#rrggbb` (sobrescreve a cor da mão).
- `ver`: `true` devolve a imagem pronta para conferência visual.

Exemplo:
```json
{
  "id": "3f1c0b2e-0000-4000-8000-000000000000",
  "envelhecimento": "arquivo-morto",
  "intensidade": 1.1,
  "silhueta": "canto-arrancado",
  "anotacoes": [
    { "texto": "quem autorizou isto?", "pessoa": "Delegado Moura", "mao": "caneta-vermelha", "onde": "margem-dir", "seta": "Protocolo 992" },
    { "texto": "ver caixa 14", "pessoa": "Escrivã Bia", "mao": "lapis", "onde": "rodape" }
  ],
  "ver": true
}
```

## atelie_elementos_listar

Lista elementos gráficos da biblioteca (carimbos, fitas, clipes, lacres, etiquetas, post-its, fotografias, manchas, molduras…) da casa e das expansões, 40 por página, devolvendo `total`, `pagina`, `paginas`, `categorias` e `elementos` (`id`, `nome`, `categoria`, `tags`, `origem`, `proporcao`). Use os ids em `atelie_camadas_acrescentar` ou em blocos `timbre`/`foto`/`ilustracao` de `atelie_documento_compor`.

Parâmetros:

- `busca`: texto livre (id, nome, categoria, tags).
- `categoria`: ex.: `"Carimbos"`, `"Fitas"`, `"Prendedores"`, `"Fotografias"`, `"Manchas"`, `"Molduras"`.
- `origem`: `"casa"`, `"expansao"` ou id de uma expansão.
- `pagina`: número da página (padrão `1`).

## atelie_camadas_acrescentar

Acrescenta peças a um documento sem precisar calcular pixels: elementos da biblioteca, carimbos de texto customizados, fotos presas (com fita, clipe, cantoneiras ou alfinete e moldura polaroide/serrilhada) e manchas. Carimbos/fitas entram acima do texto; manchas entram abaixo do texto.

Parâmetros:

- `id` (obrigatório): id do documento.
- `camadas` (obrigatório): lista de 1 a 20 pedidos:
  - `tipo` (obrigatório): `elemento`, `carimbo`, `foto`, `mancha`.
  - Para `elemento`: `elemento` (id de `atelie_elementos_listar`).
  - Para `carimbo`: `texto` (aceita `\n`), `forma` (`retangulo` padrão, `oval`, `circulo`, `data`), `cor` (`vermelho`, `azul`, `preto`, `roxo`, `verde`, `marrom` ou `#rrggbb`).
  - Para `foto`: `imagem` (id da biblioteca) e/ou `campo` (campo de imagem já existente no documento), `presa` (`fita`, `clipe`, `cantoneiras`, `alfinete`, `nenhuma`), `moldura` (`polaroide`, `serrilhada`, `nenhuma`).
  - Para `mancha`: `de` (`cafe`, `sangue`, `agua`, `digital`, `queimado`).
  - Posicionamento e estilo comuns: `onde` (`canto-sup-dir`, `canto-sup-esq`, `canto-inf-dir`, `canto-inf-esq`, `topo`, `centro`, `rodape`, `margem-dir`, `margem-esq`, `livre`, `perto:<trecho>`, `sobre:<campo>`), `sobreTexto` (booleano), `tamanho` (`pequeno`, `medio`, `grande` ou fração `0.03..1`), `rotacao` (graus), `opacidade` (`0.05..1`), `cor`.
- `semente`: inteiro opcional para repetir o resultado.

Exemplo:
```json
{
  "id": "3f1c0b2e-0000-4000-8000-000000000000",
  "camadas": [
    { "tipo": "carimbo", "texto": "CONFIDENCIAL\nSEÇÃO 4", "forma": "retangulo", "cor": "vermelho", "onde": "canto-sup-dir", "rotacao": -11 },
    { "tipo": "mancha", "de": "cafe", "onde": "canto-inf-esq", "opacidade": 0.45 }
  ]
}
```

## atelie_camadas_listar

Ferramenta de leitura pura. Lista todas as camadas do documento, na ordem da pilha (`indice: 0` é o fundo até o topo), com dimensões da página e metadados completos de cada camada. Use sempre antes de ajustar ou remover camadas específicas com `atelie_camadas_editar` / `atelie_camadas_remover`.

Parâmetros:

- `id` (obrigatório): id do documento.

Devolve `{ id, nome, pagina: { largura, altura }, total, camadas }` onde cada camada traz:
`{ layerId, indice, nome, tipo, x, y, largura, altura, rotacao, opacidade, blend, visivel, luz, origem }`
(`origem` é `"campo"`, `"anotacao"`, `"acabamento"`, `"papel"` ou `"camada"`).

## atelie_camadas_editar

Ajusta propriedades de uma ou mais camadas existentes após inspecionar o documento com `atelie_documento_ver` e `atelie_camadas_listar`. Permite reposicionar, redimensionar, girar, mudar opacidade, trocar modo de mesclagem (`blend`), ocultar/exibir, renomear ou reordenar na pilha. Arquiva automaticamente e aceita `ver: true` para conferir o ajuste na hora.

Parâmetros:

- `id` (obrigatório): id do documento.
- `alteracoes` (obrigatório): lista de 1 a 40 objetos, cada um com `layerId` (obrigatório) e ao menos um ajuste:
  - `nome`: novo nome da camada.
  - Posição e tamanho em pixels: `x`, `y`, `largura`, `altura`.
  - Posição e tamanho relativos à página (`0..1`): `xRel`, `yRel`, `larguraRel`, `alturaRel` (não misture `x` com `xRel` no mesmo item).
  - `rotacao`: graus (`-360` a `360`).
  - `opacidade`: `0` a `1`.
  - `blend`: `normal`, `multiply`, `screen`, `overlay`, `soft-light`, `hard-light`, `darken`, `lighten`, `color-dodge`, `color-burn`, `difference`, `exclusion`, `hue`, `saturation`, `color`, `luminosity`, `linear-dodge`, `linear-burn`, `lighter-color`, `darker-color`.
  - `visivel`: booleano (`true`/`false`).
  - `indice`: nova posição inteira na pilha (`0` = fundo).
- `ver`: `true` devolve também a imagem atualizada.

Exemplo:
```json
{
  "id": "3f1c0b2e-0000-4000-8000-000000000000",
  "alteracoes": [
    { "layerId": "l-a1b2c3d4", "xRel": 0.62, "yRel": 0.08, "rotacao": -9, "opacidade": 0.85, "blend": "multiply" }
  ],
  "ver": true
}
```

## atelie_camadas_remover

Remove camadas específicas de um documento pelos seus `layerIds` (obtidos em `atelie_camadas_listar`), removendo também eventuais campos ligados a elas em `fields`, e arquiva o documento. Ideal para limpar um elemento que ficou sobrando, uma mancha exagerada ou um placeholder gráfico incoerente visto em `atelie_documento_ver`.

Parâmetros:

- `id` (obrigatório): id do documento.
- `layerIds` (obrigatório): lista de 1 a 40 `layerId`s existentes no documento.
- `ver`: `true` devolve também a imagem atualizada.

Exemplo:
```json
{ "id": "3f1c0b2e-0000-4000-8000-000000000000", "layerIds": ["l-f9e8d7c6"], "ver": true }
```

## atelie_texto_marcar

Marca trechos literais dentro dos textos do documento com aparência orgânica à mão: marca-texto, tarja de censura (inclusive revelável sob luz UV!), risco, sublinhado, círculo ou caixa. As marcas acompanham as palavras se o texto for editado depois.

Parâmetros:

- `id` (obrigatório): id do documento.
- `marcas` (obrigatório): lista de 1 a 40 pedidos:
  - `trecho` (obrigatório): texto exato a localizar.
  - `tipo`: `marca-texto` (padrão), `tarja`, `risco`, `sublinhado`, `circulo`, `caixa`.
  - `cor`: `amarelo`, `verde`, `rosa`, `laranja`, `azul-claro`, `lilas`, `vermelho`, `azul`, `preto`, `roxo`, `verde-escuro`, `grafite` ou `#rrggbb`.
  - `ocorrencia`: qual ocorrência do trecho marcar (padrão `1`).
  - `campo`: restringe a busca ao campo indicado.
  - `uvRevela`: em `tarja`, faz o texto tarjado aparecer sob luz UV (`true`).
  - `remover`: `true` remove as marcas sobre aquele trecho.
- `limpar`: `true` remove todas as marcas do documento antes de aplicar as novas.

Exemplo:
```json
{
  "id": "3f1c0b2e-0000-4000-8000-000000000000",
  "marcas": [
    { "trecho": "galpão 7", "tipo": "circulo", "cor": "vermelho" },
    { "trecho": "Dr. Arnaldo", "tipo": "tarja", "uvRevela": true },
    { "trecho": "03:17", "tipo": "marca-texto", "cor": "amarelo" }
  ]
}
```

## atelie_imagem_definir

Define a imagem de um campo de imagem (por exemplo `"Ilustração"` ou `"Mapa"`) de um documento do Ateliê a partir de um arquivo no disco e arquiva o documento. A imagem nunca passa pelo contexto: a ferramenta lê o arquivo e o envia ao Ateliê.

Parâmetros:

- `id` (obrigatório): id do documento (de `atelie_documentos_listar` ou `atelie_documento_criar`).
- `campo` (obrigatório): rótulo do campo de imagem (sem diferenciar maiúsculas e acentos) ou `layerId`. Os campos de imagem vêm em `camposDeImagem` de `atelie_documento_ler`; campo inexistente dá erro com a lista.
- `arquivo` (obrigatório): caminho absoluto ou com `~` de um PNG, JPEG ou WebP de até 15 MB (o formato é conferido pelos bytes, não pela extensão).

Como usar: passe o caminho de um arquivo que já está no disco, ou o de um anexo que o cliente salvou. Se não houver imagem adequada (nem caminho local), deixe o campo vazio (ou remova o placeholder com `atelie_camadas_remover`), termine o documento e diga ao mestre o que falta.

Exemplo:
```json
{ "id": "3f1c0b2e-0000-4000-8000-000000000000", "campo": "Ilustração", "arquivo": "~/Downloads/retrato.png" }
```

## atelie_documento_ver

Ferramenta de leitura pura. Renderiza o documento como imagem (até 1024 px no lado maior) na luz normal ou UV, frente ou verso, para conferência visual obrigatória. Use depois de criar, compor, acabar ou editar camadas para enxergar o resultado real e corrigir qualquer defeito antes de entregar.

Parâmetros:

- `id` (obrigatório): id do documento.
- `luz`: `normal` (padrão) ou `uv` (exige que o documento tenha camadas UV).
- `lado`: `frente` (padrão) ou `verso` (exige que o documento tenha verso vinculado).
- `tamanho`: pixels do lado maior (`128` a `1024`, padrão `1024`).

Exemplo:
```json
{ "id": "3f1c0b2e-0000-4000-8000-000000000000", "luz": "normal", "tamanho": 1024 }
```

## atelie_documento_ler

Ferramenta de leitura pura. Lê um documento arquivado: `nome`, `categoria`, `tags`, `campos` com o texto atual, `camposDeImagem` (`{ rotulo, layerId, temImagem }`), `telas` (se houver), `textoUV`, `marcas`, `anotacoes`, `outrosTextos` e `revisao`.

Parâmetros:

- `id` (obrigatório): id do documento.

## atelie_documentos_listar

Ferramenta de leitura pura. Lista os documentos arquivados no Ateliê (mais recentes primeiro): `id`, `nome`, `categoria`, `tags`, `temUV`, `revisao` e `criadoPeloAssistente`.

Parâmetros:

- `busca`: filtra por nome, categoria ou tag.

## atelie_documento_remover

Remove um documento arquivado do Ateliê (move para a lixeira), fecha a aba se estiver aberta, desvincula o verso se houver e sincroniza com a campanha ativa da Mesa (remove a entidade `pista` se foi criada pelo Ateliê, ou desvincula apenas a referência do Ateliê se a entidade pertence a outro app).

Use sempre para apagar rascunhos falhos, testes ou documentos descartados — nunca deixe rascunho renomeado como "APAGAR" poluindo o acervo do mestre.

Parâmetros:

- `id` (obrigatório): id do documento (de `atelie_documentos_listar`).

Exemplo:
```json
{ "id": "3f1c0b2e-0000-4000-8000-000000000000" }
```
