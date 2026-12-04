> resumo: criação e balanceamento de ameaças Ordem 2 (threat2 — Playtest Beta + Vulcan v6): patamares, PV, orçamento de atributos/perícias, habilidades, presença e RD.

# Ordem 2 — Criação e Balanceamento de Ameaças (`threat2` — Playtest Beta + Vulcan v6)

## Nível (1 a 10) e Patamares
- **Nível 1**: *Irreal*
- **Nível 2–4**: *Perturbador*
- **Nível 5–7**: *Aterrorizante*
- **Nível 8–10**: *Pavor Absoluto*

## Fórmulas de Base
- **PV**: `10 × Nível` (ex.: Nv 1 = 10 PV, Nv 4 = 40 PV, Nv 10 = 100 PV).
- **Elementos**: 1 elemento principal (`Sangue`, `Morte`, `Energia`, `Conhecimento`, `Medo`, ou customizado) + complementares opcionais; ameaças mundanas usam `Realidade`. Regra padrão: reduz pela metade o dano do elemento principal.
- **Orçamento de Atributos e Perícias**: todos começam em **`d4`**.
  - **Total de pontos**: `6 + 5 × (Nível - 1)` (ex.: Nv 1 = 6, Nv 4 = 21).
  - **Subir 1 passo de Atributo**: **2 pontos** (`d4→d6→d8→d10→d12→d20` — `d20` permitido!).
  - **Subir 1 passo de Perícia**: **1 ponto** (`d4→d6→d8→d10→d12→d20`).
  - No statblock final, liste apenas perícias acima de `d4`.
- **Orçamento de Habilidades**: `2 × Nível` pontos (inclui ataques, RD, Presença e Enigma).
- **Ataques**:
  - **Padrão** (`RA + Nível` de dano): custa **1 ponto** de habilidade (aprimorar soma `+ceil(Nível/2)` ou adiciona novo ataque com `-1` de dano).
  - **Leve** (`RA + 0` ou `+floor(Nível/2)`): **0 pontos** (gratuito, ideal para criaturas de controle).
- **RD sugerida**: `floor(máximo de Físico / 2)` (ou valor livre, ex.: Aughisk = RD 10).

## Tabela de Presença Perturbadora / Aterradora
| Nível | DT | Dano Emocional | Imunidade por NEX |
|---|---:|---:|---|
| 1–2 | 7 | `2d4` | NEX 20%+ |
| 3–4 | 10 | `2d6` | NEX 35%+ |
| 5–6 | 13 | `2d8` | NEX 55%+ |
| 7–8 | 16 | `2d10` | NEX 80%+ |
| 9–10 | 19 | `2d12` | Nenhum |

## Catálogos Dinâmicos (via `ordem2_consultar`)
- 32 habilidades modulares (Combate, Investigação, Furtividade & Perseguição, Gerais): `catalogo: "ameacas_habilidades"`.
- Presets oficiais do Playtest (Afogado, Cria da Floresta, Aughisk): `catalogo: "ameacas_presets"`.
- Condições (38) e Elementos: `catalogo: "ameacas_condicoes"` / `"ameacas_elementos"`.
