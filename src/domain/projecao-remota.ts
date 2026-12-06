import { codificar, decodificar, type Faixa } from './celulas.ts';
import { edificiosDe } from './edificios.ts';
import { projetarParaJogadores } from './projecao.ts';
import type { MapaAtlas, Objeto, Parede, Ponto } from './mapa.ts';
import { poligonoDoObjeto } from './visibilidade.ts';
import { celulasVisiveis, comodosConhecidos, edificioTocadoPorPoligonos, poligonosDeVisao, RES_NEVOA, type FiltroDeVisao } from './nevoa.ts';
import { podar } from './iniciativa.ts';

/**
 * A projeção remota (R5b): o que sai do computador do mestre para os navegadores dos jogadores. Parte de `projetarParaJogadores`
 * e corta tudo o que está fora de `explorado ∪ visível`, com 1 célula de folga (a "área"). Nada do que está fora da área
 * pode ser lido nas ferramentas do navegador. Sem névoa (`session.explored === null`), sai igual à projeção local.
 *
 * Campo a campo de `MapaAtlas`:
 * - `schema`, `version`, `id`, `revision`, `createdAt`, `updatedAt`: ficam (identificação, sem conteúdo do mapa).
 * - `name`: vira "Mapa". `groundLevelName` (se existe): vira "Mapa". `levels`: ficam as ids e a ordem; os nomes viram "Andar 1, 2…".
 * - `campanhaId`, `notes`, `comodosExtra`, `audioCue`, `climateAudio`, `customClimates`, `moments`: já saem vazios da projeção local.
 * - `grid`, `style`, `climate`, `finish`, `memory`: ficam (só estilo, sem posições; `memory` é cor de papel e tinta).
 * - `bounds`: fica (o tamanho do mapa, necessário para desenhar; não diz o que há dentro).
 * - `backdrop`: fica a cor e o material; o `title` (texto e posição) é cortado (`null`).
 * - `terrain.layers[].cells` e `terrain.relief.patamares[].cells`: recortados por faixa para a área. `base` fica; `submerged` já sai cortado.
 * - `presence`: as células de cada presença recortadas para a área; sem célula dentro, some.
 * - `rooms`: só as células dentro da área; sem nenhuma, o cômodo some. Exceção: quando um edifício (`edificiosDe`) tem telhado
 *   (`roof.material !== null`) e é conhecido ou tocado pela área/visão, as `cells` (e `outline`) estruturais dos cômodos desse
 *   edifício são preservadas inteiras para que o telhado e a máscara de névoa renderizem idênticos ao desktop. `name` vira "Cômodo"
 *   (`validarMapa` recusa nome vazio) e `function` vira `null` se o cômodo não está em `session.revealed`.
 *   Para cômodos sem telhado (ou fora de edifício conhecido), o `outline` só fica se o cômodo ficou inteiro; senão sai e valem as células.
 * - `walls`: cada trecho contínuo da parede dentro da área vira uma parede própria; sem trecho, some. O trecho maior mantém o id
 *   original e os outros levam `<id>_2`, `<id>_3`… (pulando ids já usados). `source.roomId` de cômodo que sumiu vira `null`.
 * - `openings`: vão para o trecho que as contém (`wallId` e `at` refeitos); as que não caem em nenhum trecho saem.
 * - `props`: só os que têm a posição dentro da área (ou, se bloqueiam a visão, algum ponto do contorno: o centro deles nunca é visto); `interaction.note`, `noteTitle`, `toPosition` e `toLevel` saem (texto e destino).
 *   Um objeto de parede vai para o trecho que o contém (`wall.wallId` e `wall.at` refeitos) e sai se não cair em nenhum.
 * - `lights`: só as que têm a posição dentro da área.
 * - `regions`: todas saem (a projeção local já as deixa sem `payload` e `refs`; polígono fora da área não vai, e não há uso visual).
 * - `tokens`: os da projeção local (jogadores e o que está à vista); `refs` das peças que não são de jogador saem.
 * - `session.explored`: o explorado de verdade (já é o que os jogadores conhecem); `exploredLevels` sai; `event` vira `null`;
 *   `revealed` e `initiative` só com o que ficou; `roofs` fica.
 */
