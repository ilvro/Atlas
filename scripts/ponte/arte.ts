import fs from 'node:fs';
import path from 'node:path';
import { MAX_IMAGEM_ATELIE, tipoDaImagem, type PontaParaImagem, type TipoImagem } from './imagens.ts';

export const MODELO_IMAGEM_PADRAO = 'gemini-2.5-flash-image';

export const PROPORCOES_DE_ARTE = ['1:1', '4:3', '3:4', '16:9', '9:16'] as const;
export type ProporcaoDeArte = (typeof PROPORCOES_DE_ARTE)[number];

export interface EstiloDeArteSpec {
  readonly prompt: string;
  readonly tintaNoPapel: boolean;
}

export const ESTILOS_DE_ARTE: Record<string, EstiloDeArteSpec> = {
  'bico-de-pena': {
    prompt: 'black ink pen and crosshatching illustration on pure plain white background, no borders, no text, vintage field journal sketch style',
    tintaNoPapel: true,
  },
  'mapa-pergaminho': {
    prompt: 'hand-drawn historical cartographic map in dark sepia ink on plain white paper background, top-down fantasy/expedition route sketch, clean high-contrast ink lines, no modern labels',
    tintaNoPapel: true,
  },
  'diagrama-tecnico': {
    prompt: 'technical blueprint/mechanical/astronomical pen-and-ink diagram on pure white background, fine ink linework, antique treatise aesthetic',
    tintaNoPapel: true,
  },
  'gravura-antiga': {
    prompt: 'antique woodcut / copperplate engraving illustration on plain white background, high contrast dark ink hatching',
    tintaNoPapel: true,
  },
  'rabisco-lapis': {
    prompt: 'rough graphite pencil field sketch on plain white background, hasty hand-drawn lines, notebook doodle aesthetic',
    tintaNoPapel: true,
  },
  'foto-antiga': {
    prompt: 'vintage archival photograph, authentic period lighting, slight film grain, documentary evidence photo',
    tintaNoPapel: false,
  },
  'aquarela-gasta': {
    prompt: 'muted antique watercolor and ink wash illustration on plain white background, soft weathered pigments',
    tintaNoPapel: true,
  },
};

export const NOMES_ESTILOS_DE_ARTE = Object.keys(ESTILOS_DE_ARTE);

export const DESCRICAO_ILUSTRACAO_GERAR =
  'Gera ou recria ilustração sob medida para um handout do Ateliê (campo, layerId ou nova camada), fundindo o traço no papel.';

