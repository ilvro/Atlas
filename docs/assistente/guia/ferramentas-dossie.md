> resumo: ajuda completa das ferramentas Dossiê (descrição longa e parâmetros), uma seção por ferramenta.

# Ferramentas do Dossiê

O texto abaixo saiu das descrições do catálogo para o catálogo ficar enxuto. Consulte a seção da ferramenta antes de usá-la pela primeira vez.

## dossie_ameaca_criar

Cria uma ficha de ameaça (monstro) no Dossiê em `"original"` (VD, tabela de balanceamento) ou `"ordem2"` (nível 1..10 ou preset oficial). A ficha abre na tela e entra na campanha como "ameaca". Devolve o id.

Parâmetros comuns:

- `pasta`: Pasta destino (id ou nome, de `dossie_pastas_listar`).
- `sistema`: `"original"` (padrão) ou `"ordem2"`.

Parâmetros de `"original"`:

- `vd`: Valor de Desafio (20, 40, 60, 80, 100... até 400).
- `elementos`: Obrigatório se paranormal; o primeiro é o principal.
- `categoria`: Padrão: paranormal.
- `tipo`: Paranormal: Criatura, Relíquia. Mundana: Humano, Animal, Veículo.
- `tamanho`: Padrão: Médio.
- `preset`: Dureza dos números: editora (tabela do livro), equilibrada (padrão) ou leve.
- `arquetipo`: Opcional: ajusta atributos, PV e Defesa como no wizard. Sem ele, PV e Defesa saem exatamente da tabela.
- `descricao`: Vai para as notas do mestre da ficha.
- `acoes`: Substitui a ação padrão ("Agredir"). Com "dano", a ação leva um ataque com o teste da tabela.
- `numeros`: Números diretos que substituem os do VD: `pv`, `defesa`, `deslocamento`, `dtPresenca`, `fortitude`, `reflexos`, `vontade`, `atributos` (`for/agi/int/pre/vig`), `pericias` (`[{ nome, dados, bonus }]`), `resistencias` (`[{ tipo, valor }]`), `vulnerabilidades`, `imunidades`.

Parâmetros de `"ordem2"`:

- `nivel` (1 a 10), `preset` (`afogado`, `cria-da-floresta`, `aughisk`), `elemento` / `elementos`, `categoria`, `pv`, `rd`, `atributos` (`{ Físico, Mente, Emoção }` em `4, 6, 8, 10, 12, 20`), `descricao`, `estrategia`, `layout` (`1` ou `2`).
- `pericias`: `[{ nome, dado }]` (dado em `4, 6, 8, 10, 12, 20`).
- `ataques`: `[{ nome, alcance?: "corpo"|"distancia", atributo?, pericia?, dadoAtributo?, dadoPericia?, danoBase?: "RA"|"RB", danoBonus?, tipoDano?, observacao? }]`.
- `habilidades`: `[{ nome, categoria?, fase?: "geral"|"distancia"|"corpo", texto?, subitens?: [{ titulo, texto }], aprimoramentos? }]`.
- `imunidades`: lista de textos.
- `presenca`: `{ ativa, titulo?, dt?, dano?, imuneNex? }`.
- `enigma`: `{ ativo, texto?, resolvido?, zeraRdAoResolver? }`.
- `investigacao`: `[{ pericia, dt, info }]`.

## dossie_ficha_criar

Cria uma ficha de personagem e a abre na tela. Devolve o id. Ameaças usam `dossie_ameaca_criar`.

Parâmetros:

- `pasta`: Pasta destino (id ou nome, de `dossie_pastas_listar`). Aplica o modo padrão da pasta automaticamente.
- `favorita`: Booleano opcional.
- `classe`, `nex`: Só `"original"`.
- `perfil`, `vocacao`, `nivel`, `ambientacao`, `pv`, `pd`: Só `"ordem2"`.
- `atributos`: original: `for, agi, vig, int, pre` (0 a 7). ordem2: `Físico, Mente, Emoção`.
- `conceito`: Vai para a história da ficha.

## dossie_ficha_editar

Edita campos, listas e pasta de uma ficha existente (destrutiva, via `plataforma_executar_destrutiva`). Nunca responde sucesso sem o campo ter ficado gravado.

Parâmetros:

