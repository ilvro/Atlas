import { lerMapa } from '../domain/migracoes.ts';
import { json, texto, type FerramentaDaPonte } from '#mesa/ponte';
import { arranjar, type Padrao, type PedidoDeArranjo } from '../authoring/arranjo.ts';
import { caminho, type PedidoDeCaminho } from '../authoring/caminho.ts';
import { comodos, ErroDeConstrucao, espalhar, luzes, objetos, paredes, portas, regioes, terreno, type Construcao } from '../authoring/construcao.ts';
import { construirEdificios, type PedidoDeEdificio } from '../authoring/edificio-construir.ts';
import type { FormaDoEdificio, Frente } from '../authoring/edificio.ts';
import { TODOS_OS_CONJUNTOS } from '../authoring/espalhar.ts';
import { celulasDaForma, sementeDaForma, type Forma } from '../authoring/formas.ts';
import { formatarRelatorioDeMobilia, mobiliarLote } from '../authoring/mobiliar-lote.ts';
import { listaDeAndares } from '../domain/andares.ts';
import { ceuNoHorario } from '../domain/clima.ts';
import { EVENTOS_DE_CENA } from '../domain/eventos-de-cena.ts';
import { novoIdEntidade } from '../domain/fabrica.ts';
import { CUMEEIRAS_DE_TELHADO, DETALHES_DE_TELHADO, FORMAS_DE_TELHADO, criarMapa, type CumeeiraDeTelhado, type DesgasteDeTelhado, type DetalheDeTelhado, type FormaDeTelhado, type MapaAtlas, type Ponto, type TransicaoDeMapa } from '../domain/mapa.ts';
import { descreverPasso, duracaoEstimada, momentoValido, type Momento, type PassoDeMomento } from '../domain/momentos.ts';
import { GENEROS, PINCEIS_DE_PRESENCA, PRESETS_DE_ACABAMENTO, PRESETS_DE_CLIMA, PRESETS_DE_LUZ, pincelDePresenca, presetDeAcabamento, presetDeClima } from '../domain/presets.ts';
import { validarMapa } from '../domain/validacao.ts';
import { materialDe, materiaisDo } from '../procedural/materiais.ts';
import type { RepositorioMapas } from '../data/repositorio.ts';
import type { Comando } from '../state/comandos.ts';
import type { Store } from '../state/store.ts';
import { registrarChamada } from './atividade-do-assistente.ts';

/** O que as ferramentas de escrita precisam do Atlas; o app liga isto aos signals (sem DOM, dá para testar com store e repositório falsos). */
export interface ContextoDeEscrita {
  /** O store do mapa aberto, ou `null` quando não há mapa aberto. */
  store: () => Pick<Store, 'documento' | 'transacao' | 'versaoEdicao' | 'desfazer' | 'podeDesfazer' | 'rotuloDesfazer' | 'sujo'> | null;
  repo: () => Pick<RepositorioMapas, 'salvar'> | null;
  /** Mantém a entidade "lugar" da campanha em dia depois de gravar um mapa novo. */
  sincronizarCampanha?: (mapa: MapaAtlas) => Promise<void>;
  /** Recarrega a lista de mapas do app (galeria e menu do "+" das abas) depois de gravar um mapa direto no repositório. */
  atualizarLista?: () => Promise<void>;
  /** Abre o mapa na aba (o mesmo caminho do "novo mapa"); resolve quando ele está aberto. */
  abrirMapa: (id: string) => Promise<void>;
  /** A campanha ativa do app, usada quando `atlas_mapa_criar` não recebe `campanhaId`. */
  campanhaAtiva?: () => string | null;
  /** Grava o mapa aberto pelo mesmo caminho do botão Gravar (o app liga `gravarMapa`); resolve com a revisão gravada. Conflito e falhas sobem como erro. */
  salvar?: () => Promise<{ revisao: number }>;
  /** Já há um mapa gravado com este id? */
  existe?: (id: string) => Promise<boolean>;
  /** Toca o momento do mapa aberto pelo mesmo executor do painel (o app liga `tocarMomentoDoMapa`); resolve ao terminar. */
  tocarMomento?: (id: string) => Promise<'fim' | 'cancelado'>;
  /** Para o momento em curso (o app liga `pararMomento`); usado quando o teste estoura o tempo. */
  pararMomento?: () => void;
}

/** `ids` são os criados; `afetados` são os que só foram mexidos (destaque no painel). */
export interface Geracao { comandos: readonly Comando[]; ids: readonly string[]; afetados?: readonly string[]; /** O que foi mexido, em texto (aparece na resposta). */ resumo?: string }

const SEM_MAPA = 'Não há mapa aberto: abra um com atlas_abrir ou crie com atlas_mapa_criar.';
const AVISO_NAO_GRAVADO = 'Não gravado: use atlas_salvar quando terminar.';
const MAX_ITENS = 100;
const MAX_OBJETOS = 200;

/**
 * Base de toda escrita: pega o mapa aberto, deixa `gerar` produzir os comandos e aplica tudo numa só `store.transacao` (um Ctrl+Z).
 * Se algo falhar (construção, comando ou validação), a transação desfaz e o erro sobe com a mensagem legível.
 */
export function escrever(ctx: ContextoDeEscrita, rotulo: string, gerar: (mapa: MapaAtlas) => Geracao): string {
  const store = ctx.store();
  try {
    if (!store) throw new Error(SEM_MAPA);
    const { comandos, ids, afetados, resumo } = gerar(store.documento);
    if (!comandos.length) { registrarChamada({ rotulo, ids: [], ok: true }); return `${rotulo}: nada mudou (nenhum comando gerado).${resumo ? ` ${resumo}.` : ''} Confira as coordenadas com atlas_ver_mapa.`; }
    store.transacao(`IA: ${rotulo}`, g => { for (const c of comandos) g.aplicar(c); });
    registrarChamada({ rotulo, ids: afetados ?? ids, ok: true, ref: { store, versao: store.versaoEdicao } });
    return `${rotulo}: ${comandos.length} comando(s) aplicados como um passo de desfazer.${resumo ? ` ${resumo}.` : ''}${ids.length ? ` Ids criados: ${ids.join(', ')}.` : ''} Confira com atlas_ver_mapa. ${AVISO_NAO_GRAVADO}`;
  } catch (erro) {
    registrarChamada({ rotulo, ids: [], ok: false, erro: erro instanceof Error ? erro.message : String(erro) });
    throw erro;
  }
}

// ---------- Esquemas JSON ----------
const coord = { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 };
const ponto = { ...coord, description: '[x, y] em metros.' };
const irregular = { type: 'number', minimum: 0 };

/** O esquema JSON de uma `Forma` do terreno (metros). Reaproveitado por `atlas_terreno` e, depois, por `atlas_espalhar` e `atlas_presenca`. */
export function esquemaDaForma(): Record<string, unknown> {
  return {
    description: 'Forma em metros.',
    oneOf: [
      { type: 'object', properties: { disco: coord, raio: { type: 'number', exclusiveMinimum: 0 }, irregular }, required: ['disco', 'raio'] },
      { type: 'object', properties: { poligono: { type: 'array', items: coord, minItems: 3 }, irregular }, required: ['poligono'] },
      { type: 'object', properties: { faixa: { type: 'array', items: coord, minItems: 1 }, largura: { type: 'number', exclusiveMinimum: 0 }, irregular }, required: ['faixa', 'largura'] },
      { type: 'object', properties: { retangulo: { type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4 }, irregular }, required: ['retangulo'] },
      { type: 'object', properties: { celulas: { type: 'array', items: { type: 'array', items: { type: 'integer' }, minItems: 2, maxItems: 2 } } }, required: ['celulas'] },
    ],
  };
}

/** O esquema de um retângulo de células do grid: `[x0, y0, x1, y1]`, fim exclusivo. */
export const esquemaDoRetanguloDeCelulas = { type: 'array', items: { type: 'integer' }, minItems: 4, maxItems: 4, description: '[x0, y0, x1, y1] em células de 1,5 m (x1, y1 exclusivos).' };

const semente = { type: 'number' };

// ---------- Validação de argumentos ----------
type Args = Record<string, unknown>;
const objeto = (v: unknown, nome: string): Args => { if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(`"${nome}" deve ser um objeto.`); return v as Args; };
function itens(args: Args, campo: string, max = MAX_ITENS): Args[] {
  const v = args[campo];
  if (!Array.isArray(v) || !v.length) throw new Error(`Falta "${campo}": uma lista com ao menos 1 item.`);
  if (v.length > max) throw new Error(`"${campo}" aceita até ${max} itens por chamada (recebeu ${v.length}); divida em várias chamadas.`);
  return v.map((x, i) => objeto(x, `${campo}[${i}]`));
}
const numero = (v: unknown, nome: string, min: number, max: number): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new Error(`"${nome}" deve ser um número entre ${min} e ${max}.`);
  return v;
};
const textoOpcional = (v: unknown, nome: string, max = 200): string | undefined => {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string' || v.length > max) throw new Error(`"${nome}" deve ser texto de até ${max} caracteres.`);
  return v;
};
const lerDesgaste = (raw: unknown, quem: string): DesgasteDeTelhado => {
  const o = objeto(raw, quem);
  const saida: DesgasteDeTelhado = {};
  for (const k of ['moss', 'dirt', 'damage'] as const) {
    if (o[k] !== undefined) saida[k] = numero(o[k], `${quem}.${k}`, 0, 1);
  }
  if (o.snow !== undefined) saida.snow = o.snow === 'auto' ? 'auto' : numero(o.snow, `${quem}.snow`, 0, 1);
  return saida;
};
const andarSchema = { type: ['string', 'null'] } as const;
const lerAndar = (v: unknown, nome = 'andar'): string | null | undefined => {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v !== 'string' || !v.length || v.length > 60) throw new Error(`"${nome}" deve ser id de andar (texto) ou null.`);
  return v;
};
const verificarAndar = (m: MapaAtlas, a: string | null | undefined): string | null | undefined => {
  if (a && !m.levels?.[a]) throw new Error(`O andar “${a}” não existe; use atlas_andares.`);
  return a;
};
const aplicarAndarBase = <T extends { andar?: string | null }>(mapa: MapaAtlas, itensLista: readonly T[], andarBase: string | null | undefined): T[] => {
  verificarAndar(mapa, andarBase);
  return itensLista.map(x => {
    const a = x.andar !== undefined ? verificarAndar(mapa, x.andar) : andarBase;
    return a !== undefined ? { ...x, andar: a } : x;
  });
};
const sementeDe = (args: Args): number => args.semente === undefined ? Math.floor(Math.random() * 1_000_000) + 1 : numero(args.semente, 'semente', -1e9, 1e9);

const baseValida = (id: string): boolean => id === 'vazio' || materiaisDo('terreno').some(m => m.id === id) || id.startsWith('grama#') || id.startsWith('grama:');
function verificarBase(id: unknown): string {
  if (typeof id !== 'string' || !baseValida(id)) throw new ErroDeConstrucao(`base “${String(id)}” não existe; bases: vazio, ${materiaisDo('terreno').map(m => m.id).join(', ')}`);
  return id;
}

/** Aplica uma `Construcao` pura às ferramentas: devolve os comandos e ids. */
const geracao = (c: Construcao): Geracao => ({ comandos: c.comandos, ids: c.ids });

const unidades = 'UNIDADES: coordenadas em METROS (origem no canto superior esquerdo, y para baixo), exceto "comodos", em células do grid de 1,5 m.';