export function projetarParaRemoto(m: MapaAtlas, andar: string | null = null, filtro?: FiltroDeVisao | null): MapaAtlas {
  const filtroFoco = filtro?.tipo === 'foco' ? filtro : undefined;
  const p = projetarParaJogadores(m, andar, filtroFoco);
  if (p.session.explored === null) return p;

  p.name = 'Mapa';
  if (p.groundLevelName !== undefined) p.groundLevelName = 'Mapa';
  if (p.levels) {
    const ordenados = Object.values(p.levels).sort((a, b) => a.order - b.order);
    p.levels = Object.fromEntries(ordenados.map((a, i) => [a.id, { ...a, name: `Andar ${i + 1}` }]));
  }
  p.backdrop = { ...p.backdrop, title: null };

  const revelados = new Set(p.session.revealed);
  const area = areaConhecida(p, filtroFoco);

  // Terreno e presenças.
  const t = p.terrain.resolution;
  for (const [id, c] of Object.entries(p.terrain.layers)) {
    c.cells = area.recortar(c.cells, t);
    if (!c.cells.length) delete p.terrain.layers[id];
  }
  if (p.terrain.relief) {
    for (const [id, pat] of Object.entries(p.terrain.relief.patamares)) {
      pat.cells = area.recortar(pat.cells, t);
      if (!pat.cells.length) delete p.terrain.relief.patamares[id];
    }
  }
  for (const [id, x] of Object.entries(p.presence)) {
    x.cells = area.recortar(x.cells, t);
    if (!x.cells.length) delete p.presence[id];
  }

  // Cômodos.
  // Edifícios com telhado conhecido/tocado mantêm suas `cells` (e `outline`) estruturais intactas
  // para o telhado e o contorno externo renderizarem inteiros e idênticos ao desktop.
  const g = p.grid.size, [ox, oy] = p.grid.offset;
  const conhecidos = comodosConhecidos(p, filtroFoco);
  const poligonos = poligonosDeVisao(p, filtroFoco);
  const salaNaArea = (cells: readonly Faixa[]): boolean =>
    decodificar(cells).some(([cx, cy]) => area.ponto(ox + (cx + 0.5) * g, oy + (cy + 0.5) * g));
  const salasDeEdificioConhecido = new Set<string>();
  for (const ed of edificiosDe(p)) {
    if (
      ed.salas.some(id => conhecidos.has(id) || salaNaArea(p.rooms[id]!.cells)) ||
      edificioTocadoPorPoligonos(p, ed, poligonos)
    ) {
      for (const id of ed.salas) salasDeEdificioConhecido.add(id);
    }
  }
  for (const [id, r] of Object.entries(p.rooms)) {
    if (salasDeEdificioConhecido.has(id)) {
      if (!revelados.has(id)) { r.name = NOME_DO_COMODO_OCULTO; r.function = null; }
      continue;
    }
    const todas = decodificar(r.cells);
    const dentro = todas.filter(([cx, cy]) => area.ponto(ox + (cx + 0.5) * g, oy + (cy + 0.5) * g));
    if (!dentro.length) { delete p.rooms[id]; continue; }
    if (dentro.length < todas.length) { r.cells = codificar(dentro); delete r.outline; }
    if (!revelados.has(id)) { r.name = NOME_DO_COMODO_OCULTO; r.function = null; }
  }

  // Paredes (um trecho contínuo dentro da área vira uma parede), aberturas e objetos de parede.
  const trechosDe = new Map<string, { id: string; s0: number; s1: number; comprimento: number }[]>();
  const usados = new Set(Object.keys(p.walls));
  for (const [id, w] of Object.entries(p.walls)) {
    const trechos = aparar(w, area);
    delete p.walls[id];
    if (!trechos.length) continue;
    let maior = 0;
    trechos.forEach((tr, i) => { if (tr.s1 - tr.s0 > trechos[maior]!.s1 - trechos[maior]!.s0) maior = i; });
    let n = 1;
    const lista = trechos.map((tr, i) => {
      let novoId = id;
      if (i !== maior) {
        do {
          n++;
          const sufixo = `${SEPARADOR_DE_TRECHO}${n}`;
          novoId = `${id.slice(0, 64 - sufixo.length)}${sufixo}`;
        } while (usados.has(novoId));
        usados.add(novoId);
      }
      const parte: Parede = { ...w, id: novoId, path: tr.path };
      if (
        w.source &&
        (('roomId' in w.source && !p.rooms[w.source.roomId]) ||
          ('terrainLayerId' in w.source && !p.terrain.layers[w.source.terrainLayerId]))
      ) {
        parte.source = null;
      }
      p.walls[novoId] = parte;
      return { id: novoId, s0: tr.s0, s1: tr.s1, comprimento: tr.comprimento };
    });
    trechosDe.set(id, lista);
  }
  /** O trecho que contém `at` (fração da parede original) e o `at` refeito para ele. */
  const refazer = (wallId: string, at: number): { wallId: string; at: number } | null => {
    for (const tr of trechosDe.get(wallId) ?? []) {
      const novo = (at * tr.comprimento - tr.s0) / (tr.s1 - tr.s0);
      if (novo >= 0 && novo <= 1) return { wallId: tr.id, at: novo };
    }
    return null;
  };
  for (const [id, a] of Object.entries(p.openings)) {
    const novo = refazer(a.wallId, a.at);
    if (!novo) delete p.openings[id]; else { a.wallId = novo.wallId; a.at = novo.at; }
  }

  // Objetos e luzes.
  for (const [id, o] of Object.entries(p.props)) {
    if (!area.ponto(o.position[0], o.position[1]) && !obstaculoAVista(o, area)) { delete p.props[id]; continue; }
    if (o.wall) {
      const novo = refazer(o.wall.wallId, o.wall.at);
      if (!novo) { delete p.props[id]; continue; }
      o.wall.wallId = novo.wallId; o.wall.at = novo.at;
    }
    if (o.roomId && !p.rooms[o.roomId]) o.roomId = null;
    if (o.interaction) {
      if (o.interaction.kind === 'stairs') {
        o.interaction = null;
      } else {
        delete o.interaction.note; delete o.interaction.noteTitle;
        delete o.interaction.toPosition; delete o.interaction.toLevel;
        delete o.interaction.toMapId; delete o.interaction.toTargetId;
      }
    }
  }
  for (const [id, l] of Object.entries(p.lights)) if (!area.ponto(l.position[0], l.position[1])) delete p.lights[id];
  for (const l of Object.values(p.lights)) if (l.ownerId && !p.props[l.ownerId] && !p.tokens[l.ownerId]) l.ownerId = null;
  for (const t of Object.values(p.tokens)) if (t.lightId && !p.lights[t.lightId]) t.lightId = null;
  for (const o of Object.values(p.props)) {
    if (o.interaction?.targets.length) o.interaction.targets = o.interaction.targets.filter(lid => !!p.lights[lid]);
  }

  p.regions = {};
  for (const tk of Object.values(p.tokens)) if (!tk.player) tk.refs = [];

  p.session.event = null;
  p.session.initiative = podar(p.session.initiative, id => !!p.tokens[id]);
  const existe = (id: string) => ['rooms', 'walls', 'openings', 'props', 'lights', 'presence', 'tokens'].some(c => (p as unknown as Record<string, Record<string, unknown>>)[c]![id]);
  p.session.revealed = p.session.revealed.filter(existe);
  return p;
}

