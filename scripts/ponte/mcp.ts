/**
 * Servidor MCP (stdio) da ponte do assistente, só desenvolvimento. O app do Claude lança este processo; ele fala MCP
 * por stdin/stdout e repassa tudo para a ponte do mesa-dev (/__ponte). Stdout é só do protocolo: logs vão para stderr.
 */
import fs from 'node:fs';
import path from 'node:path';
import { WebSocket } from 'ws';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { lerMensagem, appDoPrefixo } from './protocolo.ts';
import type { AppConectado, Conteudo, FerramentaDoApp, Resultado, AnotacoesDaFerramenta } from './protocolo.ts';
import { definirImagemNoAtelie } from './imagens.ts';
import { gerarIlustracao, DESCRICAO_ILUSTRACAO_GERAR, ESQUEMA_ILUSTRACAO_GERAR, type NovaCamadaArte } from './arte.ts';
import { registrarUso, lerUso, gravarUso, CAMINHO_USO_PADRAO } from './uso.ts';
import { ehSempre, ehDestrutiva, indiceSobDemanda, sugerirNomes } from './niveis.ts';
import { listarImagens, lerImagem, reescreverImagensDoQuadro, LADO_MAX_MINIATURA } from './arquivos.ts';
import { lerPreset, adicionarAoPreset, abrirPresetNaJukebox } from './presets.ts';
import { consultarOrdem2 } from './ordem2.ts';

export const ATRASOS_MS = [1000, 2000, 5000, 10000];
export const PRAZO_DA_CHAMADA_MS = 50_000;
export const PRAZOS_ESPECIAIS_MS: Record<string, number> = { atlas_momento_testar: 120_000 };

export function erroDePrazo(ferramenta: string, prazoMs: number): string {
  const s = Math.round(prazoMs / 1000);
  if (ehLeitura(ferramenta)) {
    return `"${ferramenta}" não respondeu em ${s} s; tente de novo.`;
  }
  return `"${ferramenta}" não respondeu em ${s} s. A operação pode ter sido feita mesmo assim: confira com a ferramenta de leitura (ex.: atlas_mapa_ler, campanha_ler) antes de repetir.`;
}

/** Raiz do Atlas, a partir deste arquivo (o app do Claude lança o processo de qualquer pasta). */
const raiz = path.resolve(import.meta.dirname, '..', '..');
export const CAMINHO_CACHE_PADRAO = path.join(raiz, '.ponte', 'ferramentas.json');
export const CAMINHO_CATALOGO_BASE_PADRAO = path.join(raiz, 'scripts', 'ponte', 'catalogo-base.json');

export interface PontaOpcoes {
  url: string;
  /** Lê o token atual (muda a cada partida do mesa-dev); pode lançar se o arquivo não existe. */
  lerToken: () => string;
  arquivoDoCache?: string;
  arquivoDoCatalogoBase?: string;
  aoMudar?: () => void;
  atrasosMs?: number[];
  prazoMs?: number;
}

export interface Ponta {
  conectada: () => boolean;
  motivo: () => 'sem-servidor' | 'token-invalido' | null;
  /** Ferramentas ativas nas abas abertas agora. */
  ativas: () => FerramentaDoApp[];
  /** Informações dos apps conectados agora ({ armazenamento, onde }). */
  apps: () => Record<string, AppConectado>;
  /** Aviso de armazenamentos diferentes entre os apps abertos, ou `null`. */
  avisoArmazenamento: () => string | null;
  /** Catálogo persistente completo (cache mais o que está registrado agora). */
  catalogo: () => FerramentaDoApp[];
  origemHttp: () => string;
  chamar: (ferramenta: string, args: Record<string, unknown>, prazoMs?: number) => Promise<Resultado>;
  fechar: () => void;
}

export function carregarCache(caminho?: string): Map<string, FerramentaDoApp> {
  const mapa = new Map<string, FerramentaDoApp>();
  if (!caminho) return mapa;
  try {
    if (fs.existsSync(caminho)) {
      const conteudo = fs.readFileSync(caminho, 'utf8');
      const dados = JSON.parse(conteudo);
      if (Array.isArray(dados)) {
        for (const item of dados) {
          if (item && typeof item.nome === 'string' && typeof item.app === 'string') {
            mapa.set(item.nome, item as FerramentaDoApp);
          }
        }
      }
    }
  } catch (e) {
    console.error('[mesa-mcp] aviso: erro ao ler cache de ferramentas:', e);
  }
  return mapa;
}

export function salvarCache(caminho: string | undefined, mapa: Map<string, FerramentaDoApp>): void {
  if (!caminho) return;
  try {
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    fs.writeFileSync(caminho, JSON.stringify([...mapa.values()], null, 2), 'utf8');
  } catch (e) {
    console.error('[mesa-mcp] aviso: erro ao salvar cache de ferramentas:', e);
  }
}

export function assinaturaDoCatalogo(catalogo: Map<string, FerramentaDoApp>): string {
  const chaves = [...catalogo.keys()].sort();
  const obj = chaves.map(k => {
    const f = catalogo.get(k)!;
    return { nome: f.nome, descricao: f.descricao, esquema: f.esquema, app: f.app, anotacoes: f.anotacoes };
  });
  return JSON.stringify(obj);
}

export function extrairOrigemHttp(urlWs: string): string {
  try {
    const u = new URL(urlWs);
    const proto = u.protocol === 'wss:' ? 'https:' : 'http:';
    return `${proto}//${u.host}`;
  } catch {
    return 'http://127.0.0.1:5100';
  }
}

export function nomeLegivelDoApp(app: string): string {
  const nomes: Record<string, string> = {
    atlas: 'Atlas',
    mesa: 'Mesa',
    atelie: 'Ateliê',
    dossie: 'Dossiê',
    jukebox: 'Jukebox',
    tabletop: 'Tabletop',
  };
  return nomes[app] ?? (app.charAt(0).toUpperCase() + app.slice(1));
}

