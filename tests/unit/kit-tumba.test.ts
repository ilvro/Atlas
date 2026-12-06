import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validarMapa } from '../../src/domain/validacao.ts';
import { ACERVO } from '../../src/procedural/acervo.ts';
import { descreverReceita, receitaDe } from '../../src/procedural/receitas/index.ts';
import { RECEITAS_DA_TUMBA } from '../../src/procedural/receitas/tumba.ts';
import { RECEITAS_DOS_RASTROS } from '../../src/procedural/receitas/tumba-rastros.ts';
import { RECEITAS_DOS_SARCOFAGOS } from '../../src/procedural/receitas/tumba-sarcofagos.ts';
import { aplicarComando } from '../../src/state/comandos.ts';
import { objetoDinamicoDeVisao } from '../../src/domain/nevoa.ts';
import { Kit } from '../../scripts/exemplos/kit.ts';

test('tumba: toda receita está no acervo, tem família e é determinística', () => {
  for (const r of [...RECEITAS_DA_TUMBA, ...RECEITAS_DOS_RASTROS, ...RECEITAS_DOS_SARCOFAGOS]) {
    assert.ok(ACERVO.item(r.id), r.id); assert.ok(ACERVO.familiaDoItem(r.id), r.id);
    assert.deepEqual(descreverReceita(r.id, { seed: 7, params: {} }), descreverReceita(r.id, { seed: 7, params: {} }), r.id);
  }
});
test('tumba: a inscrição usa o texto pedido, sem acento nem símbolo, e o texto vazio cai no padrão', () => {
  const d = (texto: unknown) => descreverReceita('inscricao-no-chao', { seed: 3, params: { texto } });
  assert.deepEqual(d('são João!'), d('SAO JOAO'));
  assert.notDeepEqual(d('LUZ'), d('SOMBRA'));
  assert.deepEqual(d(''), d(undefined)); assert.deepEqual(d(42), d('123'));
});
test('tumba: velas apagadas não trazem luz', () => {
  assert.equal(receitaDe('velas-de-chao')!.luz!({ acesa: 0 }), null);
  assert.ok(receitaDe('velas-de-chao')!.luz!({}));
});
test('kit: andar leva cômodos, portas, objetos, luzes e regiões para o andar atual, e o contorno livre dá as células', () => {
  const k = new Kit({ id: 'dois-andares', nome: 'Dois andares', largura: 20, altura: 20, celula: 1 });
  const s0 = k.comodo([2, 2, 8, 8], 'templo', { telhado: null });
  k.andar('baixo', { nome: 'Embaixo', ordem: -1 });
  const s1 = k.comodo([2, 2, 8, 8], 'templo', { telhado: null }), p = k.porta([2, 5], 'door', { width: 2 }, true), o = k.objeto('anfora', [5, 5]), l = k.luz('vela', [5, 5]), r = k.regiao([[2, 2], [8, 2], [8, 8]], 'reveal');
  const livre = k.comodo([0, 0, 1, 1], 'templo', { telhado: null, contorno: [[10, 10], [16, 11], [15, 16], [10, 15]] });
  const t = k.objeto('tocha-de-tumba', [5, 2.2]);
  k.andar(null);
  const m = k.construir(); validarMapa(m);
  assert.equal(m.rooms[s0]!.levelId, null); assert.equal(m.rooms[s1]!.levelId, 'baixo');
  assert.equal(m.walls[m.openings[p]!.wallId]!.levelId, 'baixo');
  assert.equal(m.walls[m.props[t]!.wall!.wallId]!.levelId, 'baixo');
  for (const e of [m.props[o]!, m.props[t]!, m.lights[l]!, m.regions[r]!]) assert.equal(e.levelId, 'baixo');
  assert.equal(m.props[o]!.roomId, s1);
  assert.ok(m.rooms[livre]!.outline!.length === 4 && m.rooms[livre]!.cells.length > 0);
  assert.throws(() => k.andar('nenhum'), /andar desconhecido/);
});
test('tumba: o entalhe usa o polígono pedido (milésimos) e o inválido cai no padrão', () => {
  const d = (entalhe: unknown) => descreverReceita('entalhe-no-chao', { seed: 3, params: { entalhe } });
  assert.notDeepEqual(d([-900, -900, 900, -900, 0, 900]), d(undefined));
  for (const ruim of ['x', [1, 2], [0, 0, NaN, 1, 2, 2], [0, 0, 5000, 1, 2, 2]]) assert.deepEqual(d(ruim), d(undefined));
});
test('tumba: a chama do archote segue a luz, acesa por jogador ou por momento', () => {
  const k = new Kit({ id: 'chamas', nome: 'Chamas', largura: 20, altura: 20 });
  const l = k.luz('tocha', [5, 5], { on: false });
  const o = k.objeto('archote', [5, 5], { interaction: { kind: 'switch', on: true, targets: [l], sound: null, clue: null } });
  const ver = (m: ReturnType<Kit['construir']>) => { const p = m.props[o]!; return [p.source.kind === 'recipe' ? p.source.params.chama : null, p.interaction!.on, m.lights[l]!.on]; };
  let m = k.construir(); assert.deepEqual(ver(m), [0, false, false]);
  m = aplicarComando(m, { tipo: 'interagir', id: o }); assert.deepEqual(ver(m), [1, true, true]);
  m = aplicarComando(m, { tipo: 'luz.estado', ids: [l], acao: 'desligar' }); assert.deepEqual(ver(m), [0, false, false]);
});
test('nota em mural ou em objeto que bloqueia é cenário; em objeto solto some fora da visão', () => {
  const nota = { kind: 'note' as const, on: false, targets: [], sound: null, clue: null }, source = { kind: 'recipe' as const, recipe: 'altar', seed: 1, params: {} };
  const d = (elevation: 'floor' | 'wall', move: boolean) => objetoDinamicoDeVisao({ elevation, interaction: nota, source, blocks: { move, sight: false } });
  assert.equal(d('floor', true), false); assert.equal(d('wall', false), false); assert.equal(d('floor', false), true);
});