export const ESQUEMA_ILUSTRACAO_GERAR = {
  type: 'object' as const,
  properties: {
    id: { type: 'string', description: 'Id do documento no Ateliê (atelie_documentos_listar).' },
    prompt: { type: 'string', description: 'Descrição detalhada da cena, mapa, objeto ou diagrama.' },
    estilo: {
      type: 'string',
      enum: NOMES_ESTILOS_DE_ARTE,
      description: 'Estilo visual do handout (padrão bico-de-pena).',
    },
    proporcao: {
      type: 'string',
      enum: [...PROPORCOES_DE_ARTE],
      description: 'Proporção da imagem (padrão 1:1).',
    },
    campo: { type: 'string', description: 'Rótulo ou layerId do campo de imagem a preencher/substituir.' },
    layerId: { type: 'string', description: 'Id da camada de imagem existente para recriar/substituir.' },
    novaCamada: {
      anyOf: [
        { type: 'boolean' },
        {
          type: 'object',
          properties: {
            onde: { type: 'string', description: 'Posição na página (centro, topo, canto-sup-dir, livre…).' },
            tamanho: {
              anyOf: [{ type: 'string' }, { type: 'number', minimum: 0.03, maximum: 1 }],
              description: 'Lado maior: pequeno, medio, grande ou fração 0,03..1.',
            },
            xRel: { type: 'number', description: 'Posição X em fração 0..1 da página.' },
            yRel: { type: 'number', description: 'Posição Y em fração 0..1 da página.' },
            larguraRel: { type: 'number', exclusiveMinimum: 0, maximum: 1, description: 'Largura em fração 0..1 da página.' },
            alturaRel: { type: 'number', exclusiveMinimum: 0, maximum: 1, description: 'Altura em fração 0..1 da página.' },
            rotacao: { type: 'number', minimum: -360, maximum: 360, description: 'Rotação em graus (-360 a 360).' },
            moldura: { type: 'string', enum: ['nenhuma', 'polaroide', 'serrilhada'], description: 'Moldura opcional em volta da imagem.' },
            presa: { type: 'string', enum: ['nenhuma', 'fita', 'clipe', 'cantoneiras', 'alfinete'], description: 'Fixação opcional (fita, clipe, alfinete…).' },
            nome: { type: 'string', description: 'Nome da nova camada.' },
          },
          additionalProperties: false,
        },
      ],
      description: 'true ou objeto de posição para criar nova camada de imagem.',
    },
    onde: { type: 'string', description: 'Posição na página (centro, topo, canto-sup-dir, livre…).' },
    tamanho: {
      anyOf: [{ type: 'string' }, { type: 'number', minimum: 0.03, maximum: 1 }],
      description: 'Lado maior: pequeno, medio, grande ou fração 0,03..1.',
    },
    rotacao: { type: 'number', minimum: -360, maximum: 360, description: 'Rotação em graus (-360 a 360).' },
    moldura: { type: 'string', enum: ['nenhuma', 'polaroide', 'serrilhada'], description: 'Moldura opcional em volta da imagem.' },
    presa: { type: 'string', enum: ['nenhuma', 'fita', 'clipe', 'cantoneiras', 'alfinete'], description: 'Fixação opcional (fita, clipe, alfinete…).' },
    nome: { type: 'string', description: 'Nome da camada criada ou atualizada.' },
    tintaNoPapel: { type: 'boolean', description: 'Remove fundo claro e funde no papel (padrão por estilo).' },
    ver: { type: 'boolean', description: 'Devolve também a imagem atualizada do documento.' },
  },
  required: ['id', 'prompt'],
  additionalProperties: false,
};

export interface NovaCamadaArte {
  onde?: string;
  tamanho?: string | number;
  xRel?: number;
  yRel?: number;
  larguraRel?: number;
  alturaRel?: number;
  rotacao?: number;
  moldura?: string;
  presa?: string;
  nome?: string;
}

export interface OpcoesGerarIlustracao {
  id: string;
  prompt: string;
  estilo?: string;
  proporcao?: string;
  campo?: string;
  layerId?: string;
  novaCamada?: boolean | NovaCamadaArte;
  onde?: string;
  tamanho?: string | number;
  rotacao?: number;
  moldura?: string;
  presa?: string;
  nome?: string;
  tintaNoPapel?: boolean;
  ver?: boolean;
}

export interface DepsGerarIlustracao {
  fetch?: typeof globalThis.fetch;
  env?: Record<string, string | undefined>;
  envPaths?: string[];
  pastaCache?: string;
  agora?: () => Date;
}

export interface ResultadoGerarIlustracao {
  arquivo: string;
  modelo: string;
  estilo: string;
  proporcao: ProporcaoDeArte;
  tintaNoPapel: boolean;
  resposta: Record<string, unknown>;
  vista?: { dados: string; mime: string };
}

const raizAtlas = path.resolve(import.meta.dirname, '..', '..');
export const PASTA_CACHE_ARTE_PADRAO = path.join(raizAtlas, '.ponte', 'arte');