export function ferramentasDeEscrita(ctx: ContextoDeEscrita): FerramentaDaPonte[] {
  return [
    {
      nome: 'atlas_mapa_receber',
      descricao: 'Interna: grava na campanha um documento de mapa pronto (em metros), sempre como mapa novo.',
      esquema: { type: 'object', properties: { mapa: { type: 'object' } }, required: ['mapa'], additionalProperties: false },
      anotacoes: { destrutiva: false },
      async executar(args) {
        const repo = ctx.repo();
        if (!repo) throw new Error('O Atlas ainda não terminou de iniciar.');
        const mapa = lerMapa(args.mapa);
        validarMapa(mapa);
        // Nunca por cima do que é do mestre: um id que já existe é recusado.
        if (await ctx.existe?.(mapa.id)) throw new Error(`Já existe um mapa com o id “${mapa.id}”; nada foi gravado.`);
        const gravado = await repo.salvar(mapa);
        await ctx.sincronizarCampanha?.(gravado);
        await ctx.atualizarLista?.();
        return [texto(JSON.stringify({ id: gravado.id, nome: gravado.name, revisao: gravado.revision, campanhaId: gravado.campanhaId }))];
      },
    },
    {
      nome: 'atlas_mapa_criar',
      descricao: 'Cria e abre mapa novo em metros (padrão 45×30; grid 1,5 m). Detalhes: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        nome: { type: 'string' }, largura: { type: 'number' }, altura: { type: 'number' },
        base: { type: 'string' }, genero: { type: 'string', enum: GENEROS.map(g => g.id) },
        estilo: { type: 'string', enum: ['ilustrado', 'pixel'] }, campanhaId: { type: 'string' }, notas: { type: 'string' },
      }, required: ['nome', 'largura', 'altura'], additionalProperties: false },
      anotacoes: { destrutiva: false },
      async executar(args) {
        const nome = textoOpcional(args.nome, 'nome', 120);
        if (!nome) throw new Error('Falta o argumento "nome".');
        const largura = numero(args.largura, 'largura', 3, 600), altura = numero(args.altura, 'altura', 3, 600);
        const campanhaId = textoOpcional(args.campanhaId, 'campanhaId', 80) ?? ctx.campanhaAtiva?.() ?? null;
        const mapa = criarMapa({ nome, largura, altura, campanhaId });
        if (args.base !== undefined) mapa.terrain.base = verificarBase(args.base);
        if (args.genero !== undefined) {
          const g = GENEROS.find(x => x.id === args.genero);
          if (!g) throw new Error(`gênero “${String(args.genero)}” não existe; gêneros: ${GENEROS.map(x => x.id).join(', ')}`);
          mapa.style.genre = g.id;
        }
        if (args.estilo !== undefined) {
          if (args.estilo !== 'ilustrado' && args.estilo !== 'pixel') throw new Error('"estilo" deve ser "ilustrado" ou "pixel".');
          mapa.style.renderer = args.estilo === 'pixel' ? 'pixel' : 'illustrated';
        }
        const notas = textoOpcional(args.notas, 'notas', 5000);
        if (notas) mapa.notes = notas;
        validarMapa(mapa);
        const repo = ctx.repo();
        if (!repo) throw new Error('O Atlas ainda não terminou de iniciar.');
        const gravado = await repo.salvar(mapa);
        await ctx.sincronizarCampanha?.(gravado);
        await ctx.atualizarLista?.();
        await ctx.abrirMapa(gravado.id);
        return [json({ id: gravado.id, nome: gravado.name, largura, altura, unidade: 'm', campanhaId: gravado.campanhaId, dica: 'Mapa aberto. Use atlas_terreno, atlas_comodos, atlas_paredes e atlas_portas; confira com atlas_ver_mapa.' })];
      },
    },
    {
      nome: 'atlas_andares',
      descricao: 'Cria ou renomeia andares do mapa (cima +1/+2, porão -1/-2) e lista todos com ids. Guia: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        criar: { type: 'array', maxItems: 20, items: { type: 'object', properties: { nome: { type: 'string' }, order: { type: 'integer' } }, required: ['nome', 'order'] } },
        renomear: { type: 'array', maxItems: 20, items: { type: 'object', properties: { id: andarSchema, nome: { type: 'string' } }, required: ['id', 'nome'] } },
      }, additionalProperties: false },
      anotacoes: { destrutiva: true },
      async executar(args) {
        const criarLista = args.criar === undefined ? [] : itens(args, 'criar', 20).map((a, i) => {
          const nome = textoOpcional(a.nome, `criar[${i}].nome`, 40)?.trim();
          if (!nome) throw new Error(`Falta "criar[${i}].nome".`);
          if (typeof a.order !== 'number' || !Number.isInteger(a.order) || a.order === 0) throw new Error(`"criar[${i}].order" deve ser inteiro diferente de 0 (+1 cima, -1 porão).`);
          return { nome, order: a.order };
        });
        const renomearLista = args.renomear === undefined ? [] : itens(args, 'renomear', 20).map((a, i) => {
          const id = a.id === null ? null : textoOpcional(a.id, `renomear[${i}].id`, 60);
          if (id === undefined || id === '') throw new Error(`Falta "renomear[${i}].id" (texto ou null para térreo).`);
          const nome = textoOpcional(a.nome, `renomear[${i}].nome`, 40)?.trim();
          if (!nome) throw new Error(`Falta "renomear[${i}].nome".`);
          return { id, nome };
        });
        const st = ctx.store();
        if (!st) throw new Error(SEM_MAPA);
        if (!criarLista.length && !renomearLista.length) {
          const lista = listaDeAndares(st.documento).map(a => ({ id: a.id, nome: a.nome, ordem: a.order }));
          return [json({ andares: lista })];
        }
        const resumoMsg = escrever(ctx, 'andares', mapa => {
          void mapa;
          const comandos: Comando[] = [];
          const ids: string[] = [];
          for (const a of criarLista) {
            const id = novoIdEntidade('n');
            comandos.push({ tipo: 'andar.criar', andar: { id, name: a.nome, order: a.order } });
            ids.push(id);
          }
          for (const r of renomearLista) {
            comandos.push({ tipo: 'andar.atualizar', id: r.id, patch: { name: r.nome } });
          }
          return { comandos, ids };
        });
        const andares = listaDeAndares(st.documento).map(a => ({ id: a.id, nome: a.nome, ordem: a.order }));
        return [texto(resumoMsg), json({ andares })];
      },
    },
    {
      nome: 'atlas_terreno',
      descricao: 'Pinta, apaga ou define relevo do terreno em METROS. Materiais: atlas_catalogo materiais. Guia: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        base: { type: 'string' },
        operacoes: { type: 'array', maxItems: MAX_ITENS, items: { type: 'object', properties: { acao: { type: 'string', enum: ['pintar', 'apagar', 'relevo'] }, material: { type: 'string' }, altura: { type: 'number', minimum: -200, maximum: 200 }, forma: esquemaDaForma() }, required: ['acao', 'forma'] } },
        correnteza: { type: 'object', properties: { material: { type: 'string' }, angulo: { type: 'number' }, velocidade: { type: 'number', minimum: 0, maximum: 3 } }, required: ['material', 'angulo', 'velocidade'] },
        semente,
      }, additionalProperties: false },
      anotacoes: { destrutiva: true },
      async executar(args) {
        if (args.base === undefined && args.operacoes === undefined && args.correnteza === undefined) throw new Error('Passe "base", "operacoes" e/ou "correnteza".');
        const ops = args.operacoes === undefined ? [] : itens(args, 'operacoes');
        const s = sementeDe(args);
        return [texto(escrever(ctx, 'terreno', mapa => {
          const comandos: Comando[] = [];
          if (args.base !== undefined) comandos.push({ tipo: 'terreno.base', material: verificarBase(args.base) });
          if (ops.length) comandos.push(...terreno(mapa, ops.map(o => ({ acao: o.acao as 'pintar' | 'apagar' | 'relevo', material: textoOpcional(o.material, 'material', 80), ...(o.altura !== undefined ? { altura: numero(o.altura, 'altura', -200, 200) } : {}), forma: validarForma(o.forma) })), s).comandos);
          if (args.correnteza !== undefined) {
            const c = objeto(args.correnteza, 'correnteza');
            comandos.push({ tipo: 'terreno.correnteza', material: textoOpcional(c.material, 'material', 80) ?? '', flow: { angle: numero(c.angulo, 'correnteza.angulo', -100, 100), speed: numero(c.velocidade, 'correnteza.velocidade', 0, 3) } });
          }
          return { comandos, ids: [] };
        }))];
      },
    },
    {
      nome: 'atlas_caminho',
      descricao: 'Traça caminhos orgânicos em METROS (curva, largura, borda e sulcos), 1 a 20 num passo. Guia: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        caminhos: { type: 'array', minItems: 1, maxItems: 20, items: { type: 'object', properties: {
          pontos: { type: 'array', minItems: 2, items: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 } },
          largura: { oneOf: [{ type: 'number' }, { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 }] },
          material: { type: 'string' },
          borda: { type: 'object', properties: { material: { type: 'string' }, largura: { type: 'number' } }, required: ['material', 'largura'], additionalProperties: false },
          sulcos: { type: 'boolean' },
          irregular: { type: 'number' },
        }, required: ['pontos', 'largura', 'material'], additionalProperties: false } },
        semente,
      }, required: ['caminhos'], additionalProperties: false },
      anotacoes: { destrutiva: true },
      async executar(args) {
        const lista = args.caminhos;
        if (!Array.isArray(lista) || !lista.length) throw new Error('Falta "caminhos": uma lista de 1 a 20 caminhos.');
        if (lista.length > 20) throw new Error(`"caminhos" aceita até 20 itens por chamada (recebeu ${lista.length}).`);
        const s = sementeDe(args);
        const pedidos: PedidoDeCaminho[] = lista.map((raw, i) => {
          const item = objeto(raw, `caminhos[${i}]`);
          const larg = item.largura;
          let largura: number | [number, number];
          if (typeof larg === 'number') largura = numero(larg, `caminhos[${i}].largura`, 0.25, 40);
          else if (Array.isArray(larg) && larg.length === 2) largura = [numero(larg[0], `caminhos[${i}].largura[0]`, 0.25, 40), numero(larg[1], `caminhos[${i}].largura[1]`, 0.25, 40)];
          else throw new Error(`caminhos[${i}].largura deve ser número ou [min, max].`);
          const bordaRaw = item.borda === undefined ? undefined : objeto(item.borda, `caminhos[${i}].borda`);
          return {
            pontos: pontos(item.pontos, `caminhos[${i}].pontos`),
            largura,
            material: String(item.material ?? ''),
            ...(bordaRaw ? { borda: { material: String(bordaRaw.material ?? ''), largura: numero(bordaRaw.largura, `caminhos[${i}].borda.largura`, 0.25, 10) } } : {}),
            ...(typeof item.sulcos === 'boolean' ? { sulcos: item.sulcos } : {}),
            ...(item.irregular !== undefined ? { irregular: numero(item.irregular, `caminhos[${i}].irregular`, 0, 5) } : {}),
          };
        });
        return [texto(escrever(ctx, `${pedidos.length} caminho(s)`, mapa => {
          const comandos: Comando[] = [];
          for (let i = 0; i < pedidos.length; i++) comandos.push(...caminho(mapa, pedidos[i]!, s + i * 31).comandos);
          return { comandos, ids: [], resumo: `${pedidos.length} caminho(s) traçado(s). Confira com atlas_ver_mapa.` };
        }))];
      },
    },
    {
      nome: 'atlas_comodos',
      descricao: 'Cria cômodos (piso, paredes, telhado). rets em CÉLULAS de 1,5 m (x1/y1 exclusivos), circulo/poligono em METROS. Guia: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        comodos: { type: 'array', minItems: 1, maxItems: MAX_ITENS, items: { type: 'object', properties: {
          rets: { type: 'array', minItems: 1, items: esquemaDoRetanguloDeCelulas },
          circulo: { type: 'object', properties: { centro: ponto, raio: { type: 'number', minimum: 0.8 }, lados: { type: 'integer', minimum: 8, maximum: 48 } }, required: ['centro', 'raio'], additionalProperties: false },
          poligono: { type: 'array', items: coord, minItems: 3, maxItems: 64 },
          tipo: { type: 'string' }, nome: { type: 'string' },
          piso: { type: 'string' }, papel: { type: 'string' }, wallFace: { type: 'string' }, telhado: { type: ['string', 'null'] }, telhadoVisivel: { type: 'boolean' },
          telhadoForma: { type: 'string', enum: [...FORMAS_DE_TELHADO] }, telhadoCumeeira: { type: 'string', enum: [...CUMEEIRAS_DE_TELHADO] },
          telhadoDetalhes: { type: 'array', items: { type: 'string', enum: [...DETALHES_DE_TELHADO] } },
          telhadoEstado: { type: 'string' },
          telhadoDesgaste: { type: 'object', properties: { moss: { type: 'number', minimum: 0, maximum: 1 }, dirt: { type: 'number', minimum: 0, maximum: 1 }, damage: { type: 'number', minimum: 0, maximum: 1 }, snow: { oneOf: [{ type: 'number', minimum: 0, maximum: 1 }, { const: 'auto' }] } }, additionalProperties: false },
          andar: andarSchema,
        }, required: ['tipo'], additionalProperties: false } },
        andar: andarSchema,
        semente,
      }, required: ['comodos'], additionalProperties: false },
      anotacoes: { destrutiva: true },
      async executar(args) {
        const andarBase = lerAndar(args.andar);
        const pedidos = itens(args, 'comodos').map((c, i) => ({
          ...(c.rets !== undefined ? { rets: retangulos(c.rets, `comodos[${i}].rets`) } : {}),
          ...(c.circulo !== undefined ? { circulo: lerCirculo(c.circulo, `comodos[${i}].circulo`) } : {}),
          ...(c.poligono !== undefined ? { poligono: pontos(c.poligono, `comodos[${i}].poligono`) } : {}),
          tipo: String(c.tipo ?? ''), nome: textoOpcional(c.nome, 'nome', 120), piso: textoOpcional(c.piso, 'piso', 80), papel: textoOpcional(c.papel, 'papel', 80),
          ...(c.wallFace !== undefined ? { wallFace: textoOpcional(c.wallFace, 'wallFace', 80) } : {}),
          ...(c.telhado !== undefined ? { telhado: c.telhado === null ? null : textoOpcional(c.telhado, 'telhado', 80) } : {}), ...(typeof c.telhadoVisivel === 'boolean' ? { telhadoVisivel: c.telhadoVisivel } : {}),
          ...(c.telhadoForma !== undefined ? { telhadoForma: String(c.telhadoForma) as FormaDeTelhado } : {}),
          ...(c.telhadoCumeeira !== undefined ? { telhadoCumeeira: String(c.telhadoCumeeira) as CumeeiraDeTelhado } : {}),
          ...(Array.isArray(c.telhadoDetalhes) ? { telhadoDetalhes: c.telhadoDetalhes.map(d => String(d)) as DetalheDeTelhado[] } : {}),
          ...(c.telhadoEstado !== undefined ? { telhadoEstado: textoOpcional(c.telhadoEstado, 'telhadoEstado', 80) } : {}),
          ...(c.telhadoDesgaste !== undefined ? { telhadoDesgaste: lerDesgaste(c.telhadoDesgaste, `comodos[${i}].telhadoDesgaste`) } : {}),
          ...(c.andar !== undefined ? { andar: lerAndar(c.andar, `comodos[${i}].andar`) } : {}),
        }));
        const s = sementeDe(args);
        return [texto(escrever(ctx, `${pedidos.length} cômodo(s)`, mapa => geracao(comodos(mapa, aplicarAndarBase(mapa, pedidos.map(p => limpar(p)), andarBase), s))))];
      },
    },
    {
      nome: 'atlas_mobiliar',
      descricao: 'Mobília e ilumina cômodos pela função e gênero (1 a 60 num passo). Detalhes: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        comodos: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 60 },
        luzes: { type: 'boolean' },
        andar: andarSchema,
        semente,
      }, required: ['comodos'], additionalProperties: false },
      anotacoes: { destrutiva: true },
      async executar(args) {
        const v = args.comodos;
        if (!Array.isArray(v) || !v.length) throw new Error('Falta "comodos": uma lista de 1 a 60 ids de cômodos.');
        if (v.length > 60) throw new Error(`"comodos" aceita até 60 cômodos por chamada (recebeu ${v.length}); divida em várias chamadas.`);
        if (v.some(x => typeof x !== 'string' || !x)) throw new Error('"comodos" deve conter só textos (ids de cômodos).');
        if (args.luzes !== undefined && typeof args.luzes !== 'boolean') throw new Error('"luzes" deve ser true ou false.');
        const andarBase = lerAndar(args.andar);
        const s = sementeDe(args);
        return [texto(escrever(ctx, `mobiliar ${v.length} cômodo(s)`, mapa => {
          verificarAndar(mapa, andarBase);
          const r = mobiliarLote(mapa, { comodos: v as string[], luzes: args.luzes as boolean | undefined, semente: s });
          return { comandos: r.comandos, ids: r.ids, resumo: formatarRelatorioDeMobilia(r.relatorio) };
        }))];
      },
    },
    {
      nome: 'atlas_edificio',
      descricao: 'Constrói edifícios por programa: cômodos, forma (L, T, linear…), frente, alpendre, telhado, portas, janelas, mobília e luz.',
      esquema: { type: 'object', properties: {
        edificios: { type: 'array', minItems: 1, maxItems: 12, items: { type: 'object', properties: {
          nome: { type: 'string' }, origem: { type: 'array', items: { type: 'integer' }, minItems: 2, maxItems: 2 },
          lote: { type: 'array', items: { type: 'integer' }, minItems: 2, maxItems: 2 },
          frente: { type: 'string', enum: ['n', 's', 'l', 'o'] },
          forma: { type: 'string', enum: ['auto', 'compacta', 'L', 'T', 'U', 'linear', 'patio'] },
          alpendre: { type: 'boolean' }, rotacao: { type: 'number' }, telhado: { type: ['string', 'null'] }, piso: { type: 'string' },
          mobiliar: { type: 'boolean' }, luzes: { type: 'boolean' },
          andar: andarSchema,
          comodos: { type: 'array', minItems: 1, maxItems: 12, items: { type: 'object', properties: {
            tipo: { type: 'string' }, area: { type: 'number', exclusiveMinimum: 0 }, nome: { type: 'string' }, principal: { type: 'boolean' },
          }, required: ['tipo', 'area'] } },
        }, required: ['nome', 'origem', 'frente', 'comodos'] } },
        andar: andarSchema,
        semente,
      }, required: ['edificios'], additionalProperties: false },
      anotacoes: { destrutiva: true },
      async executar(args) {
        const andarBase = lerAndar(args.andar);
        const pedidos: PedidoDeEdificio[] = itens(args, 'edificios', 12).map((e, i) => {
          const nome = textoOpcional(e.nome, `edificios[${i}].nome`, 80)?.trim();
          if (!nome) throw new Error(`Falta "edificios[${i}].nome".`);
          const orig = e.origem;
          if (!Array.isArray(orig) || orig.length !== 2 || !orig.every(Number.isInteger)) throw new Error(`"edificios[${i}].origem" deve ser [x, y] em células.`);
          let lote: [number, number] | undefined;
          if (e.lote !== undefined) {
            if (!Array.isArray(e.lote) || e.lote.length !== 2 || !e.lote.every(n => Number.isInteger(n) && n > 0)) throw new Error(`"edificios[${i}].lote" deve ser [largura, altura] em células.`);
            lote = [e.lote[0], e.lote[1]];
          }
          const listaComodos = Array.isArray(e.comodos) && e.comodos.length ? e.comodos : null;
          if (!listaComodos) throw new Error(`Falta "edificios[${i}].comodos" (1 a 12 cômodos).`);
          const parsedComodos = listaComodos.map((c, j) => {
            const co = objeto(c, `edificios[${i}].comodos[${j}]`);
            return limpar({
              tipo: String(co.tipo ?? ''),
              area: numero(co.area, `edificios[${i}].comodos[${j}].area`, 0.5, 2000),
              nome: textoOpcional(co.nome, `comodos[${j}].nome`, 80),
              principal: typeof co.principal === 'boolean' ? co.principal : undefined,
            });
          });
          return limpar({
            nome,
            origem: [orig[0], orig[1]] as [number, number],
            lote,
            frente: String(e.frente ?? '') as Frente,
            forma: e.forma !== undefined ? String(e.forma) as FormaDoEdificio : undefined,
            alpendre: typeof e.alpendre === 'boolean' ? e.alpendre : undefined,
            rotacao: e.rotacao !== undefined ? numero(e.rotacao, `edificios[${i}].rotacao`, -100, 100) : undefined,
            telhado: e.telhado === null ? null : textoOpcional(e.telhado, `edificios[${i}].telhado`, 80),
            piso: textoOpcional(e.piso, `edificios[${i}].piso`, 80),
            mobiliar: typeof e.mobiliar === 'boolean' ? e.mobiliar : undefined,
            luzes: typeof e.luzes === 'boolean' ? e.luzes : undefined,
            andar: e.andar !== undefined ? lerAndar(e.andar, `edificios[${i}].andar`) : undefined,
            comodos: parsedComodos,
          });
        });
        const s = sementeDe(args);
        return [texto(escrever(ctx, `${pedidos.length} edifício(s)`, mapa => {
          const r = construirEdificios(mapa, aplicarAndarBase(mapa, pedidos, andarBase), s);
          return { comandos: r.comandos, ids: r.ids, resumo: r.descricoes.join(' | ') };
        }))];
      },
    },
    {
      nome: 'atlas_paredes',
      descricao: 'Cria paredes, muros, cercas ou escarpas em metros. Salas: atlas_comodos. Detalhes: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        paredes: { type: 'array', minItems: 1, maxItems: MAX_ITENS, items: { type: 'object', properties: {
          path: { type: 'array', items: ponto, minItems: 2 }, kind: { type: 'string', enum: ['wall', 'low', 'fence', 'cliff'] },
          altura: { type: 'number' }, espessura: { type: 'number' }, material: { type: 'string' },
          drop: { type: 'string', enum: ['a', 'b'] }, andar: andarSchema,
        }, required: ['path'] } },
        andar: andarSchema,
      }, required: ['paredes'], additionalProperties: false },
      anotacoes: { destrutiva: true },
      async executar(args) {
        const andarBase = lerAndar(args.andar);
        const pedidos = itens(args, 'paredes').map((p, i) => ({
          path: pontos(p.path, `paredes[${i}].path`), ...(p.kind !== undefined ? { kind: p.kind as 'wall' } : {}),
          ...(p.altura !== undefined ? { altura: numero(p.altura, 'altura', 0.05, 20) } : {}), ...(p.espessura !== undefined ? { espessura: numero(p.espessura, 'espessura', 0.02, 5) } : {}),
          ...(p.material !== undefined ? { material: textoOpcional(p.material, 'material', 80) } : {}),
          ...(p.drop !== undefined ? { drop: p.drop as 'a' | 'b' } : {}),
          ...(p.andar !== undefined ? { andar: lerAndar(p.andar, `paredes[${i}].andar`) } : {}),
        }));
        return [texto(escrever(ctx, `${pedidos.length} parede(s)`, mapa => geracao(paredes(mapa, aplicarAndarBase(mapa, pedidos, andarBase)))))];
      },
    },
    {
      nome: 'atlas_portas',
      descricao: 'Abre portas, janelas, arcos ou passagens secretas na parede mais próxima (em metros). Crie cômodo/parede antes. Detalhes: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        portas: { type: 'array', minItems: 1, maxItems: MAX_ITENS, items: { type: 'object', properties: {
          perto: ponto, tipo: { type: 'string', enum: ['door', 'window', 'arch', 'secret'] }, estado: { type: 'string', enum: ['closed', 'open', 'locked'] }, largura: { type: 'number' }, andar: andarSchema,
          transicao: { type: 'object', properties: { mapa: { type: 'string' }, entrada: { type: 'string' }, andar: andarSchema, posicao: ponto }, required: ['mapa'] },
        }, required: ['perto'] } },
        andar: andarSchema,
      }, required: ['portas'], additionalProperties: false },
      anotacoes: { destrutiva: true },
      async executar(args) {
        const andarBase = lerAndar(args.andar);
        const pedidos = itens(args, 'portas').map((p, i) => {
          let transicao: TransicaoDeMapa | undefined;
          if (p.transicao !== undefined) {
            const tr = objeto(p.transicao, `portas[${i}].transicao`);
            const mapaDest = textoOpcional(tr.mapa, `portas[${i}].transicao.mapa`, 64)?.trim();
            if (!mapaDest) throw new Error(`Falta "portas[${i}].transicao.mapa".`);
            const entrada = textoOpcional(tr.entrada, `portas[${i}].transicao.entrada`, 64)?.trim();
            const andarDest = lerAndar(tr.andar, `portas[${i}].transicao.andar`);
            const posDest = tr.posicao !== undefined ? pontos([tr.posicao], `portas[${i}].transicao.posicao`)[0]! : undefined;
            transicao = {
              toMapId: mapaDest,
              ...(entrada ? { toTargetId: entrada } : {}),
              ...(andarDest !== undefined ? { toLevel: andarDest } : {}),
              ...(posDest ? { toPosition: posDest } : {}),
            };
          }
          return {
            perto: pontos([p.perto], `portas[${i}].perto`)[0]!, ...(p.tipo !== undefined ? { tipo: p.tipo as 'door' } : {}), ...(p.estado !== undefined ? { estado: p.estado as 'open' } : {}),
            ...(p.largura !== undefined ? { largura: numero(p.largura, 'largura', 0.2, 6) } : {}),
            ...(p.andar !== undefined ? { andar: lerAndar(p.andar, `portas[${i}].andar`) } : {}),
            ...(transicao ? { transicao } : {}),
          };
        });
        return [texto(escrever(ctx, `${pedidos.length} abertura(s)`, mapa => geracao(portas(mapa, aplicarAndarBase(mapa, pedidos, andarBase)))))];
      },
    },
    {
      nome: 'atlas_objetos',
      descricao: 'Coloca até 200 objetos, em metros. "item": receita, colecao ou "familia:<id>" (atlas_catalogo). Detalhes: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        objetos: { type: 'array', minItems: 1, maxItems: MAX_OBJETOS, items: { type: 'object', properties: {
          item: { type: 'string' }, pos: ponto, rotacao: { type: 'number' }, escala: { type: 'number', minimum: 0.05, maximum: 50 },
          camada: { type: 'string', enum: ['floor', 'table', 'wall', 'ceiling', 'underwater'] }, submerso: { type: 'boolean' }, oculto: { type: 'boolean' }, params: { type: 'object' },
          andar: andarSchema,
          escada: { type: 'object', properties: { leva: andarSchema, mapa: { type: 'string' }, entrada: { type: 'string' }, posicao: ponto } },
        }, required: ['item', 'pos'] } },
        andar: andarSchema,
        semente,
      }, required: ['objetos'], additionalProperties: false },
      anotacoes: { destrutiva: false },
      async executar(args) {
        const andarBase = lerAndar(args.andar);
        const pedidos = itens(args, 'objetos', MAX_OBJETOS).map((o, i) => {
          let escada: { leva?: string | null; mapa?: string; entrada?: string; posicao?: Ponto } | undefined;
          if (o.escada !== undefined) {
            const eo = objeto(o.escada, `objetos[${i}].escada`);
            const leva = lerAndar(eo.leva, `objetos[${i}].escada.leva`);
            const mapaDest = textoOpcional(eo.mapa, `objetos[${i}].escada.mapa`, 64)?.trim();
            const entrada = textoOpcional(eo.entrada, `objetos[${i}].escada.entrada`, 64)?.trim();
            if (leva === undefined && !mapaDest) throw new Error(`Falta "objetos[${i}].escada.leva" ou "objetos[${i}].escada.mapa".`);
            escada = {
              leva: leva ?? null,
              ...(mapaDest ? { mapa: mapaDest } : {}),
              ...(entrada ? { entrada } : {}),
              ...(eo.posicao !== undefined ? { posicao: pontos([eo.posicao], `objetos[${i}].escada.posicao`)[0]! } : {}),
            };
          }
          return {
            item: textoOpcional(o.item, 'item', 120) ?? '', pos: pontos([o.pos], `objetos[${i}].pos`)[0]!,
            ...(o.rotacao !== undefined ? { rotacao: numero(o.rotacao, 'rotacao', -1000, 1000) } : {}), ...(o.escala !== undefined ? { escala: numero(o.escala, 'escala', 0.05, 50) } : {}),
            ...(o.camada !== undefined ? { camada: o.camada as 'floor' } : {}), ...(typeof o.submerso === 'boolean' ? { submerso: o.submerso } : {}),
            ...(typeof o.oculto === 'boolean' ? { oculto: o.oculto } : {}),
            ...(o.params !== undefined ? { params: objeto(o.params, 'params') } : {}),
            ...(o.andar !== undefined ? { andar: lerAndar(o.andar, `objetos[${i}].andar`) } : {}),
            ...(escada ? { escada } : {}),
          };
        });
        const s = sementeDe(args);
        return [texto(escrever(ctx, `${pedidos.length} objeto(s)`, mapa => {
          const lista = aplicarAndarBase(mapa, pedidos, andarBase);
          for (const it of lista) if (it.escada && !it.escada.mapa) verificarAndar(mapa, it.escada.leva);
          return geracao(objetos(mapa, lista, s));
        }))];
      },
    },
    {
      nome: 'atlas_espalhar',
      descricao: 'Espalha um conjunto de objetos numa região (m). Conjuntos em atlas_catalogo { parte: "conjuntos" }. Detalhes: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        conjunto: { type: 'string', enum: TODOS_OS_CONJUNTOS.map(c => c.id) }, forma: esquemaDaForma(),
        densidade: { type: 'number', exclusiveMinimum: 0, maximum: 20 }, andar: andarSchema, semente,
      }, required: ['conjunto', 'forma'], additionalProperties: false },
      anotacoes: { destrutiva: false },
      async executar(args) {
        const conjunto = verificarId('conjunto', args.conjunto, TODOS_OS_CONJUNTOS.map(c => ({ id: c.id, nome: c.id })));
        const forma = validarForma(args.forma);
        const densidade = args.densidade === undefined ? undefined : numero(args.densidade, 'densidade', 0.001, 20);
        const andar = lerAndar(args.andar);
        const s = sementeDe(args);
        return [texto(escrever(ctx, `espalhar ${conjunto}`, mapa => {
          verificarAndar(mapa, andar);
          return geracao(espalhar(mapa, { conjunto, forma, densidade, ...(andar !== undefined ? { andar } : {}) }, s));
        }))];
      },
    },
    {
      nome: 'atlas_arranjo',
      descricao: 'Dispõe até 300 objetos em fileiras, grade, aglomerado, caminho, círculo ou bordas; evita paredes e portas.',
      esquema: { type: 'object', properties: {
        padrao: { type: 'string', enum: ['fileiras', 'grade-solta', 'aglomerado', 'ao-longo', 'circulo', 'bordas'] },
        area: esquemaDaForma(),
        itens: { type: 'array', minItems: 1, maxItems: 20, items: { type: 'object', properties: {
          item: { type: 'string' }, peso: { type: 'number', exclusiveMinimum: 0 },
          escala: { type: 'array', items: { type: 'number', exclusiveMinimum: 0 }, minItems: 2, maxItems: 2 },
          params: { type: 'object' },
        }, required: ['item'] } },
        espacamento: { type: 'array', items: { type: 'number', exclusiveMinimum: 0.1 }, minItems: 2, maxItems: 2 },
        angulo: { type: 'number' }, desalinho: { type: 'number', minimum: 0 }, giro: { type: 'number', minimum: 0 },
        falhas: { type: 'number', minimum: 0, maximum: 0.6 },
        encarar: { type: 'string', enum: ['fileira', 'centro', 'caminho', 'livre'] },
        grupos: { type: 'object', properties: {
          tamanho: { type: 'array', items: { type: 'integer', minimum: 1 }, minItems: 2, maxItems: 2 },
          vazio: { type: 'number', minimum: 0 },
        }, required: ['tamanho', 'vazio'] },
        andar: andarSchema,
        semente,
      }, required: ['padrao', 'area', 'itens', 'espacamento'], additionalProperties: false },
      anotacoes: { destrutiva: true },
      async executar(args) {
        const andar = lerAndar(args.andar);
        const area = validarForma(args.area);
        const itensRaw = itens(args, 'itens', 20).map((it, i) => {
          const item = textoOpcional(it.item, `itens[${i}].item`, 120) ?? '';
          let escala: [number, number] | undefined;
          if (it.escala !== undefined) {
            if (!Array.isArray(it.escala) || it.escala.length !== 2) throw new Error(`"itens[${i}].escala" deve ser [min, max].`);
            escala = [numero(it.escala[0], 'escala[0]', 0.05, 50), numero(it.escala[1], 'escala[1]', 0.05, 50)];
          }
          return limpar({
            item,
            peso: it.peso !== undefined ? numero(it.peso, 'peso', 0.01, 1000) : undefined,
            escala,
            params: it.params !== undefined ? objeto(it.params, 'params') : undefined,
          });
        });
        const esp = args.espacamento;
        if (!Array.isArray(esp) || esp.length !== 2) throw new Error('"espacamento" deve ser [dx, dy] em metros.');
        const espacamento: [number, number] = [numero(esp[0], 'espacamento[0]', 0.15, 200), numero(esp[1], 'espacamento[1]', 0.15, 200)];
        let grupos: PedidoDeArranjo['grupos'];
        if (args.grupos !== undefined) {
          const g = objeto(args.grupos, 'grupos');
          if (!Array.isArray(g.tamanho) || g.tamanho.length !== 2 || !g.tamanho.every(n => Number.isInteger(n) && n >= 1)) throw new Error('"grupos.tamanho" deve ser [cols, rows] inteiros.');
          grupos = { tamanho: [g.tamanho[0], g.tamanho[1]], vazio: numero(g.vazio, 'grupos.vazio', 0, 100) };
        }
        const pedido: PedidoDeArranjo = limpar({
          padrao: String(args.padrao ?? '') as Padrao,
          area,
          itens: itensRaw,
          espacamento,
          angulo: args.angulo !== undefined ? numero(args.angulo, 'angulo', -100, 100) : undefined,
          desalinho: args.desalinho !== undefined ? numero(args.desalinho, 'desalinho', 0, 50) : undefined,
          giro: args.giro !== undefined ? numero(args.giro, 'giro', 0, 6.2832) : undefined,
          falhas: args.falhas !== undefined ? numero(args.falhas, 'falhas', 0, 0.6) : undefined,
          encarar: args.encarar !== undefined ? String(args.encarar) as PedidoDeArranjo['encarar'] : undefined,
          grupos,
          andar,
        });
        const s = sementeDe(args);
        return [texto(escrever(ctx, `arranjo ${pedido.padrao}`, mapa => {
          verificarAndar(mapa, andar);
          const r = arranjar(mapa, pedido, s);
          return { comandos: r.comandos, ids: r.ids, resumo: `${r.ids.length} item(ns) colocado(s); ${r.ignorados} posição(ões) ignorada(s)` };
        }))];
      },
    },
    {
      nome: 'atlas_luzes',
      descricao: 'Acende luzes no mapa aberto, em metros. Presets: atlas_catalogo luzes. Detalhes: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        luzes: { type: 'array', minItems: 1, maxItems: MAX_ITENS, items: { type: 'object', properties: {
          preset: { type: 'string', enum: PRESETS_DE_LUZ.map(l => l.id) }, pos: ponto, direcao: { type: 'number' },
          raio: { type: 'number', minimum: 0.1, maximum: 200 }, cor: { type: 'string' }, intensidade: { type: 'number', minimum: 0, maximum: 3 },
          raios: { type: 'boolean', description: 'Raios visíveis; sem cone, feixe que desce de uma abertura no teto.' },
          andar: andarSchema,
        }, required: ['preset', 'pos'] } },
        andar: andarSchema,
      }, required: ['luzes'], additionalProperties: false },
      anotacoes: { destrutiva: false },
      async executar(args) {
        const andarBase = lerAndar(args.andar);
        const pedidos = itens(args, 'luzes').map((l, i) => ({
          preset: verificarId('preset de luz', l.preset, PRESETS_DE_LUZ), pos: pontos([l.pos], `luzes[${i}].pos`)[0]!,
          ...(l.direcao !== undefined ? { direcao: numero(l.direcao, 'direcao', -1000, 1000) } : {}), ...(l.raio !== undefined ? { raio: numero(l.raio, 'raio', 0.1, 200) } : {}),
          ...(l.cor !== undefined ? { cor: cor(l.cor, 'cor') } : {}), ...(l.intensidade !== undefined ? { intensidade: numero(l.intensidade, 'intensidade', 0, 3) } : {}),
          ...(l.raios !== undefined ? { raios: l.raios === true } : {}),
          ...(l.andar !== undefined ? { andar: lerAndar(l.andar, `luzes[${i}].andar`) } : {}),
        }));
        return [texto(escrever(ctx, `${pedidos.length} luz(es)`, mapa => geracao(luzes(mapa, aplicarAndarBase(mapa, pedidos, andarBase)))))];
      },
    },
    {
      nome: 'atlas_ambiente',
      descricao: 'Ajusta clima e acabamento do mapa aberto. Presets: atlas_catalogo climas. Detalhes: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        clima: { type: 'object', properties: {
          preset: { type: 'string' }, horario: { type: 'string' },
          tempo: { type: 'object', properties: { rain: unidadeEsq, snow: unidadeEsq, fog: unidadeEsq, dust: unidadeEsq, embers: unidadeEsq, leaves: unidadeEsq, lightning: unidadeEsq, wind: { type: 'number', minimum: -1, maximum: 1 } } },
          ambiente: { type: 'object', properties: { color: { type: 'string' }, intensity: unidadeEsq }, required: ['color', 'intensity'] },
          sol: { type: ['object', 'null'], properties: { angle: { type: 'number' }, color: { type: 'string' }, intensity: { type: 'number', minimum: 0, maximum: 3 } }, required: ['angle', 'color', 'intensity'] },
          redeLigada: { type: 'boolean' },
          luzInterna: { type: 'number', minimum: 0.05, maximum: 1 },
        } },
        acabamento: { type: 'object', properties: {
          preset: { type: 'string' }, texture: unidadeEsq, vignette: unidadeEsq, grain: unidadeEsq, glow: unidadeEsq, relief: unidadeEsq, ao: unidadeEsq, exposure: { type: 'number', minimum: 0, maximum: 4 }, saturation: { type: 'number', minimum: 0, maximum: 2 }, tint: { type: 'string' },
          grade: { type: 'object', properties: { lift: { type: 'number', minimum: -1, maximum: 1 }, gamma: { type: 'number', minimum: 0.1, maximum: 4 }, gain: { type: 'number', minimum: 0, maximum: 4 } } },
          edges: { type: 'object', properties: { kind: { type: 'string', enum: ['none', 'clouds', 'dark', 'fog'] }, amount: unidadeEsq }, required: ['kind', 'amount'] },
          split: { type: ['object', 'null'], properties: { shadows: { type: 'string' }, highlights: { type: 'string' }, balance: { type: 'number' }, amount: { type: 'number' } }, required: ['shadows', 'highlights', 'amount'] },
        } },
        guardarClima: { type: 'object', properties: { id: { type: 'string' }, nome: { type: 'string' } }, required: ['id', 'nome'] },
      }, additionalProperties: false },
      anotacoes: { destrutiva: true },
      async executar(args) {
        if (args.clima === undefined && args.acabamento === undefined && args.guardarClima === undefined) throw new Error('Passe "clima", "acabamento" e/ou "guardarClima".');
        return [texto(escrever(ctx, 'ambiente', mapa => ({ comandos: comandosDeAmbiente(mapa, args), ids: [] })))];
      },
    },
    {
      nome: 'atlas_regioes',
      descricao: 'Cria regiões funcionais (reveal, trigger, audio, note) no mapa aberto, em metros.',
      esquema: { type: 'object', properties: {
        regioes: { type: 'array', minItems: 1, maxItems: MAX_ITENS, items: { type: 'object', properties: {
          poligono: { type: 'array', items: ponto, minItems: 3 }, tipo: { type: 'string', enum: ['reveal', 'trigger', 'audio', 'note'] },
          nome: { type: 'string' }, texto: { type: 'string' }, somenteMestre: { type: 'boolean' }, andar: andarSchema,
        }, required: ['poligono', 'tipo'] } },
        andar: andarSchema,
      }, required: ['regioes'], additionalProperties: false },
      anotacoes: { destrutiva: false },
      async executar(args) {
        const andarBase = lerAndar(args.andar);
        const pedidos = itens(args, 'regioes').map((r, i) => ({
          poligono: pontos(r.poligono, `regioes[${i}].poligono`), tipo: String(r.tipo ?? '') as 'reveal',
          ...(r.nome !== undefined ? { nome: textoOpcional(r.nome, 'nome', 120) } : {}), ...(r.texto !== undefined ? { texto: textoOpcional(r.texto, 'texto', 5000) } : {}),
          ...(typeof r.somenteMestre === 'boolean' ? { somenteMestre: r.somenteMestre } : {}),
          ...(r.andar !== undefined ? { andar: lerAndar(r.andar, `regioes[${i}].andar`) } : {}),
        }));
        return [texto(escrever(ctx, `${pedidos.length} região(ões)`, mapa => geracao(regioes(mapa, aplicarAndarBase(mapa, pedidos.map(p => limpar(p)), andarBase)))))];
      },
    },
    {
      nome: 'atlas_presenca',
      descricao: 'Pinta ou apaga presença (musgo, sangue, mofo...) em metros. Pincéis: atlas_catalogo presenca. Guia: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        pincel: { type: 'string', enum: PINCEIS_DE_PRESENCA.map(p => p.id) }, forma: esquemaDaForma(), intensidade: unidadeEsq, andar: andarSchema, semente,
        apagar: { type: 'boolean', description: 'true apaga a presença na forma (sem pincel, todos os pincéis).' },
      }, required: ['forma'], additionalProperties: false },
      anotacoes: { destrutiva: false },
      async executar(args) {
        const apagar = args.apagar === true;
        if (!apagar && args.pincel === undefined) throw new Error('Falta o argumento "pincel" (ou passe apagar: true).');
        const pincel = args.pincel === undefined ? null : verificarId('pincel de presença', args.pincel, PINCEIS_DE_PRESENCA);
        const forma = validarForma(args.forma);
        const intensidade = args.intensidade === undefined ? undefined : numero(args.intensidade, 'intensidade', 0, 1);
        const andar = lerAndar(args.andar);
        const s = sementeDe(args);
        return [texto(escrever(ctx, apagar ? `apagar presença${pincel ? ` ${pincel}` : ''}` : `presença ${pincel}`, mapa => {
          verificarAndar(mapa, andar);
          const celulas = celulasDaForma(forma, { resolucao: mapa.terrain.resolution, largura: mapa.bounds.width, altura: mapa.bounds.height, semente: sementeDaForma(Math.floor(s) || 1, 0) });
          if (!celulas.length) return { comandos: [], ids: [] };
          const nivel = andar ?? null;
          if (apagar) return { comandos: [{ tipo: 'presenca.apagar', brush: pincel, celulas, ...(nivel !== null ? { levelId: nivel } : {}) }], ids: [] };
          const comandos: Comando[] = [{ tipo: 'presenca.pintar', brush: pincel!, celulas, ...(intensidade !== undefined ? { intensidade } : {}), ...(nivel !== null ? { levelId: nivel } : {}) }];
          const id = `p_${pincel!.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60)}${nivel ? `_${nivel.slice(0, 20)}` : ''}`;
          const atual = intensidade ?? mapa.presence[id]?.intensity ?? 0.6;
          return { comandos, ids: [], resumo: `Intensidade do pincel ${pincel}: ${atual}` };
        }))];
      },
    },
    {
      nome: 'atlas_notas',
      descricao: 'Escreve notas no mapa aberto (geral e por cômodo), substituindo as anteriores. Detalhes: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        mapa: { type: 'string' },
        comodos: { type: 'array', minItems: 1, maxItems: MAX_ITENS, items: { type: 'object', properties: { id: { type: 'string' }, leitura: { type: 'string' }, notasMestre: { type: 'string' } }, required: ['id'] } },
      }, additionalProperties: false },
      anotacoes: { destrutiva: false },
      async executar(args) {
        if (args.mapa === undefined && args.comodos === undefined) throw new Error('Passe "mapa" e/ou "comodos".');
        const nota = args.mapa === undefined ? undefined : textoOpcional(args.mapa, 'mapa', 5000) ?? '';
        const lista = args.comodos === undefined ? [] : itens(args, 'comodos').map((c, i) => {
          const id = textoOpcional(c.id, `comodos[${i}].id`, 80);
          if (!id) throw new Error(`Falta "comodos[${i}].id".`);
          if (c.leitura === undefined && c.notasMestre === undefined) throw new Error(`"comodos[${i}]" precisa de "leitura" e/ou "notasMestre".`);
          return { id, patch: { ...(c.leitura !== undefined ? { leitura: textoOpcional(c.leitura, 'leitura', 5000) ?? '' } : {}), ...(c.notasMestre !== undefined ? { notasMestre: textoOpcional(c.notasMestre, 'notasMestre', 5000) ?? '' } : {}) } };
        });
        return [texto(escrever(ctx, 'notas', mapa => {
          for (const c of lista) if (!mapa.rooms[c.id]) throw new Error(`O cômodo “${c.id}” não existe; cômodos do mapa: ${Object.keys(mapa.rooms).join(', ') || '(nenhum)'}.`);
          const comandos: Comando[] = [];
          if (nota !== undefined) comandos.push({ tipo: 'mapa.notas', texto: nota });
          for (const c of lista) comandos.push({ tipo: 'comodo.notas', id: c.id, patch: c.patch });
          return { comandos, ids: [] };
        }))];
      },
    },
    {
      nome: 'atlas_caminho',
      descricao: 'Traça caminhos orgânicos em METROS (curva, largura, borda e sulcos), 1 a 20 num passo. Guia: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        caminhos: { type: 'array', minItems: 1, maxItems: 20, items: { type: 'object', properties: {
          pontos: { type: 'array', minItems: 2, items: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 } },
          largura: { oneOf: [{ type: 'number' }, { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 }] },
          material: { type: 'string' },
          borda: { type: 'object', properties: { material: { type: 'string' }, largura: { type: 'number' } }, required: ['material', 'largura'], additionalProperties: false },
          sulcos: { type: 'boolean' },
          irregular: { type: 'number' },
        }, required: ['pontos', 'largura', 'material'], additionalProperties: false } },
        semente,
      }, required: ['caminhos'], additionalProperties: false },
      anotacoes: { destrutiva: true },
      async executar(args) {
        const lista = args.caminhos;
        if (!Array.isArray(lista) || !lista.length) throw new Error('Falta "caminhos": uma lista de 1 a 20 caminhos.');
        if (lista.length > 20) throw new Error(`"caminhos" aceita até 20 itens por chamada (recebeu ${lista.length}).`);
        const s = sementeDe(args);
        const pedidos: PedidoDeCaminho[] = lista.map((raw, i) => {
          const item = objeto(raw, `caminhos[${i}]`);
          const larg = item.largura;
          let largura: number | [number, number];
          if (typeof larg === 'number') largura = numero(larg, `caminhos[${i}].largura`, 0.25, 40);
          else if (Array.isArray(larg) && larg.length === 2) largura = [numero(larg[0], `caminhos[${i}].largura[0]`, 0.25, 40), numero(larg[1], `caminhos[${i}].largura[1]`, 0.25, 40)];
          else throw new Error(`caminhos[${i}].largura deve ser número ou [min, max].`);
          const bordaRaw = item.borda === undefined ? undefined : objeto(item.borda, `caminhos[${i}].borda`);
          return {
            pontos: pontos(item.pontos, `caminhos[${i}].pontos`),
            largura,
            material: String(item.material ?? ''),
            ...(bordaRaw ? { borda: { material: String(bordaRaw.material ?? ''), largura: numero(bordaRaw.largura, `caminhos[${i}].borda.largura`, 0.25, 10) } } : {}),
            ...(typeof item.sulcos === 'boolean' ? { sulcos: item.sulcos } : {}),
            ...(item.irregular !== undefined ? { irregular: numero(item.irregular, `caminhos[${i}].irregular`, 0, 5) } : {}),
          };
        });
        return [texto(escrever(ctx, `${pedidos.length} caminho(s)`, mapa => {
          const comandos: Comando[] = [];
          for (let i = 0; i < pedidos.length; i++) comandos.push(...caminho(mapa, pedidos[i]!, s + i * 31).comandos);
          return { comandos, ids: [], resumo: `${pedidos.length} caminho(s) traçado(s). Confira com atlas_ver_mapa.` };
        }))];
      },
    },
    {
      nome: 'atlas_momento',
      descricao: 'Cria ou refaz momento no mapa (sem "id" cria; com "id" altera). Passos: atlas_catalogo momentos. Detalhes: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: {
        id: { type: 'string' },
        nome: { type: 'string', minLength: 1, maxLength: 60 },
        cor: { type: 'string' },
        passos: { type: 'array', maxItems: 60, items: esquemaDoPasso() },
      }, required: ['nome', 'passos'], additionalProperties: false },
      anotacoes: { destrutiva: false },
      async executar(args) {
        const nome = textoOpcional(args.nome, 'nome', 60)?.trim();
        if (!nome) throw new Error('Falta o argumento "nome" (1 a 60 caracteres).');
        const cor = args.cor === undefined || args.cor === null ? null : args.cor as string;
        if (!Array.isArray(args.passos)) throw new Error('Falta "passos": uma lista de passos (pode ser vazia).');
        const idPedido = textoOpcional(args.id, 'id', 64);
        return [texto(escrever(ctx, 'momento', mapa => {
          let id: string;
          if (idPedido) {
            if (!mapa.moments[idPedido]) throw new Error(`O momento “${idPedido}” não existe; omita "id" para criar um novo.`);
            id = idPedido;
          } else {
            do id = `ia${Math.random().toString(36).slice(2, 10)}`; while (mapa.moments[id]);
          }
          const momento: Momento = { id, nome, cor, passos: args.passos as PassoDeMomento[] };
          const erro = momentoValido(momento);
          if (erro) throw new Error(erro);
          const refs = referenciasDosPassos(mapa, momento.passos);
          if (refs) throw new Error(refs);
          return { comandos: [{ tipo: 'momento.salvar', momento }], ids: [id] };
        }))];
      },
    },
    {
      nome: 'atlas_momento_testar',
      descricao: 'Toca um momento do mapa aberto e espera terminar (máx. 2 min). Detalhes: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
      anotacoes: { destrutiva: false, idempotente: true },
      async executar(args) {
        const store = ctx.store();
        if (!store) throw new Error(SEM_MAPA);
        const id = textoOpcional(args.id, 'id', 64);
        if (!id) throw new Error('Falta o argumento "id".');
        const mapa = store.documento, momento = mapa.moments[id];
        if (!momento) throw new Error(`O momento “${id}” não existe; momentos do mapa: ${Object.keys(mapa.moments).join(', ') || '(nenhum)'}.`);
        if (!ctx.tocarMomento) throw new Error('Esta aba não consegue tocar momentos.');
        const limite = Math.min(120_000, duracaoEstimada(momento) + 5_000);
        let timer: ReturnType<typeof setTimeout> | undefined;
        const estouro = new Promise<'tempo esgotado'>(r => { timer = setTimeout(() => r('tempo esgotado'), limite); });
        let resultado: 'fim' | 'cancelado' | 'tempo esgotado';
        try { resultado = await Promise.race([ctx.tocarMomento(id), estouro]); } finally { clearTimeout(timer); }
        if (resultado === 'tempo esgotado') ctx.pararMomento?.();
        return [json({ id, nome: momento.nome, resultado, passos: momento.passos.map((p, i) => `${i + 1}. ${descreverPasso(p, mapa)}`) })];
      },
    },
    {
      nome: 'atlas_remover',
      descricao: 'Remove entidades do mapa aberto pelos ids (atlas_mapa_ler). Detalhes: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1 } }, required: ['ids'], additionalProperties: false },
      anotacoes: { destrutiva: true },
      async executar(args) {
        const ids = listaDeIds(args);
        return [texto(escrever(ctx, 'remover', mapa => removerIds(mapa, ids)))];
      },
    },
    {
      nome: 'atlas_mover',
      descricao: 'Move objetos, luzes, peças e regiões por [dx, dy] em metros. Detalhes: plataforma_guia ferramentas-atlas.',
      esquema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1 }, delta: ponto }, required: ['ids', 'delta'], additionalProperties: false },
      anotacoes: { destrutiva: false },
      async executar(args) {
        const ids = listaDeIds(args);
        const d = Array.isArray(args.delta) ? args.delta : [];
        if (d.length !== 2) throw new Error('"delta" deve ser [dx, dy] em metros.');
        const delta: [number, number] = [numero(d[0], 'delta[0]', -1000, 1000), numero(d[1], 'delta[1]', -1000, 1000)];
        return [texto(escrever(ctx, 'mover', mapa => moverIds(mapa, ids, delta)))];
      },
    },
    {
      nome: 'atlas_salvar',
      descricao: 'Grava o mapa aberto (botão Gravar). Use ao fim das mudanças; sem isso ficam só como rascunho.',
      esquema: { type: 'object', properties: {}, additionalProperties: false },
      anotacoes: { destrutiva: false, idempotente: true },
      async executar() {
        const store = ctx.store();
        if (!store) throw new Error(SEM_MAPA);
        if (!ctx.salvar) throw new Error('Esta aba não consegue gravar o mapa.');
        if (!store.sujo) return [json({ salvo: false, motivo: 'Não havia nada a gravar: o mapa já está gravado.', revisao: store.documento.revision })];
        const { revisao } = await ctx.salvar();
        registrarChamada({ rotulo: 'salvar', ids: [], ok: true });
        return [json({ salvo: true, revisao })];
      },
    },
    {
      nome: 'atlas_desfazer',
      descricao: 'Desfaz as últimas entradas do histórico do mapa (1 a 20, padrão 1) e devolve os rótulos.',
      esquema: { type: 'object', properties: { passos: { type: 'integer', minimum: 1, maximum: 20 } }, additionalProperties: false },
      anotacoes: { destrutiva: true },
      async executar(args) {
        const store = ctx.store();
        if (!store) throw new Error(SEM_MAPA);
        const passos = args.passos === undefined ? 1 : numero(args.passos, 'passos', 1, 20);
        if (!Number.isInteger(passos)) throw new Error('"passos" deve ser um inteiro entre 1 e 20.');
        if (!store.podeDesfazer) throw new Error('Não há nada para desfazer: o histórico do mapa aberto está vazio.');
        const desfeitos: string[] = [];
        for (let i = 0; i < passos && store.podeDesfazer; i++) { desfeitos.push(store.rotuloDesfazer); store.desfazer(); }
        registrarChamada({ rotulo: `desfazer ${desfeitos.length}`, ids: [], ok: true });
        return [json({ desfeitos, restantes: store.podeDesfazer, aviso: AVISO_NAO_GRAVADO })];
      },
    },
  ];
}

