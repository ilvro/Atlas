import { comodoEm, indiceDeCelulas } from './geometria.ts';
import type { MapaAtlas, Objeto } from './mapa.ts';

export const ROTULO_DA_INTERACAO: Record<NonNullable<Objeto['interaction']>['kind'], string> = { switch: 'Interruptor', drawer: 'Gaveta', clue: 'Pista', note: 'Nota', stairs: 'Escada' };

/** Receitas de baús e cofres que possuem estado visual `aberto` (0/1) e podem ser abertos diretamente na sessão. */
export const RECEITAS_ABRIVEIS: ReadonlySet<string> = new Set(['bau', 'bau-pintado', 'bau-de-tesouro', 'cofre']);

/** A receita do objeto tem estado visual `aberto` (0 fechado, 1 aberto)? */
export function receitaSuportaAberto(o: Pick<Objeto, 'source'>): boolean {
  return o.source.kind === 'recipe' && RECEITAS_ABRIVEIS.has(o.source.recipe);
}

/** O objeto está visualmente/logicamente aberto agora? */
export function objetoAberto(o: Pick<Objeto, 'source' | 'interaction'>): boolean {
  if (o.interaction?.kind === 'drawer') return o.interaction.on;
  if (receitaSuportaAberto(o) && o.source.kind === 'recipe') {
    return Math.round(Number(o.source.params.aberto ?? 0)) === 1;
  }
  return false;
}

/** O jogador remoto (ou clique direto na sessão) pode acionar este objeto (gaveta/baú, interruptor ou receita abrível)? */
export function ehObjetoInteragivelRemoto(o: Pick<Objeto, 'source' | 'interaction'>): boolean {
  if (o.interaction) return o.interaction.kind === 'drawer' || o.interaction.kind === 'switch';
  return receitaSuportaAberto(o);
}

/** O cômodo onde o objeto está (o que ele guarda, ou o que a posição dele cai). */
const comodoDo = (m: MapaAtlas, o: Objeto): string | null =>
  o.roomId ?? comodoEm(m, o.position, indiceDeCelulas(m, o.levelId ?? null));

/** As luzes de rede (`power: 'grid'`) dentro de um cômodo. */
export function luzesDeRedeDoComodo(
  m: MapaAtlas,
  comodo: string | null,
  nivel: string | null = comodo ? (m.rooms[comodo]?.levelId ?? null) : null,
): string[] {
  if (!comodo) return [];
  const indice = indiceDeCelulas(m, nivel);
  return Object.values(m.lights)
    .filter(l => (l.levelId ?? null) === nivel && l.power === 'grid' && comodoEm(m, l.position, indice) === comodo)
    .map(l => l.id);
}

/** O que um interruptor liga e desliga: as luzes escolhidas ou, sem escolha, as de rede do cômodo dele (nunca as de fogo). */
export function alvosDoInterruptor(m: MapaAtlas, o: Objeto): string[] {
  const escolhidas = o.interaction?.targets.filter(id => m.lights[id]) ?? [];
  return escolhidas.length ? escolhidas : luzesDeRedeDoComodo(m, comodoDo(m, o), o.levelId ?? null);
}

/** O que o objeto interativo é agora, em palavras ("Apagar as luzes", "Abrir a gaveta"). */
export function acaoDoInterativo(o: Objeto): string {
  const i = o.interaction; if (!i) return '';
  if (i.kind === 'note') return 'Ler nota';
  if (i.kind === 'stairs') return 'Escada entre andares';
  return i.kind === 'switch' ? (i.on ? 'Apagar as luzes' : 'Acender as luzes') : i.kind === 'drawer' ? (i.on ? 'Fechar a gaveta' : 'Abrir a gaveta') : 'Inspecionar a pista';
}