function formatarNomesEmPortugues(nomes: string[]): string {
  if (nomes.length === 0) return '';
  if (nomes.length === 1) return nomes[0]!;
  if (nomes.length === 2) return `${nomes[0]} e ${nomes[1]}`;
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

/**
 * Se houver mais de um armazenamento diferente entre os apps abertos, gera o aviso para Claude e o mestre.
 * Apps sem armazenamento declarado são tratados como lugar desconhecido, sem disparar aviso falso.
 */
export function gerarAvisoArmazenamento(
  apps: Record<string, AppConectado>,
  appsAbertos?: Iterable<string>,
): string | null {
  const chaves = appsAbertos ? [...appsAbertos] : Object.keys(apps);
  const entradas = chaves
    .map(app => ({ app, info: apps[app] }))
    .filter((x): x is { app: string; info: AppConectado } => Boolean(x.info && typeof x.info.armazenamento === 'string' && x.info.armazenamento.trim() !== ''));

  const ids = new Set(entradas.map(x => x.info.armazenamento));
  if (ids.size <= 1) return null;

  const nomes = formatarNomesEmPortugues(entradas.map(x => nomeLegivelDoApp(x.app)));
  const detalhes = entradas.map(x => `${x.app}: ${x.info.onde ?? 'outro navegador'}`).join('; ');
  return `${nomes} estão em lugares com dados separados: ${detalhes}; feche um deles.`;
}

export function erroAppFechado(app: string, origem = 'http://127.0.0.1:5100'): string {
  const info: Record<string, { rotulo: string; caminho: string; artigo: string; temAbrirApps?: boolean }> = {
    atlas: { rotulo: 'Atlas', caminho: 'Atlas', artigo: 'O', temAbrirApps: true },
    mesa: { rotulo: 'Mesa', caminho: 'Mesa', artigo: 'A', temAbrirApps: false },
    atelie: { rotulo: 'Ateliê', caminho: 'Atelie', artigo: 'O', temAbrirApps: true },
    dossie: { rotulo: 'Dossiê', caminho: 'Dossie', artigo: 'O', temAbrirApps: true },
    ficha: { rotulo: 'Dossiê', caminho: 'Dossie', artigo: 'O', temAbrirApps: true },
    jukebox: { rotulo: 'Jukebox', caminho: 'Jukebox', artigo: 'O', temAbrirApps: true },
    tabletop: { rotulo: 'Tabletop', caminho: 'Tabletop', artigo: 'O', temAbrirApps: true },
  };
  const dados = info[app] ?? { rotulo: app, caminho: app, artigo: 'O', temAbrirApps: true };
  const base = origem.replace(/\/+$/, '');
  const url = `${base}/${dados.caminho}/`;
  const sufixoAbrir = dados.temAbrirApps ? ' (ou peça mesa_abrir_apps)' : '';
  const verbo = dados.artigo === 'A' ? 'Abra-a' : 'Abra-o';
  return `${dados.artigo} ${dados.rotulo} não está abert${dados.artigo === 'A' ? 'a' : 'o'}. ${verbo} em ${url}${sufixoAbrir} e tente de novo.`;
}

export function ehLeitura(nome: string): boolean {
  return (
    nome === 'ponte_estado' ||
    nome === 'plataforma_guia' ||
    nome === 'plataforma_ferramentas' ||
    nome === 'mesa_campanha_atual' ||
    nome === 'atlas_catalogo' ||
    nome === 'ordem2_consultar' ||
    nome.startsWith('campanha_') ||
    nome.endsWith('_ler') ||
    nome.endsWith('_listar') ||
    nome.endsWith('_o_que_vejo') ||
    nome.endsWith('_ver_mapa') ||
    nome.endsWith('_ver')
  );
}

export function ehCriacao(nome: string): boolean {
  return nome.endsWith('_criar');
}

export function anotacoesDaFerramenta(nome: string, declaradas?: AnotacoesDaFerramenta): { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean } {
  if (declaradas) {
    const res: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean } = {};
    if (typeof declaradas.leitura === 'boolean') res.readOnlyHint = declaradas.leitura;
    if (typeof declaradas.destrutiva === 'boolean') res.destructiveHint = declaradas.destrutiva;
    if (typeof declaradas.idempotente === 'boolean') res.idempotentHint = declaradas.idempotente;
    return res;
  }
  if (nome === 'atlas_remover') return { destructiveHint: true };
  if (nome === 'atlas_abrir' || nome === 'mesa_abrir_apps' || nome === 'atlas_momento_testar') {
    return { readOnlyHint: false, destructiveHint: false };
  }
  if (ehLeitura(nome)) return { readOnlyHint: true };
  if (ehCriacao(nome)) return { destructiveHint: false };
  return {};
}