function norm(v: string): string {
  return String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Lê um arquivo `.env` simples (`KEY=value`, suportando aspas e `export KEY=value`). */
export function lerArquivoEnv(caminho: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!fs.existsSync(caminho)) return out;
  let texto: string;
  try {
    texto = fs.readFileSync(caminho, 'utf8');
  } catch {
    return out;
  }
  for (const linhaBruta of texto.split(/\r?\n/)) {
    const linha = linhaBruta.trim();
    if (!linha || linha.startsWith('#')) continue;
    const semExport = linha.startsWith('export ') ? linha.slice(7).trim() : linha;
    const idx = semExport.indexOf('=');
    if (idx <= 0) continue;
    const chave = semExport.slice(0, idx).trim();
    let valor = semExport.slice(idx + 1).trim();
    if ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'"))) {
      valor = valor.slice(1, -1);
    }
    if (chave) out[chave] = valor;
  }
  return out;
}

/** Lê `GEMINI_API_KEY` (ou `GOOGLE_API_KEY`) e `ATELIE_IMAGE_MODEL` do ambiente ou de `.env` local. */
export function lerConfiguracaoDeArte(deps: Pick<DepsGerarIlustracao, 'env' | 'envPaths'> = {}): { apiKey: string; modelo: string } {
  const envBase = deps.env ?? process.env;
  const caminhosEnv = deps.envPaths ?? [
    path.join(raizAtlas, '.env'),
    path.resolve(raizAtlas, '..', '.env'),
  ];

  let merged: Record<string, string | undefined> = {};
  // Arquivos menos específicos primeiro, depois os mais específicos e por fim `envBase`
  for (const p of [...caminhosEnv].reverse()) {
    merged = { ...merged, ...lerArquivoEnv(p) };
  }
  for (const [k, v] of Object.entries(envBase)) {
    if (v !== undefined && v !== '') merged[k] = v;
  }

  const apiKey = (
    envBase.GEMINI_API_KEY ||
    envBase.GOOGLE_API_KEY ||
    merged.GEMINI_API_KEY ||
    merged.GOOGLE_API_KEY ||
    ''
  ).trim();
  const modelo = (envBase.ATELIE_IMAGE_MODEL || merged.ATELIE_IMAGE_MODEL || MODELO_IMAGEM_PADRAO).trim() || MODELO_IMAGEM_PADRAO;

  if (!apiKey) {
    throw new Error(
      'Nenhuma chave de API de imagem configurada (GEMINI_API_KEY ou GOOGLE_API_KEY). ' +
      'Defina GEMINI_API_KEY no ambiente ou em um arquivo .env na raiz do Atlas (ou da pasta Projects) — nunca commite a chave. ' +
      'Como alternativa imediata sem API externa, use atelie_desenho_acrescentar (SVG sanitizado ou traços de pincel).',
    );
  }

  return { apiKey, modelo };
}

/** Monta o prompt final combinando o pedido, o preset de estilo e a proporção. */
export function montarPromptDeArte(
  prompt: string,
  estilo = 'bico-de-pena',
  proporcao = '1:1',
): { promptFinal: string; estilo: string; proporcao: ProporcaoDeArte; tintaNoPapelPadrao: boolean } {
  const descricao = String(prompt ?? '').trim();
  if (!descricao) throw new Error('Parâmetro "prompt" é obrigatório.');

  const chaveEstilo = norm(estilo || 'bico-de-pena');
  const spec = ESTILOS_DE_ARTE[chaveEstilo];
  if (!spec) {
    throw new Error(`Estilo "${estilo}" não existe. Use: ${NOMES_ESTILOS_DE_ARTE.join(', ')}.`);
  }

  const prop = String(proporcao || '1:1').trim() as ProporcaoDeArte;
  if (!PROPORCOES_DE_ARTE.includes(prop)) {
    throw new Error(`Proporção "${proporcao}" inválida. Use: ${PROPORCOES_DE_ARTE.join(', ')}.`);
  }

  const promptFinal = `${descricao}. ${spec.prompt}. Aspect ratio ${prop}. No watermarks, no modern UI.`;
  return {
    promptFinal,
    estilo: chaveEstilo,
    proporcao: prop,
    tintaNoPapelPadrao: spec.tintaNoPapel,
  };
}