/**
 * Um obstáculo que bloqueia a visão (sarcófago, pilar, estátua) tapa a si mesmo: o centro dele nunca é visto. Quem vê a borda, vê o obstáculo:
 * basta um ponto do contorno (a cada meio metro) na área conhecida.
 */
function obstaculoAVista(o: Objeto, area: Area): boolean {
  if (o.elevation !== 'floor' || !o.blocks.sight) return false;
  const pts = poligonoDoObjeto(o);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5));
    for (let k = 0; k < n; k++) if (area.ponto(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)) return true;
  }
  return false;
}

/** O nome neutro do cômodo ainda não revelado. */
export const NOME_DO_COMODO_OCULTO = 'Cômodo';

/** Separador do id dos trechos extras de uma parede (`<id>_2`). O `~` não passa em `IDENT` (`[A-Za-z0-9_-]`). */
const SEPARADOR_DE_TRECHO = '_';

interface Area {
  /** O ponto (em metros) está na área? */
  ponto(x: number, y: number): boolean;
  /** Recorta faixas de células de lado `t` metros para a área. */
  recortar(faixas: readonly Faixa[], t: number): Faixa[];
}

/** `explorado ∪ visível` mais 1 célula de folga, em células de `RES_NEVOA`. */
function areaConhecida(p: MapaAtlas, filtro?: FiltroDeVisao | null): Area {
  const res = p.session.explored?.res ?? RES_NEVOA;
  const base = [...(p.session.explored?.cells ?? []), ...celulasVisiveis(p, res, filtro)];
  const colunasPorLinha = new Map<number, Set<number>>();
  for (const [y, x0, n] of base) for (let j = y - 1; j <= y + 1; j++) {
    let l = colunasPorLinha.get(j); if (!l) colunasPorLinha.set(j, l = new Set());
    for (let i = x0 - 1; i <= x0 + n; i++) l.add(i);
  }
  const linhas = new Map<number, [number, number][]>();
  for (const [j, cols] of colunasPorLinha) {
    const ordem = [...cols].sort((a, b) => a - b), ints: [number, number][] = [];
    for (const i of ordem) { const u = ints.at(-1); if (u && u[1] === i) u[1] = i + 1; else ints.push([i, i + 1]); }
    linhas.set(j, ints);
  }
  return {
    ponto: (x, y) => colunasPorLinha.get(Math.floor(y / res))?.has(Math.floor(x / res)) ?? false,
    recortar(faixas, t) {
      const saida: Faixa[] = [];
      for (const [y, x0, n] of faixas) {
        const ints = linhas.get(Math.floor(((y + 0.5) * t) / res));
        if (!ints) continue;
        for (const [a, b] of ints) {
          const i0 = Math.max(x0, Math.ceil((a * res) / t - 0.5)), i1 = Math.min(x0 + n, Math.ceil((b * res) / t - 0.5));
          if (i1 > i0) saida.push([y, i0, i1 - i0]);
        }
      }
      return saida;
    },
  };
}