/** Conexão com a ponte: reconecta em silêncio, relendo o token a cada tentativa. */
export function conectarNaPonte(op: PontaOpcoes): Ponta {
  const atrasos = op.atrasosMs ?? ATRASOS_MS;
  const caminhoBase = op.arquivoDoCatalogoBase ?? CAMINHO_CATALOGO_BASE_PADRAO;
  const base = carregarCache(caminhoBase);
  const caminhoCache = op.arquivoDoCache ?? CAMINHO_CACHE_PADRAO;
  const cache = carregarCache(caminhoCache);
  const catalogo = new Map<string, FerramentaDoApp>();
  for (const [k, v] of base) catalogo.set(k, v);
  for (const [k, v] of cache) catalogo.set(k, v);
  let ultimaAssinatura = assinaturaDoCatalogo(catalogo);

  let ws: WebSocket | null = null;
  let aberta = false;
  let motivo: 'sem-servidor' | 'token-invalido' | null = 'sem-servidor';
  let estadoLog: 'conectado' | 'token-recusado' | 'desconectado' | null = null;
  let ativas: FerramentaDoApp[] = [];
  let appsConectados: Record<string, AppConectado> = {};
  let tentativa = 0;
  let parado = false;
  let temporizador: ReturnType<typeof setTimeout> | null = null;
  let seq = 0;
  interface PendenteMcp {
    resolver: (r: Resultado) => void;
    timer: NodeJS.Timeout;
  }
  const pendentes = new Map<string, PendenteMcp>();

  const falharPendentes = (erro: string) => {
    for (const [id, p] of pendentes) {
      clearTimeout(p.timer);
      p.resolver({ tipo: 'resultado', id, ok: false, erro });
    }
    pendentes.clear();
  };
  const reagendar = () => {
    if (parado) return;
    const espera = atrasos[Math.min(tentativa, atrasos.length - 1)];
    tentativa++;
    temporizador = setTimeout(abrir, espera);
  };
  function abrir() {
    if (parado) return;
    let token: string;
    try {
      token = op.lerToken();
    } catch {
      motivo = 'sem-servidor';
      reagendar();
      return;
    }
    const socket = new WebSocket(op.url, { maxPayload: 100 * 1024 * 1024 });
    ws = socket;
    socket.on('open', () => { socket.send(JSON.stringify({ tipo: 'ola', token })); });
    socket.on('message', dados => {
      const m = lerMensagem(String(dados));
      if (!m) return;
      if (m.tipo === 'ferramentas') {
        aberta = true;
        motivo = null;
        tentativa = 0;
        ativas = m.lista;

        if (m.apps) {
          appsConectados = m.apps;
        } else {
          appsConectados = {};
          for (const f of m.lista) {
            if (!appsConectados[f.app]) {
              appsConectados[f.app] = {
                ...(f.armazenamento ? { armazenamento: f.armazenamento } : {}),
                onde: f.onde ?? 'outro navegador',
              };
            }
          }
        }

        // Ferramenta removida do código: sai do cache quando o app dela se registra sem ela.
        const appsAtivos = new Set(m.lista.map(f => f.app));
        for (const [nome, f] of catalogo) {
          if (nome === 'jukebox_preset_ler' || nome === 'jukebox_preset_adicionar' || nome === 'jukebox_preset_abrir' || nome === 'atelie_imagem_definir' || nome === 'atelie_ilustracao_gerar' || nome === 'arquivo_imagens' || nome === 'ordem2_consultar') continue;
          if (appsAtivos.has(f.app) && !m.lista.some(nova => nova.nome === nome)) {
            catalogo.delete(nome);
          }
        }

        // Incorpora / atualiza as ferramentas registradas no catálogo com dono estável.
        const porNome = new Map<string, FerramentaDoApp[]>();
        for (const f of m.lista) {
          const lista = porNome.get(f.nome);
          if (lista) lista.push(f);
          else porNome.set(f.nome, [f]);
        }

        for (const [nome, grupo] of porNome) {
          if (grupo.length === 1) {
            catalogo.set(nome, grupo[0]!);
          } else {
            const donoPrefixo = appDoPrefixo(nome);
            const porPrefixo = donoPrefixo ? grupo.find(f => f.app === donoPrefixo) : undefined;
            if (porPrefixo) {
              catalogo.set(nome, porPrefixo);
            } else {
              const atual = catalogo.get(nome);
              const noGrupo = atual ? grupo.find(f => f.app === atual.app) : undefined;
              catalogo.set(nome, noGrupo ?? grupo[0]!);
            }
          }
        }

        if (estadoLog !== 'conectado') {
          estadoLog = 'conectado';
          console.error(`[mesa-mcp] conectado à ponte (${appsAtivos.size} ${appsAtivos.size === 1 ? 'app' : 'apps'})`);
        }

        const novaAssinatura = assinaturaDoCatalogo(catalogo);
        if (novaAssinatura !== ultimaAssinatura) {
          ultimaAssinatura = novaAssinatura;
          salvarCache(caminhoCache, catalogo);
          op.aoMudar?.();
        }
      } else if (m.tipo === 'resultado') {
        const p = pendentes.get(m.id);
        if (p) {
          clearTimeout(p.timer);
          pendentes.delete(m.id);
          p.resolver(m);
        }
      }
    });
    socket.on('error', () => {
      motivo = 'sem-servidor';
    });
    socket.on('close', (code: number) => {
      if (ws !== socket) return;
      ws = null;
      aberta = false;
      ativas = [];
      appsConectados = {};
      if (code === 4401) {
        motivo = 'token-invalido';
        if (estadoLog !== 'token-recusado') {
          estadoLog = 'token-recusado';
          console.error('[mesa-mcp] token recusado pela ponte');
        }
      } else {
        motivo = 'sem-servidor';
        if (estadoLog !== 'desconectado') {
          estadoLog = 'desconectado';
          console.error('[mesa-mcp] desconectado da ponte');
        }
      }
      falharPendentes('A ponte caiu durante a chamada. Confira se o `npm run mesa-dev` ainda está rodando e tente de novo.');
      reagendar();
    });
  }
  abrir();

  const origemHttp = () => extrairOrigemHttp(op.url);

  return {
    conectada: () => aberta,
    motivo: () => motivo,
    ativas: () => ativas,
    apps: () => appsConectados,
    avisoArmazenamento: () => gerarAvisoArmazenamento(appsConectados),
    catalogo: () => [...catalogo.values()],
    origemHttp,
    chamar: (ferramenta, args, prazoMs) => new Promise<Resultado>(resolver => {
      if (!ws || !aberta) {
        const erro = motivo === 'token-invalido' ? TOKEN_INVALIDO : SEM_PONTE;
        resolver({ tipo: 'resultado', id: '', ok: false, erro });
        return;
      }
      const id = `m${++seq}`;
      const prazo = prazoMs ?? op.prazoMs ?? PRAZOS_ESPECIAIS_MS[ferramenta] ?? PRAZO_DA_CHAMADA_MS;
      const timer = setTimeout(() => {
        if (pendentes.has(id)) {
          pendentes.delete(id);
          resolver({
            tipo: 'resultado',
            id,
            ok: false,
            erro: erroDePrazo(ferramenta, prazo),
          });
        }
      }, prazo);

      pendentes.set(id, {
        resolver,
        timer,
      });
      ws.send(JSON.stringify({ tipo: 'chamar', id, ferramenta, args }));
    }),
    fechar: () => {
      parado = true;
      if (temporizador) clearTimeout(temporizador);
      falharPendentes('Servidor MCP encerrado.');
      ws?.terminate();
    },
  };
}

export const SEM_PONTE = 'A ponte não está conectada. Abra a Mesa pelo atalho do app de desktop, ou rode `npm run mesa-dev` no Atlas e abra http://127.0.0.1:5100/.';
export const TOKEN_INVALIDO = 'A ponte respondeu, mas recusou o token: outro `mesa-dev` ou outro atalho do desktop está rodando, ou o token mudou. Feche as cópias extras e reinicie o app do Claude se persistir.';

export const FERRAMENTA_ESTADO = {
  name: 'ponte_estado',
  description: 'Diz se a ponte com a plataforma está conectada e quais apps (abas abertas) e ferramentas estão disponíveis.',
  inputSchema: { type: 'object' as const, properties: {} },
  annotations: { readOnlyHint: true },
};

export const ESQUEMA_PRESET_LER = {
  type: 'object' as const,
  properties: {
    pasta: { type: 'string', description: 'Caminho da pasta do preset no disco.' },
  },
  required: ['pasta'],
  additionalProperties: false,
};

export const ESQUEMA_PRESET_ADICIONAR = {
  type: 'object' as const,
  properties: {
    pasta: { type: 'string', description: 'Caminho da pasta do preset no disco.' },
    arquivo: { type: 'string', description: 'Caminho do arquivo MP3 no disco.' },
    titulo: { type: 'string', description: 'Título legível da música (1 a 120 caracteres).' },
    generos: {
      type: 'array',
      items: { type: 'string', enum: ['fun', 'hopeful', 'mystery', 'suspense', 'horror', 'sfx'] },
      description: 'Gêneros: fun, hopeful, mystery, suspense, horror, sfx.',
    },
    tags: {
      type: 'array',
      items: { type: 'string', enum: ['ambient', 'investigation', 'event', 'battle', 'emotional'] },
      description: 'Tags: ambient, investigation, event, battle, emotional.',
    },
    grupo: { type: 'string', description: 'Nome da pasta/grupo dentro do preset (opcional).' },
    capa: { type: 'string', description: 'Caminho de imagem JPEG para a capa (opcional; usa padrão se omitida).' },
    criar: { type: 'boolean', description: 'Cria a pasta e o preset se não existirem (apenas em pasta vazia).' },
    substituir: { type: 'boolean', description: 'Sobrescreve se a música já existir no preset.' },
  },
  required: ['pasta', 'arquivo', 'titulo'],
  additionalProperties: false,
};

export const ESQUEMA_PRESET_ABRIR = {
  type: 'object' as const,
  properties: {
    pasta: { type: 'string', description: 'Caminho da pasta do preset no disco.' },
    forcar: { type: 'boolean', description: 'Descarta músicas não salvas na Jukebox.' },
  },
  required: ['pasta'],
  additionalProperties: false,
};

export const DESCRICAO_PRESET_ABRIR = 'Abre na Jukebox um preset do disco, para criar cenas com as músicas dele. Detalhes: plataforma_guia ferramentas-jukebox.';

