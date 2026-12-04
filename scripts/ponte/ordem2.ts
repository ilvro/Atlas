/**
 * Consulta sob demanda ao sistema de RPG Ordem 2 (regras, homebrews, mecânicas de cena e catálogo do Dossiê).
 *
 * Projetado para custo mínimo de tokens:
 * - Fica fora de `SEMPRE` (só carrega o esquema via `plataforma_ferramentas` quando necessário).
 * - Sem argumentos devolve um índice curto (~700 caracteres) de tópicos e catálogos.
 * - Cada tópico é um `.md` pequeno em `docs/assistente/sistemas/ordem2/` (lido sob demanda, sem reiniciar o MCP).
 * - Catálogos são lidos direto de `../Dossie/src/systems/ordem2/` (fonte única de verdade), em modo compacto por padrão.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const raizAtlas = path.resolve(import.meta.dirname, '..', '..');

export const CAMINHO_REGRAS_ORDEM2_PADRAO = path.join(raizAtlas, 'docs', 'assistente', 'sistemas', 'ordem2');
export const CAMINHO_DOSSIE_ORDEM2_PADRAO = path.resolve(raizAtlas, '..', 'Dossie', 'src', 'systems', 'ordem2');

export const CATALOGOS_ORDEM2 = [
  'pericias',
  'perfis',
  'vocacoes',
  'habilidades',
  'armas',
  'armas_propriedades',
  'protecoes',
  'equipamentos',
  'relacoes',
  'ameacas_habilidades',
  'ameacas_presets',
  'ameacas_condicoes',
] as const;

export type NomeCatalogoOrdem2 = (typeof CATALOGOS_ORDEM2)[number];

export const DESCRICAO_ORDEM2_CONSULTAR =
  'Consulta regras, homebrews, mecânicas de cena e catálogos do sistema Ordem 2 sob demanda (sem argumentos lista o índice). Detalhes: plataforma_guia ferramentas-dossie.';

export const ESQUEMA_ORDEM2_CONSULTAR = {
  type: 'object' as const,
  properties: {
    topico: {
      oneOf: [
        { type: 'string' },
        { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 3 },
      ],
      description: 'Tópico de regra (ou lista de até 3); omita tudo para ver índice.',
    },
    catalogo: {
      type: 'string',
      enum: [...CATALOGOS_ORDEM2],
      description: 'Catálogo do Dossiê (vocacoes, perfis, habilidades, armas, etc.).',
    },
    busca: {
      type: 'string',
      description: 'Termo de busca (filtra o catálogo ou busca em regras e catálogos).',
    },
    detalhe: {
      type: 'boolean',
      description: 'Se true, traz texto completo dos itens do catálogo (padrão compacto).',
    },
    limite: {
      type: 'integer',
      minimum: 1,
      maximum: 30,
      description: 'Máximo de itens retornados (padrão 15 em catálogo, 10 em busca).',
    },
  },
  additionalProperties: false,
};

export interface TopicoOrdem2 {
  nome: string;
  resumo: string;
  texto: string;
}

export interface OpcoesConsultaOrdem2 {
  pastaRegras?: string;
  pastaDossie?: string;
}

export interface ResultadoConsultaOrdem2 {
  [k: string]: unknown;
  isError?: boolean;
  content: Array<{ type: 'text'; text: string }>;
}

interface DadosDossieOrdem2 {
  ordem2: Record<string, unknown> | null;
  threat2: Record<string, unknown> | null;
}

interface EntradaCache {
  assinatura: string;
  dados: DadosDossieOrdem2;
}

const cacheDossie = new Map<string, EntradaCache>();

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function cortar(texto: unknown, max = 120): string {
  const str = typeof texto === 'string' ? texto : Array.isArray(texto) ? texto.join(' ') : String(texto ?? '');
  const limpo = str.replace(/\s+/g, ' ').trim();
  if (limpo.length <= max) return limpo;
  return `${limpo.slice(0, max - 1).trimEnd()}…`;
}

export function lerTopicosOrdem2(pasta: string = CAMINHO_REGRAS_ORDEM2_PADRAO): TopicoOrdem2[] {
  let arquivos: string[];
  try {
    arquivos = fs.readdirSync(pasta).filter(a => a.endsWith('.md')).sort();
  } catch {
    return [];
  }
  const topicos: TopicoOrdem2[] = [];
  for (const a of arquivos) {
    try {
      const texto = fs.readFileSync(path.join(pasta, a), 'utf8');
      const primeira = texto.split('\n', 1)[0] ?? '';
      const m = /^>\s*resumo:\s*(.*)$/i.exec(primeira);
      topicos.push({
        nome: a.slice(0, -3),
        resumo: m ? m[1]!.trim() : primeira.replace(/^[#>\s]+/, '').trim(),
        texto,
      });
    } catch {
      // ignora arquivo ilegível
    }
  }
  return topicos;
}

async function carregarDadosDossie(pasta: string = CAMINHO_DOSSIE_ORDEM2_PADRAO): Promise<DadosDossieOrdem2> {
  const arqOrdem2 = path.join(pasta, 'ordem2-data.js');
  const arqThreat2 = path.join(pasta, 'ordem2-threat-data.js');

  const mtimeDe = (p: string) => {
    try {
      return String(fs.statSync(p).mtimeMs);
    } catch {
      return 'ausente';
    }
  };
  const assinatura = `${mtimeDe(arqOrdem2)}|${mtimeDe(arqThreat2)}`;
  const salvo = cacheDossie.get(pasta);
  if (salvo && salvo.assinatura === assinatura) return salvo.dados;

  const importar = async (p: string): Promise<Record<string, unknown> | null> => {
    if (!fs.existsSync(p)) return null;
    try {
      const url = `${pathToFileURL(p).href}?t=${fs.statSync(p).mtimeMs}`;
      return (await import(url)) as Record<string, unknown>;
    } catch {
      return null;
    }
  };

  const dados: DadosDossieOrdem2 = {
    ordem2: await importar(arqOrdem2),
    threat2: await importar(arqThreat2),
  };
  cacheDossie.set(pasta, { assinatura, dados });
  return dados;
}

interface ItemNormalizado {
  id: string;
  nome: string;
  resumo: string;
  buscaTexto: string;
  completo: Record<string, unknown>;
}

function extrairCatalogo(nome: NomeCatalogoOrdem2, dados: DadosDossieOrdem2): ItemNormalizado[] | null {
  const o2 = dados.ordem2;
  const t2 = dados.threat2;

  if (nome === 'pericias') {
    if (!o2) return null;
    const moderno = (o2.SKILLS_MODERNO as Array<Record<string, unknown>> | undefined) ?? [];
    const vigilia = (o2.SKILLS_VIGILIA as Array<Record<string, unknown>> | undefined) ?? [];
    const aptidoes = (o2.APTIDAO_SPECIALTIES as Record<string, string[]> | undefined) ?? {};
    const oficios = (o2.OFICIO_SPECIALTIES as string[] | undefined) ?? [];
    const vigInfo = (o2.VIGILIA_SKILL_INFO as Record<string, string | [string, string]> | undefined) ?? {};
    const itens: ItemNormalizado[] = [];
    for (const s of moderno) {
      const n = String(s.name ?? '');
      const attr = String(s.attr ?? '');
      itens.push({
        id: `moderno:${normalizar(n)}`,
        nome: `${n} [Moderno]`,
        resumo: `Atributo-base: ${attr}`,
        buscaTexto: `${n} ${attr} moderno`,
        completo: { cenario: 'moderno', nome: n, atributoBase: attr },
      });
    }
    for (const s of vigilia) {
      const n = String(s.name ?? '');
      const attr = String(s.attr ?? '');
      const rawInfo = vigInfo[n];
      const desc = Array.isArray(rawInfo) ? String(rawInfo[0] ?? '') : typeof rawInfo === 'string' ? rawInfo : '';
      itens.push({
        id: `vigilia:${normalizar(n)}`,
        nome: `${n} [Vigília]`,
        resumo: `Atributo-base: ${attr}${desc ? ` — ${cortar(desc, 75)}` : ''}`,
        buscaTexto: `${n} ${attr} vigilia ${desc}`,
        completo: { cenario: 'vigilia', nome: n, atributoBase: attr, ...(desc ? { descricao: desc } : {}) },
      });
    }
    itens.push({
      id: 'especialidades:aptidao',
      nome: 'Especialidades de Aptidão',
      resumo: `Moderno: ${(aptidoes.moderno ?? []).join(', ')} | Vigília: ${(aptidoes.vigilia ?? []).join(', ')}`,
      buscaTexto: `aptidao especialidades ${JSON.stringify(aptidoes)}`,
      completo: { aptidao: aptidoes },
    });
    itens.push({
      id: 'especialidades:oficio',
      nome: 'Especialidades de Ofício',
      resumo: oficios.join(', '),
      buscaTexto: `oficio especialidades ${oficios.join(' ')}`,
      completo: { oficio: oficios },
    });
    return itens;
  }

  if (nome === 'perfis') {
    if (!o2) return null;
    const lista = (o2.PROFILES as Array<Record<string, unknown>> | undefined) ?? [];
    return lista.map(p => {
      const init = (p.initialAbility as Record<string, unknown> | undefined) ?? {};
      const habs = (p.abilities as Array<Record<string, unknown>> | undefined) ?? [];
      const nomesHabs = habs.map(h => String(h.name ?? '')).join(', ');
      return {
        id: String(p.id ?? ''),
        nome: String(p.name ?? ''),
        resumo: `Inicial: ${String(init.name ?? '')} · Habilidades (${habs.length}): ${cortar(nomesHabs, 90)}`,
        buscaTexto: `${p.id} ${p.name} ${p.summary ?? ''} ${JSON.stringify(init)} ${JSON.stringify(habs)}`,
        completo: p,
      };
    });
  }

  if (nome === 'vocacoes') {
    if (!o2) return null;
    const lista = (o2.VOCATIONS as Array<Record<string, unknown>> | undefined) ?? [];
    return lista.map(v => {
      const hab = (v.ability as Record<string, unknown> | undefined) ?? {};
      const profs = Array.isArray(v.proficiencies) ? (v.proficiencies as string[]).join(', ') : '';
      return {
        id: String(v.id ?? ''),
        nome: String(v.name ?? ''),
        resumo: `Habilidade: ${String(hab.name ?? '')}${profs ? ` · Prof: ${profs}` : ''} · ${cortar(String(v.description ?? ''), 70)}`,
        buscaTexto: `${v.id} ${v.name} ${v.origin ?? ''} ${v.description ?? ''} ${profs} ${JSON.stringify(hab)}`,
        completo: v,
      };
    });
  }

  if (nome === 'habilidades') {
    if (!o2) return null;
    const lista = (o2.GENERAL_ABILITIES as Array<Record<string, unknown>> | undefined) ?? [];
    return lista.map(h => ({
      id: String(h.id ?? ''),
      nome: String(h.name ?? ''),
      resumo: `${h.cost ? `[${String(h.cost)}] ` : ''}${cortar(String(h.content ?? ''), 95)}`,
      buscaTexto: `${h.id} ${h.name} ${h.cost ?? ''} ${h.content ?? ''} ${h.upgrade ?? ''}`,
      completo: h,
    }));
  }

  if (nome === 'armas') {
    if (!o2) return null;
    const lista = (o2.WEAPON_PRESETS as Array<Record<string, unknown>> | undefined) ?? [];
    return lista.map(w => {
      const props = Array.isArray(w.properties) ? (w.properties as string[]).join(', ') : '';
      return {
        id: String(w.id ?? ''),
        nome: String(w.name ?? ''),
        resumo: `${String(w.proficiency ?? '')} · ${String(w.hands ?? '')} · ${String(w.type ?? '')}${props ? ` · [${props}]` : ''}`,
        buscaTexto: `${w.id} ${w.name} ${w.proficiency} ${w.hands} ${w.type} ${props}`,
        completo: w,
      };
    });
  }

  if (nome === 'armas_propriedades') {
    if (!o2) return null;
    const lista = (o2.WEAPON_PROPERTIES as Array<Record<string, unknown>> | undefined) ?? [];
    return lista.map(p => ({
      id: String(p.id ?? ''),
      nome: String(p.name ?? ''),
      resumo: `${p.pc !== undefined ? `PC ${String(p.pc)} · ` : ''}${cortar(String(p.description ?? p.effect ?? ''), 90)}`,
      buscaTexto: `${p.id} ${p.name} ${JSON.stringify(p)}`,
      completo: p,
    }));
  }

  if (nome === 'protecoes') {
    if (!o2) return null;
    const lista = (o2.ARMOR_OPTIONS as Array<Record<string, unknown>> | undefined) ?? [];
    return lista.map(a => ({
      id: String(a.id ?? ''),
      nome: String(a.name ?? ''),
      resumo: `PA ${String(a.pa ?? 0)} · PC ${String(a.pc ?? 0)} · Carga ${String(a.load ?? 0)}${a.isShield ? ' (Escudo)' : ''}`,
      buscaTexto: `${a.id} ${a.name} ${a.description ?? ''} ${a.penalty ?? ''}`,
      completo: a,
    }));
  }

  if (nome === 'equipamentos') {
    if (!o2) return null;
    const lista = (o2.GENERAL_EQUIPMENT as Array<Record<string, unknown>> | undefined) ?? [];
    return lista.map(e => ({
      id: String(e.id ?? ''),
      nome: String(e.name ?? ''),
      resumo: `[${String(e.category ?? '')}] PC ${String(e.pc ?? 0)} · Carga ${String(e.load ?? 0)} — ${cortar(String(e.description ?? ''), 70)}`,
      buscaTexto: `${e.id} ${e.name} ${e.category ?? ''} ${e.description ?? ''}`,
      completo: e,
    }));
  }

  if (nome === 'relacoes') {
    if (!o2) return null;
    const lista = (o2.RELATION_DEGREES as Array<Record<string, unknown>> | undefined) ?? [];
    return lista.map(r => ({
      id: String(r.degree ?? r.id ?? ''),
      nome: `Grau ${String(r.degree ?? '')}: ${String(r.name ?? '')}`,
      resumo: cortar(String(r.description ?? r.summary ?? JSON.stringify(r.benefits ?? '')), 100),
      buscaTexto: JSON.stringify(r),
      completo: r,
    }));
  }

  if (nome === 'ameacas_habilidades') {
    if (!t2) return null;
    const lista = (t2.THREAT2_ABILITIES as Array<Record<string, unknown>> | undefined) ?? [];
    return lista.map(h => ({
      id: String(h.id ?? ''),
      nome: String(h.name ?? ''),
      resumo: `[${String(h.category ?? '')}${h.phase ? ` · ${String(h.phase)}` : ''}] ${String(h.costPoints ?? 1)}pt — ${cortar(String(h.summary ?? h.text ?? ''), 80)}`,
      buscaTexto: `${h.id} ${h.name} ${h.category ?? ''} ${h.phase ?? ''} ${h.summary ?? ''} ${h.text ?? ''} ${h.upgradeText ?? ''}`,
      completo: h,
    }));
  }

  if (nome === 'ameacas_presets') {
    if (!t2) return null;
    const lista = (t2.THREAT2_PRESETS as Array<Record<string, unknown>> | undefined) ?? [];
    return lista.map(p => {
      const elems = Array.isArray(p.elementos) ? (p.elementos as string[]).join('/') : '';
      return {
        id: String(p.id ?? ''),
        nome: String(p.name ?? p.presetLabel ?? ''),
        resumo: `Nv ${String(p.level ?? '')} · ${elems} · PV ${String(p.pvMax ?? p.pv ?? '')} · RD ${String(p.rd ?? 0)} — ${cortar(String(p.summary ?? ''), 70)}`,
        buscaTexto: `${p.id} ${p.name} ${elems} ${p.summary ?? ''} ${JSON.stringify(p.habilidades ?? [])}`,
        completo: {
          id: p.id,
          nome: p.name,
          nivel: p.level,
          elementos: p.elementos,
          pv: p.pvMax ?? p.pv,
          rd: p.rd,
          atributos: p.attributes,
          pericias: p.skills,
          presenca: p.presenca,
          imunidades: p.imunidades,
          enigma: p.enigma,
          ataques: p.ataques,
          habilidades: p.habilidades,
          estrategia: p.estrategia,
        },
      };
    });
  }

  if (nome === 'ameacas_condicoes') {
    if (!t2) return null;
    const lista = (t2.THREAT2_CONDITIONS as unknown[] | undefined) ?? [];
    return lista.map((c, i) => {
      const texto = typeof c === 'string' ? c : String((c as Record<string, unknown>).name ?? c);
      return {
        id: `cond-${i + 1}`,
        nome: texto,
        resumo: texto,
        buscaTexto: texto,
        completo: typeof c === 'string' ? { nome: c } : (c as Record<string, unknown>),
      };
    });
  }

  return null;
}

function trechosDoTopico(topico: TopicoOrdem2, termoNorm: string): string[] {
  const blocos = topico.texto.split(/\n(?=##\s)/);
  const achados: string[] = [];
  for (const b of blocos) {
    if (!normalizar(b).includes(termoNorm)) continue;
    const linhas = b.trim().split('\n');
    const cab = linhas[0] ?? '';
    const matchLinha = linhas.find(l => normalizar(l).includes(termoNorm)) ?? '';
    achados.push(cortar(`${cab}: ${matchLinha}`, 160));
    if (achados.length >= 2) break;
  }
  return achados;
}

function erro(texto: string) {
  return { isError: true as const, content: [{ type: 'text' as const, text: texto }] };
}

function ok(texto: string) {
  return { content: [{ type: 'text' as const, text: texto }] };
}

export async function consultarOrdem2(
  args: Record<string, unknown> = {},
  opcoes: OpcoesConsultaOrdem2 = {},
): Promise<ResultadoConsultaOrdem2> {
  const pastaRegras = opcoes.pastaRegras ?? CAMINHO_REGRAS_ORDEM2_PADRAO;
  const pastaDossie = opcoes.pastaDossie ?? CAMINHO_DOSSIE_ORDEM2_PADRAO;
  const topicos = lerTopicosOrdem2(pastaRegras);

  const topicoArg = args.topico;
  const catalogoArg = typeof args.catalogo === 'string' ? args.catalogo.trim() : '';
  const buscaArg = typeof args.busca === 'string' ? args.busca.trim() : '';
  const detalhe = args.detalhe === true;
  const limiteArg = typeof args.limite === 'number' && Number.isFinite(args.limite)
    ? Math.max(1, Math.min(30, Math.floor(args.limite)))
    : undefined;

  // 1. Sem argumentos → índice compacto (~700 chars)
  const temTopico = topicoArg !== undefined && topicoArg !== null && topicoArg !== '' && (!Array.isArray(topicoArg) || topicoArg.length > 0);
  if (!temTopico && !catalogoArg && !buscaArg) {
    const linhasTopicos = topicos.length > 0
      ? topicos.map(t => `- \`${t.nome}\`: ${t.resumo}`).join('\n')
      : '(nenhum tópico de regra encontrado)';
    const linhasCatalogos = CATALOGOS_ORDEM2.join(', ');
    return ok(
      `# Índice do Sistema Ordem 2\n\n` +
      `## Tópicos de Regras (passe \`topico\`, até 3 por chamada)\n${linhasTopicos}\n\n` +
      `## Catálogos do Dossiê (passe \`catalogo\`, opcionalmente \`busca\` e \`detalhe: true\`)\n` +
      `${linhasCatalogos}\n\n` +
      `Dica: para achar algo específico sem saber onde está, passe só \`busca\` (ex.: \`{ "busca": "pavor" }\`).`,
    );
  }

  // 2. Consulta de tópico(s) de regras
  if (temTopico) {
    const pedidos: unknown[] = Array.isArray(topicoArg) ? topicoArg : [topicoArg];
    if (pedidos.length > 3) {
      return erro(`Peça no máximo 3 tópicos por vez. Disponíveis: ${topicos.map(t => t.nome).join(', ')}.`);
    }
    const achados: TopicoOrdem2[] = [];
    for (const p of pedidos) {
      const nome = typeof p === 'string' ? p.trim() : '';
      const hit = topicos.find(t => t.nome === nome);
      if (!hit) {
        return erro(`Tópico "${String(p)}" não existe. Disponíveis: ${topicos.map(t => t.nome).join(', ')}.`);
      }
      achados.push(hit);
    }
    const texto = achados.map(t => t.texto.trim()).join('\n\n---\n\n');
    return ok(texto);
  }

  const dados = await carregarDadosDossie(pastaDossie);

  // 3. Consulta de catálogo específico
  if (catalogoArg) {
    if (!CATALOGOS_ORDEM2.includes(catalogoArg as NomeCatalogoOrdem2)) {
      return erro(`Catálogo "${catalogoArg}" inválido. Disponíveis: ${CATALOGOS_ORDEM2.join(', ')}.`);
    }
    const itens = extrairCatalogo(catalogoArg as NomeCatalogoOrdem2, dados);
    if (!itens) {
      return erro(`Catálogo "${catalogoArg}" indisponível (arquivos do Dossiê não encontrados em ${pastaDossie}).`);
    }
    const termoNorm = buscaArg ? normalizar(buscaArg) : '';
    const filtrados = termoNorm
      ? itens.filter(i => normalizar(i.buscaTexto).includes(termoNorm))
      : itens;
    const limite = limiteArg ?? 15;
    const pagina = filtrados.slice(0, limite);
    const mostrarDetalhe = detalhe || (termoNorm.length > 0 && filtrados.length <= 5);

    if (pagina.length === 0) {
      return ok(`Nenhum item encontrado em \`${catalogoArg}\` para "${buscaArg}" (total no catálogo: ${itens.length}).`);
    }

    const cabecalho = `Catálogo \`${catalogoArg}\`: ${pagina.length} de ${filtrados.length} item(ns)${buscaArg ? ` para "${buscaArg}"` : ''}.`;
    if (mostrarDetalhe) {
      return ok(`${cabecalho}\n\n${JSON.stringify(pagina.map(i => i.completo), null, 2)}`);
    }
    const listaCompacta = pagina.map(i => `- **${i.nome}** (\`${i.id}\`): ${i.resumo}`).join('\n');
    const rodape = filtrados.length > pagina.length
      ? `\n\n_(Mostrando ${pagina.length}/${filtrados.length}. Use \`busca\` ou \`limite\` para filtrar, ou \`detalhe: true\` para texto completo.)_`
      : `\n\n_(Modo compacto. Use \`detalhe: true\` ou \`busca\` para ver texto completo.)_`;
    return ok(`${cabecalho}\n\n${listaCompacta}${rodape}`);
  }

  // 4. Busca global (regras + catálogos)
  const termoNorm = normalizar(buscaArg);
  const limite = limiteArg ?? 10;
  const partes: string[] = [];

  const hitsRegras: string[] = [];
  for (const t of topicos) {
    if (!normalizar(t.texto).includes(termoNorm) && !normalizar(t.nome).includes(termoNorm)) continue;
    const trechos = trechosDoTopico(t, termoNorm);
    hitsRegras.push(`- **topico: \`${t.nome}\`** (${t.resumo})${trechos.length ? `\n  - ${trechos.join('\n  - ')}` : ''}`);
  }
  if (hitsRegras.length > 0) {
    partes.push(`## Regras (${hitsRegras.length} tópico(s) — abra com \`topico\`)\n${hitsRegras.slice(0, limite).join('\n')}`);
  }

  const hitsCatalogo: Array<{ cat: NomeCatalogoOrdem2; item: ItemNormalizado }> = [];
  for (const cat of CATALOGOS_ORDEM2) {
    const itens = extrairCatalogo(cat, dados);
    if (!itens) continue;
    for (const item of itens) {
      if (normalizar(item.buscaTexto).includes(termoNorm)) {
        hitsCatalogo.push({ cat, item });
      }
    }
  }

  if (hitsCatalogo.length > 0) {
    const pagina = hitsCatalogo.slice(0, limite);
    if (detalhe || hitsCatalogo.length <= 3) {
      partes.push(
        `## Catálogo (${pagina.length} de ${hitsCatalogo.length} resultado(s))\n` +
        JSON.stringify(pagina.map(h => ({ catalogo: h.cat, ...h.item.completo })), null, 2),
      );
    } else {
      const linhas = pagina.map(h => `- [\`${h.cat}\`] **${h.item.nome}** (\`${h.item.id}\`): ${h.item.resumo}`).join('\n');
      partes.push(
        `## Catálogo (${pagina.length} de ${hitsCatalogo.length} resultado(s) — refine com \`catalogo\` + \`busca\` ou \`detalhe: true\`)\n${linhas}`,
      );
    }
  }

  if (partes.length === 0) {
    return ok(`Nada encontrado no sistema Ordem 2 para "${buscaArg}". Chame \`ordem2_consultar {}\` para ver o índice.`);
  }

  return ok(`Resultados para "${buscaArg}":\n\n${partes.join('\n\n')}`);
}