function extrairErroApi(texto: string, status: number): string {
  try {
    const j = JSON.parse(texto) as { error?: { message?: string } };
    if (j?.error?.message) return `API de imagem retornou HTTP ${status}: ${j.error.message}`;
  } catch {
    // segue com texto bruto truncado
  }
  const resumo = texto.replace(/\s+/g, ' ').trim().slice(0, 200);
  return `API de imagem retornou HTTP ${status}${resumo ? `: ${resumo}` : ''}`;
}

async function chamarApiDeImagem(
  promptFinal: string,
  proporcao: ProporcaoDeArte,
  config: { apiKey: string; modelo: string },
  fetchFn: typeof globalThis.fetch,
): Promise<{ bytes: Buffer; mime: TipoImagem }> {
  const ehImagen = config.modelo.toLowerCase().startsWith('imagen-');
  const endpoint = ehImagen
    ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.modelo)}:predict`
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.modelo)}:generateContent`;

  const corpo = ehImagen
    ? {
        instances: [{ prompt: promptFinal }],
        parameters: { sampleCount: 1, aspectRatio: proporcao },
      }
    : {
        contents: [{ parts: [{ text: promptFinal }] }],
        generationConfig: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: proporcao },
        },
      };

  const resp = await fetchFn(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': config.apiKey,
    },
    body: JSON.stringify(corpo),
  });

  if (!resp.ok) {
    const erroCorpo = await resp.text().catch(() => '');
    throw new Error(extrairErroApi(erroCorpo, resp.status));
  }

  const dados = (await resp.json()) as Record<string, unknown>;
  let base64: string | undefined;

  if (ehImagen) {
    const preds = dados.predictions as Array<{ bytesBase64Encoded?: string }> | undefined;
    base64 = preds?.[0]?.bytesBase64Encoded;
  } else {
    const candidates = dados.candidates as Array<{
      content?: {
        parts?: Array<{
          inlineData?: { data?: string; mimeType?: string };
          inline_data?: { data?: string; mime_type?: string };
        }>;
      };
    }> | undefined;
    for (const c of candidates ?? []) {
      for (const p of c.content?.parts ?? []) {
        const inline = p.inlineData ?? p.inline_data;
        if (inline?.data) {
          base64 = inline.data;
          break;
        }
      }
      if (base64) break;
    }
  }

  if (!base64) {
    throw new Error(`A API de imagem (${config.modelo}) não retornou dados de imagem na resposta.`);
  }

  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length === 0) throw new Error('A imagem retornada pela API está vazia.');
  if (bytes.length > MAX_IMAGEM_ATELIE) {
    throw new Error(`A imagem gerada excede o limite de 15 MB (${(bytes.length / (1024 * 1024)).toFixed(1)} MB).`);
  }

  const mime = tipoDaImagem(bytes);
  if (!mime) {
    throw new Error('A API retornou bytes que não são PNG, JPEG nem WebP válidos.');
  }
  return { bytes, mime };
}

function slugDe(texto: string): string {
  const s = norm(texto).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return s || 'ilustracao';
}

function salvarEmCache(bytes: Buffer, mime: TipoImagem, prompt: string, pastaCache: string, data: Date): string {
  fs.mkdirSync(pastaCache, { recursive: true });
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  const stamp = [
    data.getUTCFullYear(),
    pad(data.getUTCMonth() + 1),
    pad(data.getUTCDate()),
    '-',
    pad(data.getUTCHours()),
    pad(data.getUTCMinutes()),
    pad(data.getUTCSeconds()),
    '-',
    pad(data.getUTCMilliseconds(), 3),
  ].join('');
  const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
  const arquivo = path.join(pastaCache, `${stamp}-${slugDe(prompt)}.${ext}`);
  fs.writeFileSync(arquivo, bytes);
  return arquivo;
}

/**
 * Gera uma ilustração sob medida para um handout do Ateliê, salva em cache local,
 * envia ao Ateliê via `atelie_imagem_receber` e opcionalmente retorna a imagem do documento (`ver: true`).
 */