export const FERRAMENTA_PRESET_ABRIR = {
  name: 'jukebox_preset_abrir',
  description: DESCRICAO_PRESET_ABRIR,
  inputSchema: ESQUEMA_PRESET_ABRIR,
  annotations: { destructiveHint: false },
};

export const ESQUEMA_IMAGEM_DEFINIR = {
  type: 'object' as const,
  properties: {
    id: { type: 'string', description: 'Id do documento (atelie_documentos_listar).' },
    campo: { type: 'string', description: 'Rótulo ou layerId do campo de imagem (atelie_documento_ler).' },
    layerId: { type: 'string', description: 'Id da camada de imagem existente para substituir.' },
    arquivo: { type: 'string', description: 'Caminho da imagem PNG, JPEG ou WebP no disco.' },
    tintaNoPapel: { type: 'boolean', description: 'Remove fundo claro e aplica multiply para fundir no papel.' },
    onde: { type: 'string', description: 'Posição na página ao inserir nova camada (centro, topo…).' },
    tamanho: {
      anyOf: [{ type: 'string' }, { type: 'number', minimum: 0.03, maximum: 1 }],
      description: 'Lado maior: pequeno, medio, grande ou fração 0,03..1.',
    },
    rotacao: { type: 'number', minimum: -360, maximum: 360, description: 'Rotação em graus (-360 a 360).' },
    moldura: { type: 'string', enum: ['nenhuma', 'polaroide', 'serrilhada'], description: 'Moldura: nenhuma, polaroide ou serrilhada.' },
    presa: { type: 'string', enum: ['nenhuma', 'fita', 'clipe', 'cantoneiras', 'alfinete'], description: 'Fixação: nenhuma, fita, clipe, cantoneiras ou alfinete.' },
    ver: { type: 'boolean', description: 'Devolve também a imagem atualizada do documento.' },
  },
  required: ['id', 'arquivo'],
  additionalProperties: false,
};

export { DESCRICAO_ILUSTRACAO_GERAR, ESQUEMA_ILUSTRACAO_GERAR };

export const ESQUEMA_ARQUIVO_IMAGENS = {
  type: 'object' as const,
  properties: {
    caminho: { type: 'string', description: 'Pasta ou PDF no disco (dentro das pastas permitidas).' },
    ver: { type: 'string', description: 'Id de uma imagem da lista: devolve a miniatura.' },
  },
  required: ['caminho'],
  additionalProperties: false,
};

export const DESCRICAO_ARQUIVO_IMAGENS = 'Lista as imagens de uma pasta ou de um PDF (ids para o `de` de quadro_inserir) e, com ver, mostra a miniatura. Use em PDFs e pastas de extras antes de transcrever um material.';

export const DESCRICAO_IMAGEM_DEFINIR = 'Define a imagem de um campo de imagem de um documento do Ateliê a partir de um arquivo (PNG, JPEG, WebP; até 15 MB). Detalhes: plataforma_guia ferramentas-atelie.';

export const FERRAMENTA_PRESET_LER = {
  name: 'jukebox_preset_ler',
  description: 'Lê músicas e metadados de uma pasta de preset da Jukebox no disco.',
  inputSchema: ESQUEMA_PRESET_LER,
  annotations: { readOnlyHint: true },
};

export const FERRAMENTA_PRESET_ADICIONAR = {
  name: 'jukebox_preset_adicionar',
  description: 'Adiciona música MP3 a uma pasta de preset da Jukebox no disco (use substituir: true para atualizar).',
  inputSchema: ESQUEMA_PRESET_ADICIONAR,
  annotations: { destructiveHint: false },
};

export function textoDoEstado(
  conectada: boolean,
  ferramentas: FerramentaDoApp[],
  appsInfo?: Record<string, AppConectado>,
  motivo?: 'sem-servidor' | 'token-invalido' | null,
): string {
  if (!conectada) return motivo === 'token-invalido' ? TOKEN_INVALIDO : SEM_PONTE;
  const porApp = new Map<string, number>();
  for (const f of ferramentas) porApp.set(f.app, (porApp.get(f.app) ?? 0) + 1);
  if (porApp.size === 0) return 'Ponte conectada, mas nenhuma aba está aberta. Abra a Mesa ou o Atlas em http://127.0.0.1:5100/.';

  const infoDe = (app: string) => {
    if (appsInfo?.[app]) return appsInfo[app];
    const f = ferramentas.find(x => x.app === app);
    return f ? { onde: f.onde, armazenamento: f.armazenamento } : undefined;
  };

  const apps = [...porApp].map(([app, n]) => {
    const info = infoDe(app);
    const onde = info?.onde ? `: ${info.onde}` : '';
    return `${app}${onde} (${n} ferramentas)`;
  }).join('; ');

  let texto = `Ponte conectada. Apps com aba aberta: ${apps}.`;

  const mapaAbertos: Record<string, AppConectado> = {};
  for (const app of porApp.keys()) {
    const info = infoDe(app);
    if (info) mapaAbertos[app] = info;
  }
  const aviso = gerarAvisoArmazenamento(mapaAbertos);
  if (aviso) texto += `\n${aviso}`;

  return texto;
}

export const CAMINHO_GUIA_PADRAO = path.join(raiz, 'docs', 'assistente', 'guia');

export interface SecaoDoGuia { nome: string; resumo: string; texto: string }

