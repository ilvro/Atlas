import { chaveDaRef, type Ref } from '#mesa';
import type { MapaAtlas, Peca } from './mapa.ts';

/** PV, PD e fontes de luz de uma ficha, como a Ficha os publica em `ficha.recursos`. Vivem na memória da sessão: o documento do mapa só guarda o `Ref`. */
export interface Recursos { pv: number; pvMax: number; pd: number; pdMax: number; luzes?: readonly string[] }

const PRESETS_LUZ_PADRAO: readonly string[] = ['lanterna', 'lamparina', 'tocha', 'vela'];

/** Fontes de luz disponíveis para uma peça na sessão (estritamente do inventário da ficha quando informada, ou padrão sem ficha) e estado atual da luz portada. */
export function luzesDisponiveisParaPeca(
  m: Pick<MapaAtlas, 'lights'>,
  t: Pick<Peca, 'lightId' | 'refs'>,
  recursos: Recursos | null,
): { presets: string[]; ativa: boolean; presetAtivo: string | null } {
  const luz = t.lightId ? m.lights[t.lightId] : undefined;
  const ativa = Boolean(luz?.on);
  const presetAtivo = luz?.preset ?? null;
  const temListaDaFicha = recursos?.luzes !== undefined;
  const base = temListaDaFicha ? [...recursos.luzes!] : [...PRESETS_LUZ_PADRAO];
  const presets: string[] = [];
  if (presetAtivo && (ativa || !temListaDaFicha || base.includes(presetAtivo))) presets.push(presetAtivo);
  for (const id of base) {
    if (!presets.includes(id)) presets.push(id);
  }
  return { presets, ativa, presetAtivo };
}

/** Extrai o sufixo numérico final do nome de um token (ex.: "Esqueleto 2" → "2", "Zumbi" → null). */
export function extrairNumeroDoToken(nome: string): string | null {
  const m = nome.trim().match(/(?:^|\s|#)(\d+)$/);
  return m && m[1] ? m[1] : null;
}

/**
 * Calcula o próximo nome numerado para uma nova instância de ameaça no mapa.
 * Se já houver outra peça com a mesma ficha de ameaça, numera como `<nomeBase> 2`, `<nomeBase> 3`...
 */
export function proximoNomeDeAmeaca(
  nomeBase: string,
  pecasExistentes: readonly Pick<Peca, 'name' | 'refs'>[],
  refFicha: Ref
): { nome: string; numero: number | null } {
  const chave = chaveDaRef(refFicha);
  const iguais = pecasExistentes.filter(p => p.refs.some(r => chaveDaRef(r) === chave));
  if (iguais.length === 0) {
    return { nome: nomeBase, numero: null };
  }
  const numeros = iguais
    .map(p => {
      const numStr = extrairNumeroDoToken(p.name);
      return numStr ? parseInt(numStr, 10) : null;
    })
    .filter((n): n is number => n !== null && Number.isFinite(n));

  const proximo = numeros.length > 0 ? Math.max(...numeros, iguais.length) + 1 : iguais.length + 1;
  return { nome: `${nomeBase} ${proximo}`, numero: proximo };
}

/** O Ref da ficha de uma peça (a primeira referência do aplicativo `ficha`), ou `null` se a peça não é de uma ficha. */
export const refDaFicha = (refs: readonly Ref[]): Ref | null => refs.find(r => r.app === 'ficha' && r.tipo === 'ficha') ?? null;

/** Fração cheia (0 a 1) de um recurso; máximo zero ou ausente vale zero. */
export const fracao = (valor: number, maximo: number): number => (maximo > 0 ? Math.min(1, Math.max(0, valor / maximo)) : 0);

/** PV em 25% ou menos (e há máximo): a peça aparece "ferida" na tela, sem tocar no documento. */
export const emEstadoCritico = (r: Pick<Recursos, 'pv' | 'pvMax'>): boolean => r.pvMax > 0 && r.pv / r.pvMax <= 0.25;

/** Quantos dos `n` pips ficam cheios: o que sobrou, arredondado para cima (qualquer vida restante acende um pip). */
export const pipsCheios = (valor: number, maximo: number, n = 10): number => (valor <= 0 || maximo <= 0 ? 0 : Math.max(1, Math.ceil(fracao(valor, maximo) * n - 1e-9)));

/** Destaque só de cor para a rolagem (o dado sem o modificador: 19 ou mais é alto, 2 ou menos é baixo). Não decide sucesso nem falha: o Atlas não conhece a regra do sistema. */
export type TomDaRolagem = 'alto' | 'baixo' | 'normal';
export function tomDaRolagem(total: number, modificador = 0): TomDaRolagem {
  const bruto = total - modificador;
  return bruto >= 19 ? 'alto' : bruto <= 2 ? 'baixo' : 'normal';
}

/** Esta ficha tem PD? Uma ameaça (monstro) só tem PV: a Ficha manda PD zero. */
export const temPd = (r: Pick<Recursos, 'pdMax'>): boolean => r.pdMax > 0;

/** O texto dos recursos: `PV 8/10 · PD 3/6`, ou só `PV 45/45` para quem não tem PD. */
export const textoDeRecursos = (r: Recursos): string => `PV ${r.pv}/${r.pvMax}${temPd(r) ? ` · PD ${r.pd}/${r.pdMax}` : ''}`;

/**
 * Os recursos que vão ao projetor: só das peças de jogador, e só se o mestre quer mostrá-los. Os de um inimigo nunca saem: a vida de um monstro
 * é segredo do mestre, mesmo com "Mostrar PV no projetor" ligado.
 */
export function recursosParaOProjetor(pecas: Readonly<Record<string, Pick<Peca, 'id' | 'player' | 'refs'>>>, recursosDa: (p: Pick<Peca, 'refs'>) => Recursos | null, mostrar: boolean): Record<string, Recursos> {
  const por: Record<string, Recursos> = {};
  if (!mostrar) return por;
  for (const t of Object.values(pecas)) { if (!t.player) continue; const r = recursosDa(t); if (r) por[t.id] = r; }
  return por;
}

/**
 * Interpreta um ajuste de recurso digitado (ex.: "+5", "-8", "24").
 * Valores começando com "+" ou "-" são deltas; números puros são absolutos.
 */
export function interpretarAjusteDeRecurso(entrada: string): { delta?: number; absoluto?: number } | null {
  const limpo = entrada.trim();
  if (!limpo) return null;
  const ehDelta = limpo.startsWith('+') || limpo.startsWith('-');
  const n = Number(limpo);
  if (!Number.isFinite(n)) return null;
  return ehDelta ? { delta: Math.round(n) } : { absoluto: Math.max(0, Math.round(n)) };
}