- `id`: Id da ficha.
- `nome`: Atalho para `campos.nome`.
- `pasta`: Move a ficha para outra pasta (id ou nome) e aplica o modo de visualização da pasta.
- `campos`:
  - **Ameaça `original`**: `nome`, `subtitulo`, `vd`, `pv`, `pvMax`, `defesa`, `fortitude`, `reflexos`, `vontade`, `deslocamento`, `dtPresenca`, `atributos`, `pericias`, `resistencias`, `vulnerabilidades`, `imunidades`, `elementos`, `acoes`, `tipo`, `tamanho`, `notas`, `favorita`.
  - **Ameaça `ordem2`**: `nome`, `nivel`, `pv`, `pvMax`, `rd`, `elementos`, `atributos`, `pericias`, `ataques`, `habilidades`, `imunidades`, `presenca`, `enigma`, `enigmaResolvido`, `investigacao`, `descricao`, `estrategia`, `notas`, `layout`, `favorita`.
  - **Personagem `ordem2`**: `nome`, `ocupacao`, `historia`, `perfil`, `nivel`, `ambientacao`, `atributos`, `pericias` (atualiza/adiciona `[{ nome, dado }]`), `cards` (substitui lista de cards), `adicionarCard` (`{ titulo, subtitulo?, texto?, custo?, tipo?: "habilidade"|"item"|"ritual", espacos?, ritual? }`), `editarCard` (edita um único card por `id`, `alvo` ou `titulo`, com `{ id?, alvo?, titulo?, novoTitulo?, subtitulo?, texto?, custo?, tipo?, espacos?, ritual? }`; em rituais, `ritual` faz mescla parcial), `pv`, `pvMax`, `pd`, `pdMax`, `favorita`.
    - Objeto `ritual` (para `tipo: "ritual"`): `{ elementos?: ["sangue"|"morte"|"conhecimento"|"energia"] (1 ou 2; sem Medo), circulo?: 1..4, modo?: "invocacao"|"rito", sigilo?: { numero: "I".."VI", leitura? } | null, alcance?, faixa?, efeitos?: [{ nome, texto, bonus?: "circulo"|número }], leituras?: [{ nome, texto }], troca?: { sigilo: "I".."VI", nome?, texto? } | null, etapas?: [{ nome, pericia }] (só rito), oferendas?, apresentacao?: "secreto"|"oculto"|"revelado" }`.
  - **Personagem `original`**: `nome`, `jogador`, `historia`, `classe`, `trilha`, `origem`, `nex`, `atributos`, `pv`, `pe`, `san`, `favorita`.

## dossie_ficha_remover

Remove uma ficha ou ameaça pelo `id` (destrutiva, via `plataforma_executar_destrutiva`). Recusa apagar a única ficha restante ou fichas da sala online.

## dossie_pastas_listar

Lista as pastas do Dossiê com `id`, `nome`, `tipo`, `pai`, `cor`, `icone`, `modo`, `sistema` e quantidade de `fichas`.

## dossie_pasta_criar

Cria uma pasta personalizada (`nome`, e opcionais `pai`, `cor`, `icone`, `modo`: `traditional | cinematic | vigilia | solace`).

## dossie_pasta_editar

Edita uma pasta existente por `pasta` (id ou nome): altera `nome`, `pai` (`null` move para a raiz; recusado em pastas de sistema), `cor`, `icone` ou `modo` (`null` limpa).

## dossie_pasta_remover

Remove uma pasta personalizada por `pasta` (id ou nome). Recusa pastas de sistema. Fichas e subpastas são movidas para a pasta pai ou padrão.

## dossie_ficha_ler

Lê uma ficha em resumo legível: nome, sistema, pasta, atributos, PV/PD, perícias, cards (`id`, `titulo`, `tipo`: `habilidade | item | ritual`, e nos rituais também `custo`, `texto` e `ritual`) e, para ameaça, VD/nível, elementos, RD/defesa, ataques, habilidades, presença, enigma e investigação.

Parâmetros:

- `id`: Id da ficha (de `dossie_fichas_listar`).

## dossie_fichas_listar

Lista as fichas do Dossiê (personagens e ameaças): `id`, `ref`, `nome`, `tipo`, `sistema`, `pastaId` e `pasta`.

Parâmetros:

- `tipo`: `"personagem"` ou `"ameaca"`.
- `busca`: Parte do nome, sem diferenciar maiúsculas e acentos.
- `pasta`: Filtra por pasta (id ou nome).

## ordem2_consultar

Consulta sob demanda o sistema de RPG **Ordem 2** (Playtest Beta + Homebrews da Vulcan + mecânicas da mesa + catálogos ao vivo do Dossiê), sem precisar de aba aberta.

Uso eficiente em tokens:

- Sem argumentos (`{}`): devolve o índice compacto de tópicos de regras e catálogos.
- `topico`: devolve só o(s) tópico(s) pedido(s) (até 3 por vez: `testes`, `criacao`, `investigacao`, `combate`, `dano-lesoes-traumas`, `pavor-relacoes`, `esconderijo`, `perseguicao`, `ameacas` — além de qualquer novo `.md` em `docs/assistente/sistemas/ordem2/`).
- `catalogo`: lista itens do catálogo do Dossiê em modo compacto (`pericias`, `perfis`, `vocacoes`, `habilidades`, `armas`, `armas_propriedades`, `protecoes`, `equipamentos`, `relacoes`, `ameacas_habilidades`, `ameacas_presets`, `ameacas_condicoes`). Combine com `busca` ou `detalhe: true` para texto completo.
- `busca` (sozinha): procura em todas as regras e catálogos de uma vez (sem acentos/maiúsculas).