// ---------- Momentos ----------
/** Os tipos de passo (a mesma lista de `atlas_catalogo { parte: "momentos" }`; um teste confere). */
export const TIPOS_DE_PASSO_ESQUEMA = ['esperar', 'som', 'silencio', 'efeito', 'clima', 'tela', 'letreiro', 'camera', 'revelar', 'interagir', 'luz', 'objeto', 'agua', 'pista', 'nota'] as const;

const refEsquema = () => ({ type: 'object', properties: { app: { type: 'string' }, tipo: { type: 'string' }, id: { type: 'string' } }, required: ['app', 'tipo', 'id'] });
const msEsquema = (min: number, max: number) => ({ type: 'number', minimum: min, maximum: max });
const passo = (tipo: string, props: Record<string, unknown>, obrigatorios: string[]) => ({ type: 'object', properties: { tipo: { const: tipo }, ...props }, required: ['tipo', ...obrigatorios] });

/** O esquema JSON de UM passo de momento: `oneOf` por `tipo`, com os limites de `domain/momentos.ts`. */
export function esquemaDoPasso(): Record<string, unknown> {
  return {
    description: 'Passo do momento (tipos: atlas_catalogo momentos).',
    oneOf: [
      passo('esperar', { ms: msEsquema(100, 120_000) }, ['ms']),
      passo('som', { ref: refEsquema() }, ['ref']),
      passo('silencio', { ms: msEsquema(0, 30_000) }, ['ms']),
      passo('efeito', { efeito: { enum: [...EVENTOS_DE_CENA, 'relampago'] } }, ['efeito']),
      passo('clima', { clima: { type: 'string', maxLength: 60 } }, ['clima']),
      passo('tela', { acao: { enum: ['escurecer', 'clarear'] }, ms: msEsquema(0, 10_000) }, ['acao', 'ms']),
      passo('letreiro', { titulo: { type: 'string', minLength: 1, maxLength: 120 }, subtitulo: { type: 'string', maxLength: 200 }, peca: { type: ['string', 'null'] }, estilo: { enum: ['apresentacao', 'capitulo'] }, ms: msEsquema(1_000, 20_000) }, ['titulo', 'subtitulo', 'peca', 'estilo', 'ms']),
      passo('camera', { alvo: { type: 'object', properties: { colecao: { enum: ['rooms', 'regions', 'tokens'] }, id: { type: 'string' } }, required: ['colecao', 'id'] } }, ['alvo']),
      passo('revelar', { ids: { type: 'array', items: { type: 'string' }, maxItems: 100 } }, ['ids']),
      passo('interagir', { id: { type: 'string' } }, ['id']),
      passo('luz', { ids: { type: 'array', items: { type: 'string' }, maxItems: 100 }, acao: { enum: ['ligar', 'desligar', 'alternar'] } }, ['ids', 'acao']),
      passo('objeto', { ids: { type: 'array', items: { type: 'string' }, maxItems: 100 }, acao: { enum: ['mostrar', 'esconder'] } }, ['ids', 'acao']),
      passo('agua', { acao: { enum: ['subir', 'baixar'] }, deixar: { type: 'string', maxLength: 60 }, etapas: { type: 'integer', minimum: 1, maximum: 60 }, material: { type: 'string' }, ms: msEsquema(100, 120_000), poligono: { type: 'array', items: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 }, minItems: 3 } }, ['material', 'ms', 'poligono']),
      passo('pista', { ref: refEsquema(), mostrar: { type: 'boolean' } }, ['ref', 'mostrar']),
      passo('nota', { texto: { type: 'string', maxLength: 400 } }, ['texto']),
    ],
  };
}