export function lerGuiaComAviso(pasta: string): { secoes: SecaoDoGuia[]; aviso?: string } {
  let arquivos: string[];
  try {
    arquivos = fs.readdirSync(pasta).filter(a => a.endsWith('.md')).sort();
  } catch {
    return { secoes: [], aviso: `Aviso: não foi possível ler a pasta do guia (${pasta}).` };
  }
  const secoes: SecaoDoGuia[] = [];
  const falhas: string[] = [];
  for (const a of arquivos) {
    try {
      const texto = fs.readFileSync(path.join(pasta, a), 'utf8');
      const primeira = texto.split('\n', 1)[0] ?? '';
      const m = /^>\s*resumo:\s*(.*)$/i.exec(primeira);
      secoes.push({ nome: a.slice(0, -3), resumo: m ? m[1]!.trim() : primeira.replace(/^[#>\s]+/, '').trim(), texto });
    } catch {
      falhas.push(a);
    }
  }
  return {
    secoes,
    ...(falhas.length ? { aviso: `Aviso: falha ao ler arquivo(s) do guia: ${falhas.join(', ')}.` } : {}),
  };
}

/** Lê os `*.md` da pasta do guia (ordem alfabética). O resumo é a linha `> resumo: …` do começo do arquivo. */
export function lerGuia(pasta: string): SecaoDoGuia[] {
  return lerGuiaComAviso(pasta).secoes;
}

export function ferramentaGuia(secoes: SecaoDoGuia[]) {
  return {
    name: 'plataforma_guia',
    description: 'Guia de como usar a plataforma. Sem `secao`, lista as seções; com `secao` (texto ou lista de até 4), devolve o texto. Consulte antes de compor um mapa, criar um momento, planejar uma sessão ou criar documentos e fichas.',
    inputSchema: {
      type: 'object' as const,
      properties: { secao: { type: 'string', enum: secoes.map(s => s.nome), description: 'Nome da seção (ou lista de até 4 seções); omita para ver o índice.' } },
    },
    annotations: { readOnlyHint: true, idempotentHint: true },
  };
}

export function textoDoGuia(secoes: SecaoDoGuia[], secao?: unknown, aviso?: string) {
  const comAviso = (t: string) => (aviso ? `${aviso}\n\n${t}` : t);
  const lista = secoes.map(s => s.nome).join(', ');
  if (secao === undefined || secao === null || secao === '' || (Array.isArray(secao) && secao.length === 0)) {
    if (secoes.length === 0) return { content: [{ type: 'text' as const, text: comAviso('O guia está vazio.') }] };
    return { content: [{ type: 'text' as const, text: comAviso(`Seções do guia (chame plataforma_guia com a seção):\n${secoes.map(s => `- ${s.nome}: ${s.resumo}`).join('\n')}`) }] };
  }
  const pedidas: unknown[] = Array.isArray(secao) ? secao : [secao];
  if (pedidas.length > 4) {
    return { isError: true, content: [{ type: 'text' as const, text: comAviso(`Peça no máximo 4 seções por vez. Seções: ${lista || '(nenhuma)'}.`) }] };
  }
  const achadas: SecaoDoGuia[] = [];
  for (const nome of pedidas) {
    const achada = typeof nome === 'string' ? secoes.find(s => s.nome === nome) : undefined;
    if (!achada) {
      return { isError: true, content: [{ type: 'text' as const, text: comAviso(`Seção "${String(nome)}" não existe. Seções: ${lista || '(nenhuma)'}.`) }] };
    }
    achadas.push(achada);
  }
  if (achadas.length === 1 && !Array.isArray(secao)) {
    return { content: [{ type: 'text' as const, text: comAviso(`# ${achadas[0]!.nome}\n\n${achadas[0]!.texto}`) }] };
  }
  const concatenado = achadas.map(s => `# ${s.nome}\n\n${s.texto.trim()}`).join('\n\n---\n\n');
  return { content: [{ type: 'text' as const, text: comAviso(concatenado) }] };
}

/** Ferramentas internas: chamadas pelo próprio servidor, escondidas do `tools/list`. */
export const FERRAMENTAS_INTERNAS_OCULTAS = ['jukebox_preset_receber', 'jukebox_preset_abrir_receber', 'atelie_imagem_receber', 'atlas_mapa_receber'];

export interface ResultadoMcp {
  [k: string]: unknown;
  isError?: boolean;
  content: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }>;
}

export const EXECUTOR = 'plataforma_executar';
export const EXECUTOR_DESTRUTIVO = 'plataforma_executar_destrutiva';
export const FERRAMENTA_CARREGAR = 'plataforma_ferramentas';
const NOMES_LOCAIS_DE_NIVEL = [FERRAMENTA_CARREGAR, EXECUTOR, EXECUTOR_DESTRUTIVO];

const ESQUEMA_EXECUTOR = {
  type: 'object' as const,
  properties: {
    ferramenta: { type: 'string', description: 'Nome da ferramenta sob demanda.' },
    args: { type: 'object', description: 'Argumentos da ferramenta, como no esquema carregado.', default: {} },
  },
  required: ['ferramenta'],
};

function paraAsSobDemanda(catalogo: FerramentaDoApp[]) {
  return catalogo.filter(f => !FERRAMENTAS_INTERNAS_OCULTAS.includes(f.nome));
}

export function ferramentaCarregar(catalogo: FerramentaDoApp[] = []) {
  const indice = indiceSobDemanda(paraAsSobDemanda(catalogo));
  return {
    name: FERRAMENTA_CARREGAR,
    description: `Ferramentas sob demanda: carregue o esquema e o guia antes de chamar com ${EXECUTOR} ou ${EXECUTOR_DESTRUTIVO} (a resposta diz qual).${indice ? `\n${indice}` : ''}`,
    inputSchema: {
      type: 'object' as const,
      properties: { nomes: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 8, description: 'Nomes das ferramentas (até 8).' } },
      required: ['nomes'],
    },
    annotations: { readOnlyHint: true, idempotentHint: true },
  };
}

export const FERRAMENTA_EXECUTAR = {
  name: EXECUTOR,
  description: 'Chama uma ferramenta sob demanda não destrutiva, já carregada por plataforma_ferramentas.',
  inputSchema: ESQUEMA_EXECUTOR,
  annotations: { destructiveHint: false },
};

export const FERRAMENTA_EXECUTAR_DESTRUTIVA = {
  name: EXECUTOR_DESTRUTIVO,
  description: 'Chama uma ferramenta sob demanda destrutiva (altera ou substitui o que já existe), já carregada por plataforma_ferramentas.',
  inputSchema: ESQUEMA_EXECUTOR,
  annotations: { destructiveHint: true },
};

/** Ferramentas para o `tools/list`: as locais (`ponte_estado`, `plataforma_*`) e, do catálogo, só as `SEMPRE` (sem as internas). */
export function listarFerramentas(catalogo: FerramentaDoApp[], guia: SecaoDoGuia[] = []) {
  return [
    FERRAMENTA_ESTADO,
    ferramentaGuia(guia),
    ferramentaCarregar(catalogo),
    FERRAMENTA_EXECUTAR,
    FERRAMENTA_EXECUTAR_DESTRUTIVA,
    ...paraAsSobDemanda(catalogo)
      .filter(f => ehSempre(f.nome))
      .map(f => {
        const anotacoes = anotacoesDaFerramenta(f.nome, f.anotacoes);
        return {
          name: f.nome,
          description: f.descricao,
          inputSchema: (f.esquema ?? { type: 'object', properties: {} }) as { type: 'object'; [k: string]: unknown },
          ...(Object.keys(anotacoes).length > 0 ? { annotations: anotacoes } : {}),
        };
      }),
  ];
}

/** Texto da seção `## <nome>` (até o próximo `## `) nos guias `ferramentas-*`, ou `undefined`. */
export function secaoDaFerramenta(guia: SecaoDoGuia[], nome: string): string | undefined {
  for (const g of guia) {
    if (!g.nome.startsWith('ferramentas-')) continue;
    const linhas = g.texto.split('\n');
    const i = linhas.findIndex(l => l.trim() === `## ${nome}`);
    if (i < 0) continue;
    let fim = linhas.findIndex((l, k) => k > i && /^##\s/.test(l));
    if (fim < 0) fim = linhas.length;
    return linhas.slice(i, fim).join('\n').trim();
  }
  return undefined;
}

function erroTexto(texto: string) {
  return { isError: true, content: [{ type: 'text' as const, text: texto }] };
}

function carregarFerramentas(ponta: Ponta, args: Record<string, unknown>, guia: SecaoDoGuia[]) {
  const nomes = args.nomes;
  if (!Array.isArray(nomes) || nomes.length === 0 || nomes.length > 8 || nomes.some(n => typeof n !== 'string')) {
    return erroTexto('Passe `nomes`: lista de 1 a 8 nomes de ferramentas (veja o índice na descrição de plataforma_ferramentas).');
  }
  const catalogo = paraAsSobDemanda(ponta.catalogo());
  const conteudo: Array<{ type: 'text'; text: string }> = [];
  for (const nome of nomes as string[]) {
    const f = catalogo.find(x => x.nome === nome);
    if (!f) {
      const sugestoes = sugerirNomes(nome, catalogo.map(x => x.nome));
      conteudo.push({ type: 'text', text: JSON.stringify({ nome, erro: `A ferramenta "${nome}" não existe.`, sugestoes }, null, 2) });
      continue;
    }
    const anotacoes = anotacoesDaFerramenta(f.nome, f.anotacoes);
    const executor = ehSempre(f.nome) ? f.nome : ehDestrutiva(anotacoes) ? EXECUTOR_DESTRUTIVO : EXECUTOR;
    conteudo.push({ type: 'text', text: JSON.stringify({ nome: f.nome, app: f.app, executor, anotacoes, descricao: f.descricao, esquema: f.esquema ?? { type: 'object', properties: {} } }, null, 2) });
    const secao = secaoDaFerramenta(guia, f.nome);
    if (secao) conteudo.push({ type: 'text', text: secao });
  }
  return { content: conteudo };
}

async function executarSobDemanda(ponta: Ponta, executor: string, args: Record<string, unknown>, prazoMs: number | undefined, guia: SecaoDoGuia[], avisoGuia?: string): Promise<ResultadoMcp> {
  const nome = args.ferramenta;
  if (typeof nome !== 'string' || !nome) return erroTexto(`Passe \`ferramenta\` (nome de uma ferramenta) e \`args\` (objeto) em ${executor}.`);
  if (nome === 'ponte_estado' || nome === 'plataforma_guia' || NOMES_LOCAIS_DE_NIVEL.includes(nome)) {
    return erroTexto(`"${nome}" é chamada diretamente, não por ${executor}.`);
  }
  const catalogo = paraAsSobDemanda(ponta.catalogo());
  const f = catalogo.find(x => x.nome === nome);
  if (!f) {
    const sugestoes = sugerirNomes(nome, catalogo.map(x => x.nome));
    return erroTexto(`A ferramenta "${nome}" não existe.${sugestoes.length ? ` Parecidas: ${sugestoes.join(', ')}.` : ''} Veja o índice em plataforma_ferramentas.`);
  }
  const destrutiva = ehDestrutiva(anotacoesDaFerramenta(f.nome, f.anotacoes));
  if (destrutiva && executor === EXECUTOR) return erroTexto(`"${nome}" é destrutiva: chame-a por ${EXECUTOR_DESTRUTIVO}, com os mesmos args.`);
  if (!destrutiva && executor === EXECUTOR_DESTRUTIVO) return erroTexto(`"${nome}" não é destrutiva: chame-a por ${EXECUTOR}, com os mesmos args.`);
  const interno = args.args;
  if (interno !== undefined && (interno === null || typeof interno !== 'object' || Array.isArray(interno))) {
    return erroTexto('`args` deve ser um objeto.');
  }
  let argsFinais = (interno ?? {}) as Record<string, unknown>;
  if (nome === 'quadro_inserir') {
    try {
      argsFinais = await reescreverImagensDoQuadro(argsFinais);
    } catch (err) {
      return erroTexto((err as Error).message);
    }
  }
  return chamarFerramenta(ponta, nome, argsFinais, prazoMs, guia, avisoGuia);
}

export function converterConteudo(c: Conteudo) {
  return c.tipo === 'texto' ? { type: 'text' as const, text: c.texto } : { type: 'image' as const, data: c.dados, mimeType: c.mime };
}

export function acrescentarAviso<T extends { content: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }> }>(
  resultado: T,
  aviso: string | null,
): T {
  if (!aviso) return resultado;
  const primeiro = resultado.content[0];
  if (primeiro && primeiro.type === 'text') {
    return {
      ...resultado,
      content: [
        { type: 'text' as const, text: `${aviso}\n\n${primeiro.text}` },
        ...resultado.content.slice(1),
      ],
    };
  }
  return {
    ...resultado,
    content: [{ type: 'text' as const, text: aviso }, ...resultado.content],
  };
}

/** `tools/call`: roteia para `ponte_estado`, ferramentas locais de preset ou para a ponte e converte o resultado. */
export async function chamarFerramenta(ponta: Ponta, nome: string, args: Record<string, unknown>, prazoMs?: number, guia: SecaoDoGuia[] = [], avisoGuia?: string): Promise<ResultadoMcp> {
  if (nome === 'plataforma_guia') return textoDoGuia(guia, args.secao, avisoGuia);
  if (nome === FERRAMENTA_CARREGAR) return carregarFerramentas(ponta, args, guia);
  if (nome === EXECUTOR || nome === EXECUTOR_DESTRUTIVO) return executarSobDemanda(ponta, nome, args, prazoMs, guia, avisoGuia);
  const ativas = ponta.ativas();
  const apps = ponta.apps();
  if (nome === FERRAMENTA_ESTADO.name) return { content: [{ type: 'text' as const, text: textoDoEstado(ponta.conectada(), ativas, apps, ponta.motivo()) }] };

  if (nome === 'jukebox_preset_ler') {
    try {
      const pasta = String(args?.pasta ?? '');
      if (!pasta) throw new Error('Parâmetro "pasta" é obrigatório');
      const resultado = lerPreset(pasta);
      return { content: [{ type: 'text' as const, text: JSON.stringify(resultado, null, 2) }] };
    } catch (err) {
      return { isError: true, content: [{ type: 'text' as const, text: (err as Error).message }] };
    }
  }

  if (nome === 'ordem2_consultar') {
    try {
      return await consultarOrdem2(args);
    } catch (err) {
      return { isError: true, content: [{ type: 'text' as const, text: (err as Error).message }] };
    }
  }

  if (nome === 'arquivo_imagens') {
    try {
      const caminho = String(args?.caminho ?? '');
      if (!caminho) throw new Error('Parâmetro "caminho" é obrigatório');
      if (typeof args?.ver === 'string' && args.ver) {
        const img = await lerImagem(args.ver, { ladoMax: LADO_MAX_MINIATURA });
        return { content: [{ type: 'text' as const, text: `${args.ver} (${img.largura}x${img.altura})` }, { type: 'image' as const, data: img.bytes.toString('base64'), mimeType: img.mime }] };
      }
      return { content: [{ type: 'text' as const, text: JSON.stringify(await listarImagens(caminho), null, 2) }] };
    } catch (err) {
      return { isError: true, content: [{ type: 'text' as const, text: (err as Error).message }] };
    }
  }

  if (nome === 'atelie_imagem_definir') {
    try {
      const id = String(args?.id ?? '');
      const arquivo = String(args?.arquivo ?? '');
      if (!id) throw new Error('Parâmetro "id" é obrigatório');
      if (!arquivo) throw new Error('Parâmetro "arquivo" é obrigatório');
      const r = await definirImagemNoAtelie(ponta, {
        id,
        arquivo,
        ...(typeof args?.campo === 'string' && args.campo ? { campo: args.campo } : {}),
        ...(typeof args?.layerId === 'string' && args.layerId ? { layerId: args.layerId } : {}),
        ...(typeof args?.tintaNoPapel === 'boolean' ? { tintaNoPapel: args.tintaNoPapel } : {}),
        ...(typeof args?.onde === 'string' ? { onde: args.onde } : {}),
        ...(typeof args?.tamanho === 'string' || typeof args?.tamanho === 'number' ? { tamanho: args.tamanho } : {}),
        ...(typeof args?.rotacao === 'number' ? { rotacao: args.rotacao } : {}),
        ...(typeof args?.moldura === 'string' ? { moldura: args.moldura } : {}),
        ...(typeof args?.presa === 'string' ? { presa: args.presa } : {}),
        ...(args?.ver === true ? { ver: true } : {}),
      });
      if (r && typeof r === 'object' && 'vista' in r) {
        const { vista, ...resto } = r as { vista?: { dados: string; mime: string }; [k: string]: unknown };
        const content: ResultadoMcp['content'] = [{ type: 'text' as const, text: JSON.stringify(resto, null, 2) }];
        if (vista) content.push({ type: 'image' as const, data: vista.dados, mimeType: vista.mime });
        return { content };
      }
      return { content: [{ type: 'text' as const, text: JSON.stringify(r, null, 2) }] };
    } catch (err) {
      return { isError: true, content: [{ type: 'text' as const, text: (err as Error).message }] };
    }
  }

  if (nome === 'atelie_ilustracao_gerar') {
    try {
      const id = String(args?.id ?? '');
      const prompt = String(args?.prompt ?? '');
      if (!id) throw new Error('Parâmetro "id" é obrigatório');
      if (!prompt) throw new Error('Parâmetro "prompt" é obrigatório');
      const novaCamada =
        typeof args?.novaCamada === 'boolean'
          ? args.novaCamada
          : args?.novaCamada && typeof args.novaCamada === 'object' && !Array.isArray(args.novaCamada)
            ? (args.novaCamada as NovaCamadaArte)
            : undefined;
      const r = await gerarIlustracao(ponta, {
        id,
        prompt,
        ...(typeof args?.estilo === 'string' ? { estilo: args.estilo } : {}),
        ...(typeof args?.proporcao === 'string' ? { proporcao: args.proporcao } : {}),
        ...(typeof args?.campo === 'string' && args.campo ? { campo: args.campo } : {}),
        ...(typeof args?.layerId === 'string' && args.layerId ? { layerId: args.layerId } : {}),
        ...(novaCamada !== undefined ? { novaCamada } : {}),
        ...(typeof args?.onde === 'string' ? { onde: args.onde } : {}),
        ...(typeof args?.tamanho === 'string' || typeof args?.tamanho === 'number' ? { tamanho: args.tamanho } : {}),
        ...(typeof args?.rotacao === 'number' ? { rotacao: args.rotacao } : {}),
        ...(typeof args?.moldura === 'string' ? { moldura: args.moldura } : {}),
        ...(typeof args?.presa === 'string' ? { presa: args.presa } : {}),
        ...(typeof args?.nome === 'string' ? { nome: args.nome } : {}),
        ...(typeof args?.tintaNoPapel === 'boolean' ? { tintaNoPapel: args.tintaNoPapel } : {}),
        ...(args?.ver === true ? { ver: true } : {}),
      });
      const { vista, ...resto } = r;
      const content: ResultadoMcp['content'] = [{ type: 'text' as const, text: JSON.stringify(resto, null, 2) }];
      if (vista) content.push({ type: 'image' as const, data: vista.dados, mimeType: vista.mime });
      return { content };
    } catch (err) {
      return { isError: true, content: [{ type: 'text' as const, text: (err as Error).message }] };
    }
  }

  if (nome === 'jukebox_preset_abrir') {
    try {
      const pasta = String(args?.pasta ?? '');
      if (!pasta) throw new Error('Parâmetro "pasta" é obrigatório');
      const r = await abrirPresetNaJukebox(ponta, { pasta, forcar: args?.forcar === true });
      return { content: [{ type: 'text' as const, text: JSON.stringify(r, null, 2) }] };
    } catch (err) {
      return { isError: true, content: [{ type: 'text' as const, text: (err as Error).message }] };
    }
  }

  if (nome === 'jukebox_preset_adicionar') {
    try {
      const pasta = String(args?.pasta ?? '');
      const arquivo = String(args?.arquivo ?? '');
      const titulo = String(args?.titulo ?? '');
      if (!pasta) throw new Error('Parâmetro "pasta" é obrigatório');
      if (!arquivo) throw new Error('Parâmetro "arquivo" é obrigatório');
      if (!titulo) throw new Error('Parâmetro "titulo" é obrigatório');

      const r = adicionarAoPreset({
        pasta,
        arquivo,
        titulo,
        generos: Array.isArray(args?.generos) ? (args.generos as string[]).map(String) : undefined,
        tags: Array.isArray(args?.tags) ? (args.tags as string[]).map(String) : undefined,
        grupo: typeof args?.grupo === 'string' ? args.grupo : undefined,
        capa: typeof args?.capa === 'string' ? args.capa : undefined,
        criar: Boolean(args?.criar),
        substituir: Boolean(args?.substituir),
      });

      let avisoJukebox: string | null = null;
      const TAMANHO_MAXIMO_RECEBER_BYTES = 50 * 1024 * 1024;
      const jukeboxConectada = ponta.conectada() && (
        ponta.apps().jukebox !== undefined ||
        ponta.ativas().some(f => f.nome.startsWith('jukebox_'))
      );

      if (jukeboxConectada) {
        try {
          const caminhoAudio = path.join(r.pasta, r.arquivos[0]!);
          const caminhoCapa = path.join(r.pasta, r.arquivos[1]!);
          const tamanhoAudio = fs.statSync(caminhoAudio).size;

          if (tamanhoAudio <= TAMANHO_MAXIMO_RECEBER_BYTES) {
            const audioBase64 = fs.readFileSync(caminhoAudio).toString('base64');
            const capaBase64 = fs.readFileSync(caminhoCapa).toString('base64');
            const resp = await ponta.chamar('jukebox_preset_receber', {
              pasta: path.basename(r.pasta),
              item: r.item,
              audio: audioBase64,
              capa: capaBase64,
            });

            if (resp.ok && Array.isArray(resp.conteudo)) {
              const textoResp = resp.conteudo.map(c => c.tipo === 'texto' ? c.texto : '').join('');
              try {
                const dados = JSON.parse(textoResp);
                if (!dados.recebido) {
                  avisoJukebox = dados.motivo ?? 'reabra o preset na Jukebox para ver a música';
                }
              } catch {
                avisoJukebox = 'reabra o preset na Jukebox para ver a música';
              }
            } else if (!resp.ok) {
              avisoJukebox = resp.erro ?? 'reabra o preset na Jukebox para ver a música';
            }
          } else {
            avisoJukebox = 'áudio maior que 50 MB: reabra o preset na Jukebox para ver a música';
          }
        } catch (err) {
          avisoJukebox = `não foi possível enviar à Jukebox aberta: ${(err as Error).message}. Reabra o preset na Jukebox para ver a música.`;
        }
      } else {
        avisoJukebox = 'reabra o preset na Jukebox para ver a música';
      }

      const baseMsg = `Música “${r.titulo}” ${r.substituido ? 'substituída' : 'adicionada'} com sucesso no preset “${r.pasta}”. Arquivos gravados: ${r.arquivos.join(', ')}.`;
      const msg = avisoJukebox ? `${baseMsg}\n\nAviso: ${avisoJukebox}` : baseMsg;
      const resultadoJson = {
        adicionada: true,
        ...r,
        ...(avisoJukebox ? { aviso: avisoJukebox } : {}),
      };
      return {
        content: [
          { type: 'text' as const, text: `${msg}\n\n${JSON.stringify(resultadoJson, null, 2)}` },
        ],
      };
    } catch (err) {
      return { isError: true, content: [{ type: 'text' as const, text: (err as Error).message }] };
    }
  }

  if (!ponta.conectada()) {
    const erro = ponta.motivo() === 'token-invalido' ? TOKEN_INVALIDO : SEM_PONTE;
    return { isError: true, content: [{ type: 'text' as const, text: erro }] };
  }
  const catalogo = ponta.catalogo();
  const ferramenta = catalogo.find(f => f.nome === nome);
  if (!ferramenta)
    return { isError: true, content: [{ type: 'text' as const, text: `A ferramenta "${nome}" não está disponível. Rode \`ponte_estado\` para ver o que está conectado.` }] };
  // App fechado: repassa mesmo assim; o servidor da ponte tenta abri-lo pela Mesa e, se não der, devolve o motivo.
  const r = await ponta.chamar(nome, args, prazoMs);
  if (!r.ok && r.fechado) {
    const origem = ponta.origemHttp();
    return { isError: true, content: [{ type: 'text' as const, text: `${erroAppFechado(ferramenta.app, origem)} (${r.erro})` }] };
  }
  const aviso = ponta.avisoArmazenamento();
  if (!r.ok) return acrescentarAviso({ isError: true, content: [{ type: 'text' as const, text: r.erro }] }, aviso);
  return acrescentarAviso({ content: r.conteudo.map(converterConteudo) }, aviso);
}

export interface McpOpcoes {
  url: string;
  lerToken: () => string;
  arquivoDoCache?: string;
  arquivoDoCatalogoBase?: string;
  atrasosMs?: number[];
  prazoMs?: number;
  intervaloDeProgressoMs?: number;
  instrucoes?: string;
  /** Pasta dos `*.md` do guia; relida a cada chamada. */
  pastaDoGuia?: string;
  /** Registro de uso das ferramentas; `undefined` ou `null` desliga (só `principal()` liga o padrão). */
  arquivoDeUso?: string | null;
}

/** Nome da ferramenta realmente usada numa chamada: nos executores, o de `arguments.ferramenta`. */
export function nomeEfetivo(req: { params: { name: string; arguments?: Record<string, unknown> } }): string {
  const nome = req.params.name;
  if (nome === EXECUTOR || nome === EXECUTOR_DESTRUTIVO) {
    const alvo = req.params.arguments?.ferramenta;
    if (typeof alvo === 'string' && alvo) return alvo;
  }
  return nome;
}

/** Monta o servidor MCP `mesa` (sem transporte) sobre uma conexão com a ponte. */
export function criarServidorMcp(op: McpOpcoes) {
  const server = new Server(
    { name: 'mesa', version: '0.2.0' },
    {
      capabilities: { tools: { listChanged: true } },
      ...(op.instrucoes !== undefined ? { instructions: op.instrucoes } : {}),
    },
  );
  const pastaGuia = op.pastaDoGuia ?? CAMINHO_GUIA_PADRAO;
  const guiaAgora = () => lerGuiaComAviso(pastaGuia);
  let pronto = false;
  const ponta = conectarNaPonte({
    ...op,
    aoMudar: () => { if (pronto) server.sendToolListChanged().catch(() => {}); },
  });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: listarFerramentas(ponta.catalogo(), guiaAgora().secoes) }));
  server.setRequestHandler(CallToolRequestSchema, async (req, extra) => {
    const progressToken = req.params._meta?.progressToken;
    let timerProgresso: NodeJS.Timeout | null = null;
    let progressoN = 0;
    if (progressToken !== undefined && extra?.sendNotification) {
      const intervalo = op.intervaloDeProgressoMs ?? 5000;
      timerProgresso = setInterval(() => {
        progressoN++;
        extra.sendNotification({
          method: 'notifications/progress',
          params: { progressToken, progress: progressoN, message: 'esperando a aba…' },
        }).catch(() => {});
      }, intervalo);
    }
    try {
      const g = ['plataforma_guia', FERRAMENTA_CARREGAR, EXECUTOR, EXECUTOR_DESTRUTIVO].includes(req.params.name) ? guiaAgora() : { secoes: [] };
      return await chamarFerramenta(ponta, req.params.name, (req.params.arguments ?? {}) as Record<string, unknown>, op.prazoMs, g.secoes, g.aviso);
    } finally {
      if (timerProgresso) clearInterval(timerProgresso);
      const arquivoDeUso = op.arquivoDeUso;
      if (arquivoDeUso) {
        const nome = nomeEfetivo(req);
        setImmediate(() => {
          try { gravarUso(arquivoDeUso, registrarUso(lerUso(arquivoDeUso), nome, new Date())); }
          catch (e) { console.error('[mesa-mcp] aviso: registro de uso:', e); }
        });
      }
    }
  });
  server.oninitialized = () => { pronto = true; };
  return { server, ponta, fechar: () => { ponta.fechar(); return server.close(); } };
}

