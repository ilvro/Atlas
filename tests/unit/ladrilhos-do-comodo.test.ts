import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chaveDoLadrilhoDoComodo, ladrilhosDoComodo } from '../../src/render/entradas.ts';
import { amostrarFaixa, amostrarTelhado, faixasDoTelhado, juntarFaixas, type EntradaDoTelhado } from '../../src/procedural/assar-telhado.ts';
import type { EntradaDoComodo } from '../../src/procedural/assar.ts';

const sala = (x0: number, y0: number, x1: number, y1: number, material = 'laje.pedra'): EntradaDoComodo => ({
  grade: { size: 1, offset: [0, 0] }, celulas: Array.from({ length: y1 - y0 }, (_, k) => [y0 + k, x0, x1 - x0] as [number, number, number]),
  piso: { material, seed: 7 }, papel: null, estilo: 'box', altura: 2.6, paredes: [], aberturas: [], objetos: [],
});
const chaves = (e: EntradaDoComodo, nevoa: boolean) => new Map(ladrilhosDoComodo(e, nevoa)!.map(l => [l.id, chaveDoLadrilhoDoComodo(l, 64)]));

test('cômodo pequeno é um desenho só; grande vira ladrilhos que cobrem todas as células', () => {
  assert.equal(ladrilhosDoComodo(sala(0, 0, 10, 10), false), null);
  const ls = ladrilhosDoComodo(sala(3, 5, 40, 30), false)!;
  for (let y = 5; y < 30; y++) for (let x = 3; x < 40; x++) assert.ok(ls.some(l => x >= l.caixa[0] && x + 1 <= l.caixa[2] && y >= l.caixa[1] && y + 1 <= l.caixa[3]), `${x},${y}`);
  for (const l of ls) { const j = l.entrada.janela!; assert.equal((j[2] - j[0]) * 64 % 1, 0); assert.equal((j[2] - j[0]) * 16 % 1, 0); }
});
test('explorar um lado da sala não repinta os ladrilhos do outro (o que travava a Activity a cada passo)', () => {
  const a = chaves(sala(0, 0, 24, 24), true), b = chaves(sala(0, 0, 25, 24), true);
  assert.equal(a.get('0,0'), b.get('0,0')); assert.equal(a.get('1,1'), b.get('1,1'));
  assert.notEqual(a.get('2,0'), b.get('2,0'));
});
test('com névoa, piso que sai da caixa da sala (tábuas) é ancorado: crescer a sala não muda o ladrilho longe', () => {
  const a = chaves(sala(0, 0, 20, 20, 'tabuas.carvalho'), true), b = chaves(sala(0, 0, 24, 20, 'tabuas.carvalho'), true);
  assert.equal(a.get('0,0'), b.get('0,0'));
  const s = chaves(sala(0, 0, 20, 20, 'tabuas.carvalho'), false), t = chaves(sala(0, 0, 24, 20, 'tabuas.carvalho'), false);
  assert.notEqual(s.get('0,0'), t.get('0,0'));      // sem névoa o desenho segue a sala inteira, como sempre
});
test('uma porta perto muda só os ladrilhos perto', () => {
  const e = sala(0, 0, 32, 32), f = { ...e, aberturas: [{ tipo: 'door' as const, centro: [4, 0] as [number, number], largura: 1, material: 'madeira.media' }] };
  const a = chaves(e, false), b = chaves(f, false);
  assert.notEqual(a.get('0,0'), b.get('0,0')); assert.equal(a.get('3,3'), b.get('3,3'));
});
test('telhado em faixas dá os mesmos bytes do telhado inteiro', () => {
  const celulas: [number, number][] = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) celulas.push([x, y]);
  const e: EntradaDoTelhado = { trechos: [{ celulas, roof: { material: 'telha.barro', visible: true, shape: 'quatro-aguas', ridge: 'auto', steep: false, wear: { moss: 0.3, dirt: 0.2, damage: 0.1, snow: 0 }, seed: 3 }, seed: 3 }], grade: { size: 1.5, offset: [0, 0] }, neve: 0 } as unknown as EntradaDoTelhado;
  const a = amostrarTelhado(e, 12, 'illustrated', { semDetalhes: true }), j = juntarFaixas(e, 12, 'illustrated', [0, 1, 2].map(k => amostrarFaixa(e, 12, 'illustrated', [k / 3, (k + 1) / 3])));
  assert.deepEqual(j.cor, a.cor); assert.deepEqual(j.normal, a.normal);
  assert.throws(() => juntarFaixas(e, 12, 'illustrated', [amostrarFaixa(e, 12, 'illustrated', [0, 0.5])]), /não cobrem/);
  assert.equal(faixasDoTelhado(e, 8), 1); assert.ok(faixasDoTelhado(e, 96) > 1);
});