export async function gerarIlustracao(
  ponta: PontaParaImagem,
  opcoes: OpcoesGerarIlustracao,
  deps: DepsGerarIlustracao = {},
): Promise<ResultadoGerarIlustracao> {
  const id = String(opcoes.id ?? '').trim();
  if (!id) throw new Error('Parâmetro "id" é obrigatório.');

  const temCampo = typeof opcoes.campo === 'string' && opcoes.campo.trim() !== '';
  const temLayerId = typeof opcoes.layerId === 'string' && opcoes.layerId.trim() !== '';
  const temNovaCamada = opcoes.novaCamada !== undefined && opcoes.novaCamada !== false;
  if (temCampo && temLayerId) {
    throw new Error('Passe "campo" ou "layerId", não ambos.');
  }
  if ((temCampo || temLayerId) && temNovaCamada) {
    throw new Error('Não combine "novaCamada" com "campo" ou "layerId".');
  }

  const montado = montarPromptDeArte(opcoes.prompt, opcoes.estilo, opcoes.proporcao);
  const config = lerConfiguracaoDeArte(deps);

  const atelieConectado =
    ponta.conectada() &&
    (ponta.apps().atelie !== undefined || ponta.ativas().some(f => f.nome.startsWith('atelie_')));
  if (!atelieConectado) {
    throw new Error(
      'o Ateliê não está conectado à ponte: abra o Ateliê pela Mesa (mesa_abrir_apps com "atelie") e tente de novo',
    );
  }

  const fetchFn = deps.fetch ?? globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    throw new Error('fetch global não está disponível neste ambiente.');
  }

  const { bytes, mime } = await chamarApiDeImagem(montado.promptFinal, montado.proporcao, config, fetchFn);
  const pastaCache = deps.pastaCache ?? PASTA_CACHE_ARTE_PADRAO;
  const arquivo = salvarEmCache(bytes, mime, opcoes.prompt, pastaCache, (deps.agora ?? (() => new Date()))());

  const tintaNoPapel = opcoes.tintaNoPapel ?? montado.tintaNoPapelPadrao;
  const payload: Record<string, unknown> = {
    id,
    imagem: bytes.toString('base64'),
    tipo: mime,
    tintaNoPapel,
  };

  if (temCampo) {
    payload.campo = opcoes.campo!.trim();
  } else if (temLayerId) {
    payload.layerId = opcoes.layerId!.trim();
  } else {
    payload.novaCamada = opcoes.novaCamada ?? true;
  }

  if (opcoes.onde !== undefined) payload.onde = opcoes.onde;
  if (opcoes.tamanho !== undefined) payload.tamanho = opcoes.tamanho;
  if (opcoes.rotacao !== undefined) payload.rotacao = opcoes.rotacao;
  if (opcoes.moldura !== undefined) payload.moldura = opcoes.moldura;
  if (opcoes.presa !== undefined) payload.presa = opcoes.presa;
  if (opcoes.nome !== undefined) payload.nome = opcoes.nome;

  const resp = await ponta.chamar('atelie_imagem_receber', payload);
  if (!resp.ok) throw new Error(resp.erro);

  const texto = resp.conteudo.map(c => (c.tipo === 'texto' ? c.texto ?? '' : '')).join('');
  let resposta: Record<string, unknown>;
  try {
    const parsed = JSON.parse(texto);
    resposta = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : { definido: true, resposta: parsed };
  } catch {
    resposta = { definido: true, resposta: texto };
  }

  let vista: { dados: string; mime: string } | undefined;
  if (opcoes.ver === true) {
    const respVer = await ponta.chamar('atelie_documento_ver', { id });
    if (respVer.ok) {
      const img = respVer.conteudo.find(c => c.tipo === 'imagem' && typeof c.dados === 'string' && typeof c.mime === 'string');
      if (img && img.dados && img.mime) {
        vista = { dados: img.dados, mime: img.mime };
      }
    }
  }

  return {
    arquivo,
    modelo: config.modelo,
    estilo: montado.estilo,
    proporcao: montado.proporcao,
    tintaNoPapel,
    resposta,
    ...(vista ? { vista } : {}),
  };
}