/** Confere os passos contra o mapa aberto. Devolve a mensagem do primeiro problema (com o número do passo) ou `null`. */
function referenciasDosPassos(mapa: MapaAtlas, passos: readonly PassoDeMomento[]): string | null {
  const lista = (o: Record<string, unknown>) => Object.keys(o).join(', ') || '(nenhum)';
  for (let i = 0; i < passos.length; i++) {
    const p = passos[i]!, erro = (m: string) => `Passo ${i + 1} (${p.tipo}): ${m}`;
    switch (p.tipo) {
      case 'clima':
        if (!presetDeClima(p.clima) && !mapa.customClimates[p.clima]) {
          const todos = [...PRESETS_DE_CLIMA.map(c => ({ id: c.id, nome: c.nome })), ...Object.values(mapa.customClimates).map(c => ({ id: c.id, nome: c.name }))];
          return erro(`o clima “${p.clima}” não existe; ${sugerir(p.clima, todos)}.`);
        }
        break;
      case 'camera': {
        const { colecao, id } = p.alvo, colecaoDoMapa = mapa[colecao] as Record<string, unknown>;
        if (!colecaoDoMapa[id]) return erro(`${colecao === 'rooms' ? 'o cômodo' : colecao === 'regions' ? 'a região' : 'a peça'} “${id}” não existe; existentes: ${lista(colecaoDoMapa)}.`);
        break;
      }
      case 'revelar':
        for (const id of p.ids) {
          if (mapa.rooms[id] || mapa.openings[id]) continue;
          if (mapa.regions[id]) {
            if (mapa.regions[id].kind !== 'reveal') return erro(`a região “${id}” não é do tipo "reveal" (é ${mapa.regions[id].kind}).`);
            continue;
          }
          return erro(`o cômodo “${id}” não existe; cômodos do mapa: ${lista(mapa.rooms)}.`);
        }
        break;
      case 'luz':
        for (const id of p.ids) {
          const temLuz = !!mapa.lights[id] || Object.values(mapa.lights).some(l => l.ownerId === id);
          if (!temLuz && !mapa.props[id]) return erro(`a luz ou objeto “${id}” não existe no mapa; luzes: ${lista(mapa.lights)}.`);
        }
        break;
      case 'objeto':
        for (const id of p.ids) {
          if (!mapa.props[id]) return erro(`o objeto “${id}” não existe no mapa; objetos: ${lista(mapa.props)}.`);
        }
        break;
      case 'agua': {
        let mat;
        try { mat = materialDe(p.material); } catch { return erro(`o material “${p.material}” não existe.`); }
        if (mat.uso !== 'agua') return erro(`o material “${p.material}” não é de água (uso: ${mat.uso}); use materiais de água (ex: agua.lago, agua.pantano).`);
        if (p.deixar !== undefined) {
          if (p.acao !== 'baixar') return erro('“deixar” só vale com acao “baixar”.');
          const chao = materialDe(p.deixar);
          if (chao.id !== p.deixar) return erro(`o material “${p.deixar}” (deixar) não existe; materiais de chão: ${materiaisDo('terreno').map(x => x.id).join(', ')}.`);
          if (chao.uso === 'agua' || chao.uso === 'macico') return erro(`“deixar” deve ser um material de chão (uso: ${chao.uso}); ex: ${materiaisDo('terreno').slice(0, 4).map(x => x.id).join(', ')}.`);
        }
        break;
      }
      case 'interagir': {
        const o = mapa.props[p.id], a = mapa.openings[p.id];
        if (a) { if (a.kind !== 'door' && a.kind !== 'secret') return erro(`a abertura “${p.id}” é ${a.kind === 'window' ? 'uma janela' : 'um arco'}; só portas e portas secretas se acionam.`); }
        else if (o) { if (o.interaction?.kind !== 'switch' && o.interaction?.kind !== 'drawer') return erro(`o objeto “${p.id}” ${o.interaction ? 'é uma pista ou nota (não se aciona por momento)' : 'não é interativo'}; use interruptor ou gaveta.`); }
        else return erro(`“${p.id}” não é uma porta nem um objeto interativo do mapa; portas: ${lista(mapa.openings)}.`);
        break;
      }
      case 'letreiro':
        if (p.peca !== null && !mapa.tokens[p.peca]) return erro(`a peça “${p.peca}” não existe; peças: ${lista(mapa.tokens)}.`);
        break;
      default: break;
    }
  }
  return null;
}

