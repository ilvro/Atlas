import assert from 'node:assert/strict';
import { test } from 'node:test';
import { criarMapa } from '../../src/domain/mapa.ts';
import { novoObjeto } from '../../src/domain/fabrica.ts';
import { revisarMapa } from '../../src/authoring/revisao.ts';
import { LADO_PADRAO, LIMITE_DA_PECA, MATERIAIS, PECAS_GRANDES, pecaDoPiso } from '../../src/procedural/materiais.ts';

// O piso é a régua da sala: peça maior que isto e o salão parece um cubículo. Um piso novo que falhe aqui precisa de `lado` menor,
// ou (se a peça grande for o assunto) de uma entrada pensada em PECAS_GRANDES.
test('toda peça de piso e de chão cabe no limite, fora as exceções declaradas', () => {
  for (const m of Object.values(MATERIAIS).filter(x => x.uso === 'piso' || x.uso === 'terreno')) {
    const peca = pecaDoPiso(m);
    if (peca !== null) assert.ok(peca <= (PECAS_GRANDES[m.id] ?? LIMITE_DA_PECA), `${m.id}: peça de ${peca} m (limite ${PECAS_GRANDES[m.id] ?? LIMITE_DA_PECA})`);
  }
});
test('as exceções existem, são mesmo maiores que o limite e, fora o hangar, não passam de 1 m', () => {
  for (const [id, v] of Object.entries(PECAS_GRANDES)) {
    assert.ok(MATERIAIS[id], id); assert.ok(v > LIMITE_DA_PECA, id);
    if (id !== 'piso.hangar') assert.ok(v <= 1, id);
  }
});
test('um piso novo sem `lado` já nasce em escala', () => {
  for (const [k, v] of Object.entries(LADO_PADRAO)) if (k !== 'placas') assert.ok(v <= LIMITE_DA_PECA, k);
});
test('o revisor aponta móvel ampliado demais e deixa passar o de tamanho real', () => {
  const m = criarMapa({ id: 'e', largura: 20, altura: 20 });
  const por = (id: string, scale: number, recipe: string) => { m.props[id] = novoObjeto([10, 10], { id, scale, source: { kind: 'recipe', recipe, seed: 1, params: {} } }); };
  por('grande', 2.4, 'bau'); por('real', 1.2, 'bau');
  assert.deepEqual(revisarMapa(m, { regras: ['escala-suspeita'] }).flatMap(a => a.ids), ['grande']);
});
