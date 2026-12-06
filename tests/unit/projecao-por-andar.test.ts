import assert from 'node:assert/strict';
import { test } from 'node:test';
import { andarDoDocumento, mapaDoAndar } from '../../src/domain/andares.ts';
import { novaPeca, novoObjeto } from '../../src/domain/fabrica.ts';
import { celulasVisiveis, poligonosDeVisao, RES_NEVOA } from '../../src/domain/nevoa.ts';
import { projetarParaRemoto } from '../../src/domain/projecao-remota.ts';
import { pontoNoPoligono } from '../../src/domain/regioes.ts';
import { segmentosParaFonte, oclusoresDeObjetos } from '../../src/domain/visibilidade.ts';
import { Kit } from '../../scripts/exemplos/kit.ts';

function cena() {
  const k = new Kit({ id: 'porao', nome: 'Porão', largura: 30, altura: 20, celula: 1 });
  k.andar('baixo', { nome: 'Embaixo', ordem: -1 }); k.comodo([2, 2, 26, 18], 'templo', { telhado: null }); k.andar(null);
  const m = k.construir();
  m.tokens.t = novaPeca([6, 10], 'Ana', { id: 't', player: true, levelId: 'baixo', vision: { radius: 12, dark: true } });
  m.props.pilar = novoObjeto([12, 10], { id: 'pilar', levelId: 'baixo', scale: 1.4, blocks: { move: true, sight: true }, source: { kind: 'recipe', recipe: 'pilar-de-tumba', seed: 1, params: {} } });
  m.props.longe = novoObjeto([24, 17], { id: 'longe', levelId: 'baixo', scale: 1, blocks: { move: true, sight: true }, source: { kind: 'recipe', recipe: 'pilar-de-tumba', seed: 1, params: {} } });
  m.session.explored = { res: RES_NEVOA, cells: [] };
  m.session.exploredLevels = { baixo: { res: RES_NEVOA, cells: celulasVisiveis(mapaDoAndar(m, 'baixo', true), RES_NEVOA) } };
  return m;
}
const ve = (m: ReturnType<typeof cena>, p: [number, number]) => poligonosDeVisao(mapaDoAndar(m, 'baixo', true)).some(pts => pontoNoPoligono(p, Array.from({ length: pts.length / 2 }, (_, i): [number, number] => [pts[i * 2]!, pts[i * 2 + 1]!])));

test('o recorte de um andar abaixo leva as salas, e recortá-lo de novo como térreo o apagaria (o projetor usa como está)', () => {
  const d = projetarParaRemoto(cena(), 'baixo');
  assert.equal(Object.keys(d.rooms).length, 1); assert.equal(andarDoDocumento(d), 'baixo');
  assert.equal(Object.keys(mapaDoAndar(d, null, true).rooms).length, 0);
  assert.ok(d.session.explored!.cells.length > 0);
});
test('o projetor usa o documento recortado, no andar dele', async () => {
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../../src/ui/Projetor.tsx', import.meta.url), 'utf8'), /documentoRecortado: true, andarAtivo:/);
});
test('quem bloqueia a visão é visto, e tapa o que está atrás', () => {
  const m = cena();
  assert.equal(ve(m, [12, 10]), true, 'o próprio pilar');
  assert.equal(ve(m, [16, 10]), false, 'atrás do pilar');
  assert.equal(ve(m, [12, 14]), true, 'do lado do pilar');
});
test('o obstáculo à vista vai para o jogador; o que está longe, não', () => {
  const d = projetarParaRemoto(cena(), 'baixo');
  assert.ok(d.props.pilar); assert.equal(d.props.longe, undefined);
});
test('a luz continua parando na face da frente do objeto', () => {
  const m = cena(), objs = oclusoresDeObjetos({ props: { pilar: m.props.pilar! } }, { levelId: 'baixo' });
  const luz = segmentosParaFonte([6, 10], [], objs), visao = segmentosParaFonte([6, 10], [], objs, [], { faceDeTras: true });
  assert.ok(visao.length > 0 && visao.length < luz.length);
});