const unidadeEsq = { type: 'number', minimum: 0, maximum: 1 };

const cor = (v: unknown, nome: string): string => {
  if (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v)) throw new Error(`"${nome}" deve ser uma cor "#rrggbb".`);
  return v;
};

/** Sugere os ids mais parecidos (por id ou nome, nos dois sentidos) ou, sem nenhum, lista todos. */
function sugerir(termo: string, todos: readonly { id: string; nome: string }[]): string {
  const t = termo.toLowerCase().trim();
  const parecidos = todos.filter(x => t && (x.id.toLowerCase().includes(t) || x.nome.toLowerCase().includes(t) || t.includes(x.id.toLowerCase()))).map(x => x.id);
  return parecidos.length ? `parecidos: ${parecidos.join(', ')}` : `existentes: ${todos.map(x => x.id).join(', ')}`;
}

function verificarId(rotulo: string, v: unknown, todos: readonly { id: string; nome: string }[]): string {
  if (typeof v !== 'string' || !v) throw new Error(`Falta o ${rotulo}.`);
  if (!todos.some(x => x.id === v)) throw new ErroDeConstrucao(`${rotulo} “${v}” não existe; ${sugerir(v, todos)}`);
  return v;
}

function numeroOpc(v: unknown, nome: string, min: number, max: number): number | undefined { return v === undefined ? undefined : numero(v, nome, min, max); }