/** Cada trecho contínuo da parede dentro da área (amostras a cada meia célula), em ordem ao longo da parede. */
function aparar(w: Parede, area: Area): { path: Ponto[]; s0: number; s1: number; comprimento: number }[] {
  const pts = w.path;
  if (pts.length < 2) return pts.length === 1 && area.ponto(pts[0]![0], pts[0]![1]) ? [{ path: pts.map(q => [...q] as Ponto), s0: 0, s1: 1e-9, comprimento: 1e-9 }] : [];
  const acum = [0];
  for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
  const L = acum[acum.length - 1]!;
  if (L === 0) return [];
  const em = (s: number): Ponto => {
    let i = 1; while (i < pts.length - 1 && acum[i]! < s) i++;
    const d = acum[i]! - acum[i - 1]!, f = d === 0 ? 0 : (s - acum[i - 1]!) / d;
    return [pts[i - 1]![0] + (pts[i]![0] - pts[i - 1]![0]) * f, pts[i - 1]![1] + (pts[i]![1] - pts[i - 1]![1]) * f];
  };
  const passo = RES_NEVOA / 2, n = Math.max(1, Math.ceil(L / passo));
  const ss: number[] = []; for (let k = 0; k <= n; k++) ss.push(Math.min(L, k * passo));
  const saida: { path: Ponto[]; s0: number; s1: number; comprimento: number }[] = [];
  const fechar = (k0: number, k1: number) => {
    const s0 = ss[k0]!, s1 = ss[k1]!;
    if (s1 <= s0) return;
    const path: Ponto[] = [em(s0)];
    for (let i = 1; i < pts.length - 1; i++) if (acum[i]! > s0 && acum[i]! < s1) path.push([pts[i]![0], pts[i]![1]]);
    path.push(em(s1));
    saida.push({ path, s0, s1, comprimento: L });
  };
  let ini = -1;
  for (let k = 0; k <= ss.length; k++) {
    const dentro = k < ss.length && (() => { const q = em(ss[k]!); return area.ponto(q[0], q[1]); })();
    if (dentro && ini < 0) ini = k;
    if (!dentro && ini >= 0) { fechar(ini, k - 1); ini = -1; }
  }
  return saida;
}

/**
 * Ids das peças de jogador cujas `refs` apontam para alguma ficha em `fichas` (`ficha/ficha/<id>`).
 * Usado pelo projetor remoto (R14) para destacar e liberar a peça própria do jogador.
 */
export function pecasDoJogador(doc: Pick<MapaAtlas, 'tokens'> | null | undefined, fichas: readonly string[]): Set<string> {
  const ids = new Set<string>();
  if (!doc || fichas.length === 0) return ids;
  const alvo = new Set(fichas);
  for (const t of Object.values(doc.tokens)) {
    if (!t.player) continue;
    if (t.refs.some(r => r.app === 'ficha' && r.tipo === 'ficha' && alvo.has(r.id))) {
      ids.add(t.id);
    }
  }
  return ids;
}