async function principal() {
  const porta = process.env.MESA_PORTA ?? '5100';
  const arquivoDoToken = path.join(raiz, '.ponte', 'token');
  const caminhoInstrucoes = path.join(raiz, 'docs', 'assistente', 'nucleo.md');
  let instrucoes: string | undefined;
  try {
    if (fs.existsSync(caminhoInstrucoes)) {
      instrucoes = fs.readFileSync(caminhoInstrucoes, 'utf8');
    } else {
      console.error(`[mesa-mcp] aviso: arquivo de instruções não encontrado em ${caminhoInstrucoes}`);
    }
  } catch (e) {
    console.error('[mesa-mcp] aviso: erro ao ler instruções:', e);
  }

  const { server } = criarServidorMcp({
    url: `ws://127.0.0.1:${porta}/__ponte`,
    lerToken: () => fs.readFileSync(arquivoDoToken, 'utf8').trim(),
    arquivoDoCache: CAMINHO_CACHE_PADRAO,
    arquivoDoCatalogoBase: CAMINHO_CATALOGO_BASE_PADRAO,
    arquivoDeUso: CAMINHO_USO_PADRAO,
    instrucoes,
  });
  await server.connect(new StdioServerTransport());
  console.error(`[mesa-mcp] pronto; ponte em ws://127.0.0.1:${porta}/__ponte`);
}

if (import.meta.main) principal().catch(e => { console.error('[mesa-mcp] erro:', e); process.exit(1); });