/** Os comandos de `atlas_ambiente`: clima (preset, depois ajustes), acabamento (preset, depois ajustes) e, por fim, guardar o clima. */
function comandosDeAmbiente(mapa: MapaAtlas, args: Args): Comando[] {
  const comandos: Comando[] = [];
  if (args.clima !== undefined) {
    const c = objeto(args.clima, 'clima');
    if (c.preset !== undefined) {
      const id = textoOpcional(c.preset, 'clima.preset', 60) ?? '';
      if (!presetDeClima(id) && !mapa.customClimates[id]) {
        const todos = [...PRESETS_DE_CLIMA.map(p => ({ id: p.id, nome: p.nome })), ...Object.values(mapa.customClimates).map(p => ({ id: p.id, nome: p.name }))];
        throw new ErroDeConstrucao(`clima “${id}” não existe; ${sugerir(id, todos)}`);
      }
      comandos.push({ tipo: 'clima.predefinir', id });
    }
    const patch: Record<string, unknown> = {};
    if (c.horario !== undefined) {
      const h = textoOpcional(c.horario, 'clima.horario', 5) ?? '';
      try { ceuNoHorario(h); } catch { throw new Error(`"clima.horario" deve ser "HH:MM" de 00:00 a 23:59 (recebeu “${h}”).`); }
      patch.time = h;
    }
    if (c.tempo !== undefined) {
      const t = objeto(c.tempo, 'clima.tempo'), w: Record<string, number> = {};
      for (const [k, v] of Object.entries(t)) {
        if (!['rain', 'snow', 'fog', 'dust', 'embers', 'leaves', 'lightning', 'wind'].includes(k)) throw new Error(`"clima.tempo.${k}" não existe; campos: rain, snow, fog, dust, embers, leaves, lightning, wind.`);
        w[k] = k === 'wind' ? numero(v, 'clima.tempo.wind', -1, 1) : numero(v, `clima.tempo.${k}`, 0, 1);
      }
      patch.weather = w;
    }
    if (c.ambiente !== undefined) { const a = objeto(c.ambiente, 'clima.ambiente'); patch.ambient = { color: cor(a.color, 'clima.ambiente.color'), intensity: numero(a.intensity, 'clima.ambiente.intensity', 0, 1) }; }
    if (c.sol !== undefined) {
      if (c.sol === null) patch.sun = null;
      else { const s = objeto(c.sol, 'clima.sol'); patch.sun = { angle: numero(s.angle, 'clima.sol.angle', -1000, 1000), color: cor(s.color, 'clima.sol.color'), intensity: numero(s.intensity, 'clima.sol.intensity', 0, 3) }; }
    }
    if (c.redeLigada !== undefined) { if (typeof c.redeLigada !== 'boolean') throw new Error('"clima.redeLigada" deve ser true ou false.'); patch.gridPower = c.redeLigada; }
    if (c.luzInterna !== undefined) patch.interiorLight = numero(c.luzInterna, 'clima.luzInterna', 0.05, 1);
    if (Object.keys(patch).length) comandos.push({ tipo: 'clima.aplicar', patch: patch as never });
    else if (c.preset === undefined) throw new Error('"clima" está vazio: passe preset, horario, tempo, ambiente, sol, redeLigada ou luzInterna.');
  }
  if (args.acabamento !== undefined) {
    const a = objeto(args.acabamento, 'acabamento'), patch: Record<string, unknown> = {};
    let preset: string | undefined;
    if (a.preset !== undefined) {
      preset = verificarId('acabamento', a.preset, PRESETS_DE_ACABAMENTO);
      Object.assign(patch, structuredClone(presetDeAcabamento(preset)!.valores));
      if (patch.exposure === undefined) patch.exposure = undefined;
      if (patch.split === undefined) patch.split = undefined;
    }
    let ajustes = 0;
    for (const k of ['texture', 'vignette', 'grain', 'glow', 'relief', 'ao'] as const) { const v = numeroOpc(a[k], `acabamento.${k}`, 0, 1); if (v !== undefined) { patch[k] = v; ajustes++; } }
    const exp = numeroOpc(a.exposure, 'acabamento.exposure', 0, 4); if (exp !== undefined) { patch.exposure = exp; ajustes++; }
    const sat = numeroOpc(a.saturation, 'acabamento.saturation', 0, 2); if (sat !== undefined) { patch.saturation = sat; ajustes++; }
    if (a.tint !== undefined) { patch.tint = cor(a.tint, 'acabamento.tint'); ajustes++; }
    if (a.grade !== undefined) {
      const g = objeto(a.grade, 'acabamento.grade'), gr: Record<string, number> = {};
      if (g.lift !== undefined) gr.lift = numero(g.lift, 'acabamento.grade.lift', -1, 1);
      if (g.gamma !== undefined) gr.gamma = numero(g.gamma, 'acabamento.grade.gamma', 0.1, 4);
      if (g.gain !== undefined) gr.gain = numero(g.gain, 'acabamento.grade.gain', 0, 4);
      patch.grade = { ...(patch.grade as object | undefined), ...gr }; ajustes++;
    }
    if (a.edges !== undefined) {
      const ed = objeto(a.edges, 'acabamento.edges');
      if (!['none', 'clouds', 'dark', 'fog'].includes(String(ed.kind))) throw new Error('"acabamento.edges.kind" deve ser none, clouds, dark ou fog.');
      patch.edges = { kind: ed.kind, amount: numero(ed.amount, 'acabamento.edges.amount', 0, 1) }; ajustes++;
    }
    if (a.split !== undefined) {
      if (a.split === null) {
        patch.split = undefined;
      } else {
        const sp = objeto(a.split, 'acabamento.split');
        patch.split = {
          shadows: cor(sp.shadows, 'acabamento.split.shadows'),
          highlights: cor(sp.highlights, 'acabamento.split.highlights'),
          balance: sp.balance === undefined ? 0 : numero(sp.balance, 'acabamento.split.balance', -1, 1),
          amount: numero(sp.amount, 'acabamento.split.amount', 0, 1),
        };
      }
      ajustes++;
    }
    if (!preset && !ajustes) throw new Error('"acabamento" está vazio: passe preset e/ou ajustes (texture, vignette, grain, glow, relief, ao, exposure, saturation, tint, grade, edges, split).');
    patch.preset = ajustes ? 'personalizado' : preset;
    comandos.push({ tipo: 'acabamento.atualizar', patch: patch as never });
  }
  if (args.guardarClima !== undefined) {
    const g = objeto(args.guardarClima, 'guardarClima'), id = textoOpcional(g.id, 'guardarClima.id', 60) ?? '', nome = textoOpcional(g.nome, 'guardarClima.nome', 80)?.trim() ?? '';
    if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('"guardarClima.id" deve ter só letras, números, - e _.');
    if (!nome) throw new Error('Falta "guardarClima.nome".');
    if (presetDeClima(id) || mapa.customClimates[id]) throw new Error(`Já existe um clima com o id “${id}”; escolha outro.`);
    comandos.push({ tipo: 'clima.salvar', nome, id });
  }
  return comandos;
}

const limpar = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

function pontos(v: unknown, nome: string): [number, number][] {
  if (!Array.isArray(v)) throw new Error(`"${nome}" deve ser uma lista de pontos [x, y].`);
  return v.map((p, i) => {
    if (!Array.isArray(p) || p.length !== 2 || !p.every(n => typeof n === 'number' && Number.isFinite(n))) throw new Error(`"${nome}[${i}]" deve ser [x, y] em metros.`);
    return [p[0], p[1]] as [number, number];
  });
}

function lerCirculo(v: unknown, nome: string): { centro: [number, number]; raio: number; lados?: number } {
  const c = objeto(v, nome);
  const centro = pontos([c.centro], `${nome}.centro`)[0]!;
  const raio = numero(c.raio, `${nome}.raio`, 0.8, 1000);
  if (c.lados === undefined) return { centro, raio };
  if (!Number.isInteger(c.lados) || (c.lados as number) < 8 || (c.lados as number) > 48) {
    throw new Error(`"${nome}.lados" deve ser um inteiro entre 8 e 48.`);
  }
  return { centro, raio, lados: c.lados as number };
}

function retangulos(v: unknown, nome: string): [number, number, number, number][] {
  if (!Array.isArray(v) || !v.length) throw new Error(`"${nome}" deve ser uma lista com ao menos um retângulo [x0, y0, x1, y1] em células.`);
  return v.map((r, i) => {
    if (!Array.isArray(r) || r.length !== 4 || !r.every(n => Number.isInteger(n))) throw new Error(`"${nome}[${i}]" deve ser [x0, y0, x1, y1] com 4 inteiros (células do grid, fim exclusivo).`);
    return [r[0], r[1], r[2], r[3]] as [number, number, number, number];
  });
}

/** Confere a forma recebida do cliente (o esquema JSON não é garantia) e a devolve tipada. */
function validarForma(v: unknown): Forma {
  const f = objeto(v, 'forma');
  const irr = f.irregular === undefined ? {} : { irregular: numero(f.irregular, 'irregular', 0, 50) };
  if ('disco' in f) return { disco: pontos([f.disco], 'disco')[0]!, raio: numero(f.raio, 'raio', 0.01, 1000), ...irr };
  if ('poligono' in f) { const p = pontos(f.poligono, 'poligono'); if (p.length < 3) throw new Error('Um polígono precisa de ao menos 3 pontos.'); return { poligono: p, ...irr }; }
  if ('faixa' in f) { const p = pontos(f.faixa, 'faixa'); if (!p.length) throw new Error('Uma faixa precisa de ao menos 1 ponto.'); return { faixa: p, largura: numero(f.largura, 'largura', 0.01, 1000), ...irr }; }
  if ('retangulo' in f) {
    const r = f.retangulo;
    if (!Array.isArray(r) || r.length !== 4 || !r.every(n => typeof n === 'number' && Number.isFinite(n))) throw new Error('"retangulo" deve ser [x0, y0, x1, y1] em metros.');
    return { retangulo: [r[0], r[1], r[2], r[3]], ...irr };
  }
  if ('celulas' in f) {
    if (!Array.isArray(f.celulas) || !f.celulas.length) throw new Error('"celulas" deve ser uma lista de [i, j].');
    return { celulas: f.celulas.map(c => { if (!Array.isArray(c) || c.length !== 2 || !c.every(n => Number.isInteger(n))) throw new Error('Cada célula deve ser [i, j] com inteiros.'); return [c[0], c[1]] as [number, number]; }) };
  }
  throw new Error('"forma" desconhecida: use disco, poligono, faixa, retangulo ou celulas.');
}

// ---------- Remover e mover ----------
type ColecaoDeId = 'rooms' | 'walls' | 'openings' | 'props' | 'lights' | 'tokens' | 'regions' | 'presence' | 'moments';
const COLECOES_DE_ID: readonly ColecaoDeId[] = ['openings', 'walls', 'rooms', 'props', 'lights', 'tokens', 'regions', 'presence', 'moments'];
const NOME_DA_COLECAO: Record<ColecaoDeId, [string, string]> = { rooms: ['cômodo', 'cômodos'], walls: ['parede', 'paredes'], openings: ['abertura', 'aberturas'], props: ['objeto', 'objetos'], lights: ['luz', 'luzes'], tokens: ['peça', 'peças'], regions: ['região', 'regiões'], presence: ['presença', 'presenças'], moments: ['momento', 'momentos'] };

function listaDeIds(args: Args): string[] {
  const v = args.ids;
  if (!Array.isArray(v) || !v.length) throw new Error('Falta "ids": uma lista com ao menos 1 id.');
  if (v.length > 200) throw new Error(`"ids" aceita até 200 ids por chamada (recebeu ${v.length}).`);
  if (v.some(x => typeof x !== 'string' || !x)) throw new Error('"ids" deve conter só textos (ids do mapa).');
  return [...new Set(v as string[])];
}

const colecaoDoId = (mapa: MapaAtlas, id: string): ColecaoDeId | null => COLECOES_DE_ID.find(k => (mapa[k] as Record<string, unknown>)[id]) ?? null;

function resolverIds(mapa: MapaAtlas, ids: readonly string[]): { id: string; colecao: ColecaoDeId }[] {
  const faltam = ids.filter(id => !colecaoDoId(mapa, id));
  if (faltam.length) throw new Error(`Não existe no mapa aberto: ${faltam.join(', ')}. Confira os ids com atlas_mapa_ler.`);
  return ids.map(id => ({ id, colecao: colecaoDoId(mapa, id)! }));
}

/** "1 cômodo (“Sala”), 3 objetos": o que os ids são, para a resposta da ferramenta. */
function resumoDosIds(alvos: readonly { id: string; colecao: ColecaoDeId }[], mapa: MapaAtlas): string {
  const por = new Map<ColecaoDeId, string[]>();
  for (const { id, colecao } of alvos) por.set(colecao, [...(por.get(colecao) ?? []), id]);
  return [...por].map(([k, lista]) => {
    const [um, varios] = NOME_DA_COLECAO[k];
    const nomes = lista.map(id => { const o = (mapa[k] as Record<string, { name?: string; nome?: string }>)[id]; return o?.name ?? o?.nome; }).filter(Boolean).slice(0, 3);
    return `${lista.length} ${lista.length === 1 ? um : varios}${nomes.length ? ` (${nomes.map(n => `“${n}”`).join(', ')})` : ''}`;
  }).join(', ');
}

function removerIds(mapa: MapaAtlas, ids: readonly string[]): Geracao {
  const alvos = resolverIds(mapa, ids);
  const salas = new Set(alvos.filter(a => a.colecao === 'rooms').map(a => a.id));
  const comandos: Comando[] = [];
  for (const { id, colecao } of alvos) {
    if (colecao === 'openings') comandos.push({ tipo: 'abertura.remover', id });
  }
  for (const { id, colecao } of alvos) {
    if (colecao !== 'walls') continue;
    const p = mapa.walls[id]!;
    // As paredes de um cômodo somem junto com ele.
    if (p.source && 'roomId' in p.source && salas.has(p.source.roomId)) continue;
    comandos.push({ tipo: 'parede.remover', id });
  }
  for (const { id, colecao } of alvos) if (colecao === 'rooms') comandos.push({ tipo: 'comodo.remover', id });
  for (const { id, colecao } of alvos) {
    if (colecao === 'moments') comandos.push({ tipo: 'momento.remover', id });
    else if (colecao === 'props' || colecao === 'lights' || colecao === 'tokens' || colecao === 'regions' || colecao === 'presence') comandos.push({ tipo: 'item.remover', colecao, id });
  }
  return { comandos, ids: [], resumo: `Removido: ${resumoDosIds(alvos, mapa)}` };
}

function moverIds(mapa: MapaAtlas, ids: readonly string[], delta: [number, number]): Geracao {
  const alvos = resolverIds(mapa, ids);
  const naoMove = alvos.filter(a => a.colecao !== 'props' && a.colecao !== 'lights' && a.colecao !== 'tokens' && a.colecao !== 'regions');
  if (naoMove.length) throw new Error(`Não dá para mover ${naoMove.map(a => `${a.id} (${NOME_DA_COLECAO[a.colecao][0]})`).join(', ')}: só objetos, luzes, peças e regiões se movem. Cômodos, paredes e aberturas: apague e recrie.`);
  const movem = alvos.map(a => ({ colecao: a.colecao as 'props' | 'lights' | 'tokens' | 'regions', id: a.id }));
  return { comandos: [{ tipo: 'selecao.mover', alvos: movem, delta }], ids: [], afetados: ids, resumo: `Movido: ${resumoDosIds(alvos, mapa)} em [${delta[0]}, ${delta[1]}] m` };
}
