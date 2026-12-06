import { FERRAMENTAS_INTERNAS_OCULTAS } from '../../scripts/ponte/mcp.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogo, ferramentasDeLeitura, resumirMapa } from '../../src/app/ponte-leitura.ts';
import { esquemaDoPasso, TIPOS_DE_PASSO_ESQUEMA, ferramentasDeEscrita, type ContextoDeEscrita } from '../../src/app/ponte-escrita.ts';
import { area } from '../../src/domain/celulas.ts';
import { criarMapa, type MapaAtlas } from '../../src/domain/mapa.ts';
import { validarMapa } from '../../src/domain/validacao.ts';
import { SEMPRE } from '../../scripts/ponte/niveis.ts';
import { criarStore } from '../../src/state/store.ts';

function montar(comMapa = true, extra: Partial<ContextoDeEscrita> = {}) {
  const store = criarStore(criarMapa({ id: 'teste', nome: 'Teste', agora: 1, largura: 30, altura: 20 }));
  const gravados: MapaAtlas[] = [], abertos: string[] = [], sincronizados: string[] = [];
  const ctx: ContextoDeEscrita = {
    store: () => comMapa ? store : null,
    repo: () => ({ salvar: async m => { gravados.push(m); return m; } }),
    sincronizarCampanha: async m => { sincronizados.push(m.id); },
    abrirMapa: async id => { abertos.push(id); },
    ...extra,
  };
  const f = Object.fromEntries(ferramentasDeEscrita(ctx).map(x => [x.nome, x]));
  const chamar = async (nome: string, args: Record<string, unknown>) => {
    const c = (await f[nome]!.executar(args))[0]!;
    assert.equal(c.tipo, 'texto');
    return c.texto;
  };
  return { store, f, chamar, gravados, abertos, sincronizados };
}

const grama = { acao: 'pintar', material: 'grama', forma: { retangulo: [0, 0, 10, 10] } };
const terra = { acao: 'pintar', material: 'terra', forma: { faixa: [[0, 5], [10, 5]], largura: 2 } };

test('as ferramentas têm nome, descrição com unidades e esquema de objeto', () => {
  const { f } = montar();
  assert.deepEqual(Object.keys(f), ['atlas_mapa_receber', 'atlas_mapa_criar', 'atlas_andares', 'atlas_terreno', 'atlas_caminho', 'atlas_comodos', 'atlas_mobiliar', 'atlas_edificio', 'atlas_paredes', 'atlas_portas', 'atlas_objetos', 'atlas_espalhar', 'atlas_arranjo', 'atlas_luzes', 'atlas_ambiente', 'atlas_regioes', 'atlas_presenca', 'atlas_notas', 'atlas_momento', 'atlas_momento_testar', 'atlas_remover', 'atlas_mover', 'atlas_salvar', 'atlas_desfazer']);
  for (const x of Object.values(f)) { assert.ok(x.descricao.length > 60 && x.descricao.length <= 180, x.nome); assert.equal(x.esquema.type, 'object'); }
  assert.match(f.atlas_comodos!.descricao, /CÉLULAS/);
  assert.match(f.atlas_terreno!.descricao, /METROS/);
});

test('atlas_terreno com duas operações é uma entrada de histórico e desfazer volta', async () => {
  const { store, chamar } = montar();
  const antes = store.documento;
  const r = await chamar('atlas_terreno', { base: 'grama', operacoes: [grama, terra] });
  assert.match(r, /atlas_ver_mapa/);
  assert.equal(store.historico.length, 1);
  assert.equal(store.rotuloDesfazer, 'IA: terreno');
  assert.equal(store.documento.terrain.base, 'grama');
  assert.equal(Object.keys(store.documento.terrain.layers).length, 2);
  assert.ok(Object.values(store.documento.terrain.layers).every(l => area(l.cells) > 0));
  store.desfazer();
  assert.deepEqual(store.documento, antes);
  assert.equal(store.historico.length, 0);
});

test('erro de construção no meio da lista não deixa nada aplicado', async () => {
  const { store, chamar } = montar();
  const antes = store.documento;
  await assert.rejects(chamar('atlas_terreno', { operacoes: [grama, { acao: 'pintar', material: 'queijo', forma: { disco: [5, 5], raio: 1 } }] }), /queijo.*não existe/);
  assert.deepEqual(store.documento, antes);
  assert.equal(store.historico.length, 0);
});

test('erro de comando depois de comandos aplicados desfaz a transação inteira', async () => {
  const { store, chamar } = montar();
  const antes = store.documento;
  await assert.rejects(chamar('atlas_terreno', { operacoes: [grama], correnteza: { material: 'agua.rio', angulo: 0, velocidade: 1 } }), /água/);
  assert.deepEqual(store.documento, antes);
  assert.equal(store.historico.length, 0);
});

test('correnteza vale sobre a água pintada na mesma chamada', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_terreno', { operacoes: [{ acao: 'pintar', material: 'agua.rio', forma: { faixa: [[0, 5], [20, 5]], largura: 3 } }], correnteza: { material: 'agua.rio', angulo: 0, velocidade: 1.5 } });
  assert.equal(Object.values(store.documento.terrain.layers)[0]!.flow?.speed, 1.5);
  assert.equal(store.historico.length, 1);
});

test('cabana de 3 × 3 células com porta, cada chamada um passo, e o mapa valida', async () => {
  const { store, chamar } = montar();
  const r = await chamar('atlas_comodos', { comodos: [{ rets: [[2, 2, 5, 5]], tipo: 'sala', nome: 'Cabana', telhado: null }] });
  assert.equal(Object.keys(store.documento.rooms).length, 1);
  assert.equal(area(Object.values(store.documento.rooms)[0]!.cells), 9);
  const id = Object.keys(store.documento.rooms)[0]!;
  assert.match(r, new RegExp(id));
  // A parede de baixo do cômodo fica em y = 7,5 m, entre x = 3 e 7,5 m.
  await chamar('atlas_portas', { portas: [{ perto: [5.25, 7.5] }] });
  assert.equal(Object.keys(store.documento.openings).length, 1);
  assert.equal(store.historico.length, 2);
  validarMapa(store.documento);
  store.desfazer();
  assert.equal(Object.keys(store.documento.openings).length, 0);
  assert.equal(Object.keys(store.documento.rooms).length, 1);
});

test('atlas_comodos aceita estilo de telhado e cobertura com forma e detalhes', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_comodos', { comodos: [
    { rets: [[6, 2, 10, 5]], tipo: 'capela', nome: 'Nave', telhado: 'igreja', wallFace: 'pedra.aparelhada' },
    { rets: [[10, 2, 12, 5]], tipo: 'capela', nome: 'Campanário', telhado: 'telha.escamas', telhadoForma: 'piramide', telhadoDetalhes: ['sino'] },
  ] });
  const [nave, torre] = Object.values(store.documento.rooms);
  assert.equal(nave!.roof.material, 'telha.ardosia');
  assert.equal(nave!.wallFace, 'pedra.aparelhada');
  assert.deepEqual(nave!.roof.details, ['cruz']);
  assert.equal(torre!.roof.material, 'telha.escamas');
  assert.equal(torre!.roof.shape, 'piramide');
  assert.deepEqual(torre!.roof.details, ['sino']);
  validarMapa(store.documento);
});

test('atlas_comodos aceita novas formas, telhadoEstado e telhadoDesgaste; recusa estado desconhecido e lista tudo em atlas_catalogo', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_comodos', { comodos: [
    { rets: [[2, 2, 5, 5]], tipo: 'salao', nome: 'Templo', telhado: 'pagode', telhadoEstado: 'abandonado', telhadoDesgaste: { snow: 0.85 } },
    { rets: [[6, 2, 9, 5]], tipo: 'sala', nome: 'Sobrado', telhado: 'telha.ardosia', telhadoForma: 'mansarda', telhadoDesgaste: { moss: 0.2, dirt: 0.3, damage: 0.1, snow: 'auto' } },
  ] });
  const [templo, sobrado] = Object.values(store.documento.rooms);
  assert.equal(templo!.roof.shape, 'pagode');
  assert.deepEqual(templo!.roof.wear, { moss: 0.7, dirt: 0.6, damage: 0.45, snow: 0.85 });
  assert.equal((templo!.roof as unknown as Record<string, unknown>).state, undefined);
  assert.equal(sobrado!.roof.shape, 'mansarda');
  assert.deepEqual(sobrado!.roof.wear, { moss: 0.2, dirt: 0.3, damage: 0.1, snow: 'auto' });
  validarMapa(store.documento);

  await assert.rejects(
    chamar('atlas_comodos', { comodos: [{ rets: [[10, 2, 12, 4]], tipo: 'sala', telhadoEstado: 'em-po' }] }),
    /estado de telhado “em-po” não existe/,
  );

  const catTelhado = catalogo('telhado') as { estilos: unknown[]; coberturas: unknown[]; formas: string[]; estados: { id: string }[] };
  assert.equal(catTelhado.estilos.length, 37);
  assert.ok(catTelhado.coberturas.length >= 15);
  assert.equal(catTelhado.formas.length, 12);
  assert.deepEqual(catTelhado.estados.map(e => e.id), ['novo', 'gasto', 'velho', 'abandonado', 'em-ruinas']);
});

test('atlas_comodos aceita circulo e poligono, gera telhado cone e recusa misturar rets com circulo', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_comodos', { comodos: [
    { circulo: { centro: [15, 15], raio: 3 }, tipo: 'salao', nome: 'Farol de Lysdal' },
    { poligono: [[2, 2], [6, 2], [6, 6], [2, 6]], tipo: 'sala', nome: 'Vestíbulo' },
  ] });
  const salas = Object.values(store.documento.rooms);
  const farol = salas.find(s => s.name === 'Farol de Lysdal')!;
  const vest = salas.find(s => s.name === 'Vestíbulo')!;
  assert.equal(farol.outline?.length, 24);
  assert.equal(farol.roof.shape, 'cone');
  assert.equal(vest.outline?.length, 4);
  validarMapa(store.documento);

  await assert.rejects(
    chamar('atlas_comodos', { comodos: [{ rets: [[1, 1, 3, 3]], circulo: { centro: [5, 5], raio: 2 }, tipo: 'sala' }] }),
    /apenas uma forma/,
  );
  await assert.rejects(
    chamar('atlas_comodos', { comodos: [{ tipo: 'sala' }] }),
    /precisa de rets/,
  );
});

test('atlas_paredes cria muros avulsos e escarpas; porta sem parede perto volta como erro legível', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_paredes', { paredes: [{ path: [[1, 1], [8, 1]], kind: 'fence' }, { path: [[10, 5], [10, 20]], kind: 'cliff', drop: 'b' }] });
  assert.equal(Object.keys(store.documento.walls).length, 2);
  const cliff = Object.values(store.documento.walls).find(w => w.kind === 'cliff');
  assert.equal(cliff?.drop, 'b');
  await assert.rejects(chamar('atlas_portas', { portas: [{ perto: [20, 15] }] }), /não há parede perto/);
  assert.equal(store.historico.length, 1);
});

test('argumentos inválidos e sem mapa aberto', async () => {
  const { chamar } = montar();
  assert.rejects(chamar('atlas_comodos', { comodos: [{ rets: [[5, 5, 2, 2]], tipo: 'sala' }] }), /retângulo inválido/);
  await assert.rejects(chamar('atlas_comodos', { comodos: [{ rets: [[0, 0, 2, 2]], tipo: 'castelo' }] }), /tipos:/);
  await assert.rejects(chamar('atlas_comodos', { comodos: [{ rets: [[0, 0, 2, 2]], tipo: 'sala', telhado: 'telhado.inexistente' }] }), /estilos:.*coberturas:/);
  await assert.rejects(chamar('atlas_terreno', {}), /Passe/);
  await assert.rejects(chamar('atlas_paredes', { paredes: [] }), /Falta/);
  const vazio = montar(false);
  await assert.rejects(vazio.chamar('atlas_terreno', { operacoes: [grama] }), /atlas_abrir.*atlas_mapa_criar/);
});

test('atlas_mapa_criar grava com o campanhaId, sincroniza e abre', async () => {
  const { chamar, gravados, abertos, sincronizados } = montar(false);
  const r = JSON.parse(await chamar('atlas_mapa_criar', { nome: 'Vila', largura: 20, altura: 15, base: 'grama', genero: 'fantasia', estilo: 'pixel', campanhaId: 'camp-1', notas: 'ponto de partida' }));
  assert.equal(gravados.length, 1);
  const m = gravados[0]!;
  assert.equal(m.campanhaId, 'camp-1');
  assert.deepEqual([m.name, m.bounds.width, m.bounds.height, m.terrain.base, m.style.genre, m.style.renderer, m.notes], ['Vila', 20, 15, 'grama', 'fantasia', 'pixel', 'ponto de partida']);
  assert.equal(r.id, m.id);
  assert.deepEqual(abertos, [m.id]);
  assert.deepEqual(sincronizados, [m.id]);
  validarMapa(m);
});

test('atlas_mapa_criar atualiza a lista de mapas do app depois de gravar', async () => {
  const eventos: string[] = [];
  const { chamar } = montar(false, {
    repo: () => ({ salvar: async m => { eventos.push('gravou'); return m; } }),
    atualizarLista: async () => { eventos.push('lista'); },
    abrirMapa: async () => { eventos.push('abriu'); },
  });
  await chamar('atlas_mapa_criar', { nome: 'Vila', largura: 20, altura: 15 });
  assert.deepEqual(eventos, ['gravou', 'lista', 'abriu']);
});

test('atlas_mapa_criar valida tamanho, gênero e base antes de gravar', async () => {
  const { chamar, gravados } = montar(false);
  await assert.rejects(chamar('atlas_mapa_criar', { nome: 'X', largura: 1000, altura: 10 }), /largura/);
  await assert.rejects(chamar('atlas_mapa_criar', { nome: 'X', largura: 10, altura: 10, genero: 'ficcao' }), /gêneros:/);
  await assert.rejects(chamar('atlas_mapa_criar', { nome: 'X', largura: 10, altura: 10, base: 'queijo' }), /bases:/);
  assert.equal(gravados.length, 0);
});

test('atlas_objetos: 200 objetos são uma entrada de histórico; item desconhecido sugere parecidos e não aplica nada', async () => {
  const { store, chamar } = montar();
  const antes = store.documento;
  const lote = Array.from({ length: 200 }, (_, i) => ({ item: 'lapide', pos: [1 + (i % 20), 1 + Math.floor(i / 20)] }));
  await chamar('atlas_objetos', { objetos: lote });
  assert.equal(Object.keys(store.documento.props).length, 200);
  assert.equal(store.historico.length, 1);
  validarMapa(store.documento);
  store.desfazer();
  assert.equal(Object.keys(store.documento.props).length, 0);
  await assert.rejects(chamar('atlas_objetos', { objetos: [...lote.slice(0, 2), { item: 'lapid', pos: [2, 2] }] }), /lapid.*não existe.*parecidos: .*lapide/);
  assert.deepEqual(store.documento, antes);
  await assert.rejects(chamar('atlas_objetos', { objetos: [...lote, lote[0]!, lote[0]!].slice(0, 201) }), /até 200/);
});

test('atlas_objetos aceita campo oculto: true e cria objeto oculto para jogadores', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_objetos', {
    objetos: [{ item: 'lapide', pos: [5, 5], oculto: true }],
  });
  const props = Object.values(store.documento.props);
  assert.equal(props.length, 1);
  assert.equal(props[0]!.oculto, true);
  validarMapa(store.documento);
});

test('atlas_espalhar gera objetos de um conjunto na forma; conjunto desconhecido sugere', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_espalhar', { conjunto: 'mata', forma: { retangulo: [2, 2, 20, 15] }, semente: 3 });
  const n = Object.keys(store.documento.props).length;
  assert.ok(n > 3, `esperava vários objetos, vieram ${n}`);
  assert.equal(store.historico.length, 1);
  validarMapa(store.documento);
  await assert.rejects(chamar('atlas_espalhar', { conjunto: 'mat', forma: { disco: [5, 5], raio: 2 } }), /parecidos: .*mata/);
});

test('atlas_luzes acende luzes do preset; preset desconhecido sugere', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_luzes', { luzes: [{ preset: 'fogueira', pos: [10, 10] }, { preset: 'lanterna', pos: [5, 5], direcao: 1, raio: 12, cor: '#ffffff' }] });
  const ls = Object.values(store.documento.lights);
  assert.equal(ls.length, 2);
  assert.equal(ls.find(l => l.preset === 'fogueira')!.radius, 8);
  assert.equal(ls.find(l => l.preset === 'lanterna')!.radius, 12);
  assert.equal(store.historico.length, 1);
  await assert.rejects(chamar('atlas_luzes', { luzes: [{ preset: 'tocha2', pos: [1, 1] }] }), /parecidos: tocha/);
  await assert.rejects(chamar('atlas_luzes', { luzes: [{ preset: 'tocha', pos: [1, 1], cor: 'vermelho' }] }), /#rrggbb/);
});

test('atlas_ambiente: clima + horário + acabamento + guardar numa entrada só', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_ambiente', {
    clima: { preset: 'entardecer', horario: '18:15', tempo: { fog: 0.3 } },
    acabamento: { preset: 'sepia', vignette: 0.6 },
    guardarClima: { id: 'fim-de-tarde', nome: 'Fim de tarde' },
  });
  const m = store.documento;
  assert.equal(store.historico.length, 1);
  assert.equal(m.climate.preset, 'entardecer');
  assert.equal(m.climate.time, '18:15');
  assert.equal(m.climate.weather.fog, 0.3);
  assert.equal(m.climate.weather.dust, 0.25);
  assert.equal(m.finish.vignette, 0.6);
  assert.equal(m.finish.preset, 'personalizado');
  assert.equal(m.finish.saturation, 0.6);
  assert.deepEqual(m.finish.split, { shadows: '#4a3a2a', highlights: '#e8d0a0', balance: 0, amount: 0.5 });
  assert.equal(m.customClimates['fim-de-tarde']!.name, 'Fim de tarde');
  validarMapa(m);
});

test('atlas_ambiente: erros legíveis para valores fora da faixa e ids desconhecidos', async () => {
  const { store, chamar } = montar();
  const antes = store.documento;
  await assert.rejects(chamar('atlas_ambiente', { clima: { ambiente: { color: '#ffffff', intensity: 2 } } }), /clima\.ambiente\.intensity.*entre 0 e 1/);
  await assert.rejects(chamar('atlas_ambiente', { clima: { horario: '25:00' } }), /HH:MM/);
  await assert.rejects(chamar('atlas_ambiente', { clima: { preset: 'entardec' } }), /parecidos: .*entardecer/);
  await assert.rejects(chamar('atlas_ambiente', { acabamento: { preset: 'quent' } }), /parecidos: quente/);
  await assert.rejects(chamar('atlas_ambiente', { acabamento: { vignette: 3 } }), /vignette/);
  await assert.rejects(chamar('atlas_ambiente', { guardarClima: { id: 'noite', nome: 'x' } }), /Já existe/);
  await assert.rejects(chamar('atlas_ambiente', {}), /Passe/);
  assert.deepEqual(store.documento, antes);
  await chamar('atlas_ambiente', { clima: { preset: 'noite', sol: null } });
  assert.equal(store.documento.climate.sun, null);
  await chamar('atlas_ambiente', { clima: { luzInterna: 0.22 } });
  assert.equal(store.documento.climate.interiorLight, 0.22);
  await assert.rejects(chamar('atlas_ambiente', { clima: { luzInterna: 0.02 } }), /luzInterna.*entre 0\.05 e 1/);
  await assert.rejects(chamar('atlas_ambiente', { clima: { luzInterna: 1.5 } }), /luzInterna.*entre 0\.05 e 1/);
  await chamar('atlas_ambiente', { acabamento: { relief: 0.35 } });
  assert.equal(store.documento.finish.relief, 0.35);
  await chamar('atlas_ambiente', { acabamento: { relief: 0 } });
  assert.equal(store.documento.finish.relief, 0);
  await assert.rejects(chamar('atlas_ambiente', { acabamento: { relief: -0.1 } }), /relief.*entre 0 e 1/);
  await assert.rejects(chamar('atlas_ambiente', { acabamento: { relief: 1.5 } }), /relief.*entre 0 e 1/);
  await chamar('atlas_ambiente', { acabamento: { ao: 0.4 } });
  assert.equal(store.documento.finish.ao, 0.4);
  await chamar('atlas_ambiente', { acabamento: { ao: 0 } });
  assert.equal(store.documento.finish.ao, 0);
  await assert.rejects(chamar('atlas_ambiente', { acabamento: { ao: -0.1 } }), /ao.*entre 0 e 1/);
  await assert.rejects(chamar('atlas_ambiente', { acabamento: { ao: 1.5 } }), /ao.*entre 0 e 1/);
  await chamar('atlas_ambiente', { acabamento: { exposure: 1.25 } });
  assert.equal(store.documento.finish.exposure, 1.25);
  await assert.rejects(chamar('atlas_ambiente', { acabamento: { exposure: -0.1 } }), /exposure.*entre 0 e 4/);
  await assert.rejects(chamar('atlas_ambiente', { acabamento: { exposure: 5 } }), /exposure.*entre 0 e 4/);
  await chamar('atlas_ambiente', { acabamento: { preset: 'masmorra' } });
  assert.equal(store.documento.finish.preset, 'masmorra');
  assert.deepEqual(store.documento.finish.split, { shadows: '#2a4a5a', highlights: '#ffb060', balance: 0, amount: 0.35 });
  await chamar('atlas_ambiente', { acabamento: { split: { shadows: '#112233', highlights: '#ffddaa', amount: 0.4 } } });
  assert.deepEqual(store.documento.finish.split, { shadows: '#112233', highlights: '#ffddaa', balance: 0, amount: 0.4 });
  await chamar('atlas_ambiente', { acabamento: { split: null } });
  assert.equal(store.documento.finish.split, undefined);
  await chamar('atlas_ambiente', { acabamento: { preset: 'dia-dourado' } });
  assert.equal(store.documento.finish.preset, 'dia-dourado');
  await chamar('atlas_ambiente', { acabamento: { preset: 'neutro' } });
  assert.equal(store.documento.finish.split, undefined);
  await assert.rejects(chamar('atlas_ambiente', { acabamento: { split: { shadows: '#112233', highlights: '#ffddaa', amount: 1.2 } } }), /split\.amount/);
  await assert.rejects(chamar('atlas_ambiente', { acabamento: { split: { shadows: 'errado', highlights: '#ffddaa', amount: 0.5 } } }), /split\.shadows/);
});

test('atlas_regioes cria regiões; atlas_presenca pinta e ajusta a intensidade', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_regioes', { regioes: [{ poligono: [[1, 1], [5, 1], [5, 5]], tipo: 'reveal', nome: 'Entrada', texto: 'Cheiro de mofo', somenteMestre: false }] });
  const r = Object.values(store.documento.regions)[0]!;
  assert.equal(r.kind, 'reveal'); assert.equal(r.gmOnly, false); assert.equal(r.payload.nome, 'Entrada');
  await assert.rejects(chamar('atlas_regioes', { regioes: [{ poligono: [[1, 1], [5, 1]], tipo: 'reveal' }] }), /3 pontos/);
  await chamar('atlas_presenca', { pincel: 'musgo', forma: { disco: [10, 10], raio: 3 }, intensidade: 0.9 });
  const p = Object.values(store.documento.presence);
  assert.equal(p.length, 1); assert.equal(p[0]!.brush, 'musgo'); assert.equal(p[0]!.intensity, 0.9); assert.ok(area(p[0]!.cells) > 0);
  assert.equal(store.historico.length, 2);
  validarMapa(store.documento);
  await assert.rejects(chamar('atlas_presenca', { pincel: 'mus', forma: { disco: [10, 10], raio: 3 } }), /parecidos: musgo/);
});

test('atlas_presenca: repintar muda a intensidade da camada e apagar respeita o pincel', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_presenca', { pincel: 'musgo', forma: { disco: [10, 10], raio: 3 } });
  const r = await chamar('atlas_presenca', { pincel: 'musgo', forma: { disco: [10, 10], raio: 3 }, intensidade: 0.3 });
  assert.equal(Object.values(store.documento.presence)[0]!.intensity, 0.3);
  assert.match(JSON.stringify(r), /Intensidade do pincel musgo: 0.3/);
  await chamar('atlas_presenca', { pincel: 'mofo', forma: { disco: [10, 10], raio: 3 } });
  assert.equal(Object.keys(store.documento.presence).length, 2);
  await chamar('atlas_presenca', { pincel: 'mofo', apagar: true, forma: { disco: [10, 10], raio: 3 } });
  assert.deepEqual(Object.values(store.documento.presence).map(p => p.brush), ['musgo']);
  await chamar('atlas_presenca', { apagar: true, forma: { disco: [10, 10], raio: 3 } });
  assert.equal(Object.keys(store.documento.presence).length, 0);
  await assert.rejects(chamar('atlas_presenca', { forma: { disco: [10, 10], raio: 3 } }), /pincel/);
});

test('atlas_notas escreve a nota do mapa e dos cômodos; cômodo inexistente é erro', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_comodos', { comodos: [{ rets: [[2, 2, 5, 5]], tipo: 'sala' }] });
  const id = Object.keys(store.documento.rooms)[0]!;
  await chamar('atlas_notas', { mapa: 'Ponto de partida', comodos: [{ id, leitura: 'Uma sala fria.', notasMestre: 'Alçapão sob o tapete.' }] });
  assert.equal(store.documento.notes, 'Ponto de partida');
  assert.equal(store.documento.comodosExtra[id]!.leitura, 'Uma sala fria.');
  assert.equal(store.documento.comodosExtra[id]!.notasMestre, 'Alçapão sob o tapete.');
  assert.equal(store.historico.length, 2);
  await assert.rejects(chamar('atlas_notas', { comodos: [{ id: 'c_x', leitura: 'a' }] }), /não existe/);
  await assert.rejects(chamar('atlas_notas', {}), /Passe/);
});

// ---------- momentos ----------
const chegada = (comodo: string) => [
  { tipo: 'tela', acao: 'escurecer', ms: 800 },
  { tipo: 'letreiro', titulo: 'Porto Velho', subtitulo: '', peca: null, estilo: 'apresentacao', ms: 4000 },
  { tipo: 'clima', clima: 'neblina' },
  { tipo: 'camera', alvo: { colecao: 'rooms', id: comodo } },
  { tipo: 'tela', acao: 'clarear', ms: 800 },
];

async function comSala() {
  const m = montar();
  await m.chamar('atlas_comodos', { comodos: [{ rets: [[2, 2, 5, 5]], tipo: 'sala' }] });
  return { ...m, sala: Object.keys(m.store.documento.rooms)[0]! };
}

test('atlas_momento válido vira um momento.salvar, um passo de desfazer', async () => {
  const { store, chamar, sala } = await comSala();
  const antes = store.historico.length;
  const r = await chamar('atlas_momento', { nome: 'Chegada', cor: '#44aa88', passos: chegada(sala) });
  assert.equal(store.historico.length, antes + 1);
  assert.equal(store.rotuloDesfazer, 'IA: momento');
  const [id, m] = Object.entries(store.documento.moments)[0]!;
  assert.match(r, new RegExp(id));
  assert.equal(m.nome, 'Chegada');
  assert.equal(m.passos.length, 5);
  store.desfazer();
  assert.deepEqual(store.documento.moments, {});
});

test('atlas_momento: clima, cômodo, peça e interagir inexistentes voltam com o índice do passo', async () => {
  const { store, chamar, sala } = await comSala();
  const antes = store.documento;
  await assert.rejects(chamar('atlas_momento', { nome: 'x', passos: [{ tipo: 'esperar', ms: 500 }, { tipo: 'clima', clima: 'nevoa-roxa' }] }), /Passo 2 \(clima\): o clima “nevoa-roxa” não existe/);
  await assert.rejects(chamar('atlas_momento', { nome: 'x', passos: [{ tipo: 'revelar', ids: [sala, 'c_fantasma'] }] }), /Passo 1 \(revelar\): o cômodo “c_fantasma” não existe/);
  await assert.rejects(chamar('atlas_momento', { nome: 'x', passos: [{ tipo: 'camera', alvo: { colecao: 'rooms', id: 'c_fantasma' } }] }), /Passo 1 \(camera\).*c_fantasma/);
  await assert.rejects(chamar('atlas_momento', { nome: 'x', passos: [{ tipo: 'letreiro', titulo: 'A', subtitulo: '', peca: 'p_sumiu', estilo: 'capitulo', ms: 2000 }] }), /peça “p_sumiu”/);
  await assert.rejects(chamar('atlas_momento', { nome: 'x', passos: [{ tipo: 'interagir', id: 'o_nada' }] }), /Passo 1 \(interagir\)/);
  await assert.rejects(chamar('atlas_momento', { nome: 'x', passos: [{ tipo: 'esperar', ms: 5 }] }), /Passo 1: Tempo de espera/);
  assert.deepEqual(store.documento, antes);
});

test('atlas_momento: luz, objeto e região de revelar', async () => {
  const { store, chamar, sala } = await comSala();
  await chamar('atlas_objetos', { objetos: [{ pos: [3, 3], item: 'caixa' }] });
  const objId = Object.keys(store.documento.props)[0]!;
  await chamar('atlas_luzes', { luzes: [{ pos: [3, 3], preset: 'tocha', dono: objId }] });
  const luzId = Object.keys(store.documento.lights)[0]!;
  await chamar('atlas_regioes', { regioes: [{ poligono: [[1, 1], [4, 1], [4, 4], [1, 4]], tipo: 'reveal' }] });
  const regId = Object.keys(store.documento.regions)[0]!;

  await chamar('atlas_momento', {
    nome: 'Cena Nova',
    passos: [
      { tipo: 'luz', ids: [luzId, objId], acao: 'alternar' },
      { tipo: 'objeto', ids: [objId], acao: 'esconder' },
      { tipo: 'revelar', ids: [sala, regId] },
    ],
  });
  assert.equal(Object.keys(store.documento.moments).length, 1);

  await assert.rejects(chamar('atlas_momento', { nome: 'x', passos: [{ tipo: 'luz', ids: ['luz_fantasma'], acao: 'ligar' }] }), /Passo 1 \(luz\): a luz ou objeto “luz_fantasma” não existe/);
  await assert.rejects(chamar('atlas_momento', { nome: 'x', passos: [{ tipo: 'objeto', ids: ['obj_fantasma'], acao: 'mostrar' }] }), /Passo 1 \(objeto\): o objeto “obj_fantasma” não existe/);
});

test('atlas_momento: clima salvo do mapa vale; refs de som só têm o formato conferido', async () => {
  const { store, chamar } = await comSala();
  await chamar('atlas_ambiente', { clima: { preset: 'neblina' }, guardarClima: { id: 'meu-clima', nome: 'Meu clima' } });
  await chamar('atlas_momento', { nome: 'Som', passos: [{ tipo: 'clima', clima: 'meu-clima' }, { tipo: 'som', ref: { app: 'jukebox', tipo: 'cena-sonora', id: 'qualquer-coisa' } }] });
  assert.equal(Object.keys(store.documento.moments).length, 1);
  await assert.rejects(chamar('atlas_momento', { nome: 'Som', passos: [{ tipo: 'som', ref: { app: 'atelie', tipo: 'documento', id: 'a' } }] }), /Passo 1: .*Jukebox/);
});

test('atlas_momento: refaz também um momento do mestre pelo id', async () => {
  const { store, chamar } = await comSala();
  store.transacao('mestre', g => g.aplicar({ tipo: 'momento.salvar', momento: { id: 'do-mestre', nome: 'Meu', cor: null, passos: [] } }));
  await chamar('atlas_momento', { id: 'do-mestre', nome: 'Troca', passos: [] });
  assert.equal(store.documento.moments['do-mestre']!.nome, 'Troca');
  await assert.rejects(chamar('atlas_momento', { id: 'nao-existe', nome: 'x', passos: [] }), /não existe/);
  await chamar('atlas_momento', { nome: 'Novo', passos: [{ tipo: 'esperar', ms: 1000 }] });
  const id = Object.keys(store.documento.moments).find(k => k !== 'do-mestre')!;
  await chamar('atlas_momento', { id, nome: 'Refeito', passos: [{ tipo: 'nota', texto: 'oi' }] });
  assert.equal(store.documento.moments[id]!.nome, 'Refeito');
  assert.equal(Object.keys(store.documento.moments).length, 2);
});

test('atlas_momento_testar: resultado e descrições; sem executor ou momento é erro', async () => {
  const tocados: string[] = []; let parou = false;
  const m = montar(true, { tocarMomento: async id => { tocados.push(id); return 'fim'; }, pararMomento: () => { parou = true; } });
  await m.chamar('atlas_comodos', { comodos: [{ rets: [[2, 2, 5, 5]], tipo: 'sala' }] });
  const sala = Object.keys(m.store.documento.rooms)[0]!;
  await m.chamar('atlas_momento', { nome: 'Chegada', passos: chegada(sala) });
  const id = Object.keys(m.store.documento.moments)[0]!;
  const r = JSON.parse(await m.chamar('atlas_momento_testar', { id }));
  assert.deepEqual(tocados, [id]);
  assert.equal(r.resultado, 'fim');
  assert.equal(r.passos.length, 5);
  assert.match(r.passos[1], /Letreiro: Porto Velho/);
  assert.equal(parou, false);
  await assert.rejects(m.chamar('atlas_momento_testar', { id: 'nao-existe' }), /não existe/);
  const sem = montar(true);
  await sem.chamar('atlas_momento', { nome: 'M', passos: [] });
  await assert.rejects(sem.chamar('atlas_momento_testar', { id: Object.keys(sem.store.documento.moments)[0]! }), /não consegue tocar/);
});

test('o esquema dos passos bate com o catálogo de momentos', () => {
  const cat = catalogo('momentos') as { tiposDePasso: { tipo: string; campos: Record<string, unknown> }[] };
  const esquema = esquemaDoPasso().oneOf as { properties: Record<string, any> }[];
  assert.deepEqual(cat.tiposDePasso.map(t => t.tipo), [...TIPOS_DE_PASSO_ESQUEMA]);
  assert.deepEqual(esquema.map(e => e.properties.tipo.const), [...TIPOS_DE_PASSO_ESQUEMA]);
  for (const t of cat.tiposDePasso) {
    const props = esquema.find(e => e.properties.tipo.const === t.tipo)!.properties;
    assert.deepEqual(Object.keys(props).filter(k => k !== 'tipo').sort(), Object.keys(t.campos).sort(), t.tipo);
  }
});

test('as ferramentas do Atlas têm descrições curtas e ficam dentro do orçamento compacto', () => {
  const ctxL = { repo: () => null, mapaAberto: () => null, abrirMapa: async () => {} };
  const ctxE = { store: () => null, repo: () => null, abrirMapa: async () => {} };
  const todas = [...ferramentasDeLeitura(ctxL), ...ferramentasDeEscrita(ctxE)];
  // A contagem existe para forçar a decisão de nível (SEMPRE ou sob demanda) de cada ferramenta nova do Atlas.
  assert.equal(todas.length, 32);
  for (const f of todas) {
    assert.ok(f.descricao.length <= 800, `${f.nome} passou de 800 caracteres: ${f.descricao.length}`);
    assert.ok(f.descricao.length >= 40, `${f.nome} descrição muito curta: ${f.descricao.length}`);
  }
  const bytes = Buffer.byteLength(JSON.stringify(todas.filter(f => SEMPRE.includes(f.nome))));
  assert.ok(bytes < 16_000, `Esperava soma das atlas_* em SEMPRE menor que 16 KB (16000 bytes), obteve ${bytes}`);
  const totalBytes = Buffer.byteLength(JSON.stringify(todas.filter(f => !FERRAMENTAS_INTERNAS_OCULTAS.includes(f.nome))));   // as internas o assistente não vê
  assert.ok(totalBytes < 31_000, `Esperava soma total das ferramentas menor que 31 KB (31000 bytes), obteve ${totalBytes}`);
});


test('orçamento: descrições até 400 caracteres e campos até 80', () => {
  const { f } = montar();
  const varrer = (o: unknown, limite: number): string[] => !o || typeof o !== 'object' ? [] : [...(typeof (o as { description?: unknown }).description === 'string' && ((o as { description: string }).description.length > limite) ? [(o as { description: string }).description] : []), ...Object.values(o).flatMap(v => varrer(v, limite))];
  for (const x of Object.values(f)) { assert.ok(x.descricao.length <= 400, x.nome); assert.deepEqual(varrer(x.esquema, 80), [], x.nome); }
});

test('as respostas de escrita avisam que não foi gravado', async () => {
  const { chamar } = montar();
  assert.match(await chamar('atlas_notas', { mapa: 'oi' }), /Não gravado: use atlas_salvar quando terminar\.$/);
});

function comGravacao() {
  const m = montar(true);
  let chamadas = 0;
  const store = m.store;
  const f = Object.fromEntries(ferramentasDeEscrita({
    store: () => store, repo: () => null, abrirMapa: async () => {},
    salvar: async () => { chamadas++; const g = { ...store.documento, revision: store.documento.revision + 1 }; store.marcarSalvo(g); return { revisao: g.revision }; },
  }).map(x => [x.nome, x]));
  return { ...m, f, chamadas: () => chamadas, json: async (n: string, a: Record<string, unknown> = {}) => JSON.parse(((await f[n]!.executar(a))[0] as { texto: string }).texto) };
}

test('atlas_salvar grava pelo contexto, devolve a revisão e, já gravado, diz que não havia o que gravar', async () => {
  const { store, f, json, chamadas } = comGravacao();
  await f.atlas_notas!.executar({ mapa: 'algo' });
  assert.equal(store.sujo, true);
  const r = await json('atlas_salvar');
  assert.equal(r.salvo, true); assert.equal(r.revisao, 1);
  assert.equal(chamadas(), 1); assert.equal(store.sujo, false);
  const r2 = await json('atlas_salvar');
  assert.equal(r2.salvo, false); assert.match(r2.motivo, /nada a gravar/);
  assert.equal(chamadas(), 1);
});

test('atlas_salvar: sem mapa aberto e erro de gravação voltam como erro', async () => {
  const sem = montar(false);
  await assert.rejects(sem.f.atlas_salvar!.executar({}), /Não há mapa aberto/);
  const store = criarStore(criarMapa({ id: 'x', nome: 'X', agora: 1, largura: 10, altura: 10 }), { salvo: false });
  const f = Object.fromEntries(ferramentasDeEscrita({ store: () => store, repo: () => null, abrirMapa: async () => {}, salvar: async () => { throw new Error('o mapa foi alterado em outra aba'); } }).map(x => [x.nome, x]));
  await assert.rejects(f.atlas_salvar!.executar({}), /outra aba/);
});

test('atlas_desfazer desfaz N entradas e devolve os rótulos; histórico vazio e passos inválidos são erro', async () => {
  const { store, chamar, f } = montar();
  await assert.rejects(f.atlas_desfazer!.executar({}), /nada para desfazer/);
  await chamar('atlas_notas', { mapa: 'a' }); await chamar('atlas_notas', { mapa: 'b' }); await chamar('atlas_notas', { mapa: 'c' });
  assert.equal(store.historico.length, 3);
  const um = JSON.parse(((await f.atlas_desfazer!.executar({}))[0] as { texto: string }).texto);
  assert.deepEqual(um.desfeitos, ['IA: notas']); assert.equal(store.documento.notes, 'b');
  const dois = JSON.parse(((await f.atlas_desfazer!.executar({ passos: 5 }))[0] as { texto: string }).texto);
  assert.equal(dois.desfeitos.length, 2); assert.equal(dois.restantes, false);
  assert.equal(store.historico.length, 0);
  await assert.rejects(f.atlas_desfazer!.executar({ passos: 0 }), /passos/);
  await assert.rejects(f.atlas_desfazer!.executar({ passos: 21 }), /passos/);
  await assert.rejects(f.atlas_desfazer!.executar({ passos: 1.5 }), /passos/);
});

test('atlas_momento: água que baixa (acao e deixar) no esquema e nas referências', async () => {
  const poligono = [[1, 1], [8, 1], [8, 8]];
  const agua = { tipo: 'agua', poligono, material: 'agua.pantano', ms: 3000 };
  const props = (esquemaDoPasso().oneOf as { properties: Record<string, unknown>; required: string[] }[]).find(o => (o.properties.tipo as { const: string }).const === 'agua')!.properties;
  assert.deepEqual(props.acao, { enum: ['subir', 'baixar'] });
  assert.ok(props.deixar);
  const { chamar } = montar();
  await chamar('atlas_momento', { nome: 'Enxurrada', passos: [agua, { ...agua, acao: 'baixar', deixar: 'lama' }, { ...agua, acao: 'baixar' }] });
  await assert.rejects(chamar('atlas_momento', { nome: 'x', passos: [{ ...agua, acao: 'baixar', deixar: 'lama.inexistente' }] }), /Passo 1 \(agua\).*não existe/);
  await assert.rejects(chamar('atlas_momento', { nome: 'x', passos: [{ ...agua, acao: 'baixar', deixar: 'agua.lago' }] }), /Passo 1 \(agua\).*material de chão/);
  await assert.rejects(chamar('atlas_momento', { nome: 'x', passos: [{ ...agua, deixar: 'lama' }] }), /Passo 1 \(agua\).*só vale com acao/);
  await assert.rejects(chamar('atlas_momento', { nome: 'x', passos: [{ ...agua, acao: 'secar' }] }), /Passo 1/);
});

test('atlas_edificio monta 6 edifícios variados numa transação e desfaz de uma vez', async () => {
  const mapaGrande = criarMapa({ nome: 'Vila', largura: 110, altura: 110 });
  mapaGrande.style.genre = 'fantasia';
  const store = criarStore(mapaGrande);
  const f = Object.fromEntries(ferramentasDeEscrita({ store: () => store, repo: () => null, abrirMapa: async () => {} }).map(x => [x.nome, x]));
  const resp = ((await f.atlas_edificio!.executar({
    edificios: [
      { nome: 'Casa Sul', origem: [2, 2], frente: 's', forma: 'compacta', comodos: [{ tipo: 'sala', area: 14 }, { tipo: 'quarto', area: 9 }] },
      { nome: 'Taverna em L', origem: [14, 2], frente: 'o', forma: 'L', alpendre: true, comodos: [{ tipo: 'taverna', area: 32, principal: true }, { tipo: 'cozinha', area: 14 }, { tipo: 'deposito', area: 10 }] },
      { nome: 'Capela em T', origem: [32, 2], frente: 's', forma: 'T', comodos: [{ tipo: 'capela', area: 28, principal: true }, { tipo: 'oficina', area: 12 }, { tipo: 'sala', nome: 'Sacristia', area: 10 }] },
      { nome: 'Estalagem U', origem: [2, 22], frente: 'l', forma: 'U', comodos: [{ tipo: 'salao', area: 24, principal: true }, { tipo: 'cozinha', area: 14 }, { tipo: 'quarto', area: 12 }, { tipo: 'quarto', area: 12 }] },
      { nome: 'Quartel Linear', origem: [22, 24], frente: 'n', forma: 'linear', comodos: [{ tipo: 'salao', area: 28, principal: true }, { tipo: 'dormitorio', area: 18 }, { tipo: 'dormitorio', area: 18 }, { tipo: 'cozinha', area: 14 }, { tipo: 'deposito', area: 12 }] },
      { nome: 'Oficina Pátio', origem: [44, 24], frente: 'o', forma: 'patio', comodos: [{ tipo: 'oficina', area: 22, principal: true }, { tipo: 'loja', area: 16 }, { tipo: 'deposito', area: 12 }, { tipo: 'quarto', area: 10 }] },
    ],
    semente: 17,
  }))[0] as { texto: string }).texto;

  assert.match(resp, /Casa Sul:/);
  assert.match(resp, /Taverna em L:/);
  assert.match(resp, /Capela em T:/);
  assert.match(resp, /Estalagem U:/);
  assert.match(resp, /Quartel Linear:/);
  assert.match(resp, /Oficina Pátio:/);
  assert.equal(store.historico.length, 1);

  const errosEstruturais = (await import('../../src/authoring/revisao.ts')).revisarMapa(store.documento)
    .filter(a => a.regra === 'casas-iguais' || a.regra === 'comodo-sem-acesso' || a.regra === 'interior-vazio');
  assert.deepEqual(errosEstruturais, []);

  store.desfazer();
  assert.equal(Object.keys(store.documento.rooms).length, 0);
});

test('atlas_arranjo monta cemitério 15×10 m em quadras com desfazer único', async () => {
  const { store, chamar } = montar();
  const r = await chamar('atlas_arranjo', {
    padrao: 'fileiras',
    area: { retangulo: [5, 5, 20, 15] },
    itens: [
      { item: 'lapide', peso: 3, escala: [0.9, 1.1] },
      { item: 'cruz.pedra', peso: 2 },
      { item: 'tumulo', peso: 1 },
    ],
    espacamento: [1.6, 2.1],
    grupos: { tamanho: [4, 2], vazio: 1.6 },
    semente: 9,
  });
  assert.match(r, /item\(ns\) colocado\(s\)/);
  assert.match(r, /posição\(ões\) ignorada\(s\)/);
  assert.equal(store.historico.length, 1);
  assert.ok(Object.keys(store.documento.props).length >= 16);
  store.desfazer();
  assert.equal(Object.keys(store.documento.props).length, 0);
});

test('atlas_caminho traça trilha orgânica em ziguezague com borda e desfaz num passo', async () => {
  const { store, chamar } = montar();
  const r = await chamar('atlas_caminho', {
    caminhos: [{
      pontos: [[4, 4], [14, 10], [8, 20], [22, 26]],
      largura: [1.5, 3],
      material: 'terra',
      borda: { material: 'neve.pisada', largura: 0.7 },
      sulcos: true,
    }],
    semente: 5,
  });
  assert.match(r, /1 caminho\(s\) traçado\(s\)/);
  assert.equal(store.historico.length, 1);
  assert.ok(Object.values(store.documento.terrain.layers).some(l => l.material === 'terra'));
  assert.ok(Object.values(store.documento.terrain.layers).some(l => l.material === 'neve.pisada'));
  assert.ok(Object.values(store.documento.presence).some(p => p.brush === 'sulcos'));
  store.desfazer();
  assert.equal(Object.keys(store.documento.terrain.layers).length, 0);
  assert.equal(Object.keys(store.documento.presence).length, 0);
});

test('atlas_terreno aceita acao relevo e deriva escarpas', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_terreno', {
    operacoes: [{ acao: 'relevo', altura: -25, forma: { retangulo: [10, 0, 30, 20], irregular: 1.5 } }],
    semente: 3,
  });
  assert.ok(store.documento.terrain.relief);
  assert.ok(Object.values(store.documento.walls).some(w => w.source && 'reliefStep' in w.source));
});

test('atlas_andares e parâmetro andar constroem múltiplos andares com escadas ligadas', async () => {
  const { f, store, chamar } = montar();
  const r1 = await f.atlas_andares!.executar({ criar: [{ nome: 'Porão', order: -1 }, { nome: 'Sótão', order: 1 }] });
  const b1 = r1[1]!;
  const lista1 = JSON.parse(b1.tipo === 'texto' ? b1.texto : '') as { andares: { id: string | null; nome: string; ordem: number }[] };
  const poraoId = lista1.andares.find(a => a.ordem === -1)!.id!;
  const topoId = lista1.andares.find(a => a.ordem === 1)!.id!;
  assert.equal(store.documento.levels?.[poraoId]?.order, -1);

  await f.atlas_andares!.executar({ renomear: [{ id: topoId, nome: '1º andar' }] });
  assert.equal(store.documento.levels?.[topoId]?.name, '1º andar');

  await assert.rejects(f.atlas_andares!.executar({ criar: [{ nome: 'Zero', order: 0 }] }), /diferente de 0/);
  await assert.rejects(chamar('atlas_comodos', { andar: 'nao-existe', comodos: [{ rets: [[2, 2, 5, 5]], tipo: 'sala' }] }), /não existe/);

  // Mesmas coordenadas de prédio em 3 andares ficam isoladas por andar
  await chamar('atlas_comodos', { andar: poraoId, comodos: [{ rets: [[2, 2, 6, 6]], tipo: 'porao', nome: 'Subsolo' }] });
  await chamar('atlas_comodos', { andar: null, comodos: [{ rets: [[2, 2, 6, 6]], tipo: 'sala', nome: 'Salão' }] });
  await chamar('atlas_comodos', { andar: topoId, comodos: [{ rets: [[2, 2, 6, 6]], tipo: 'quarto', nome: 'Quarto' }] });

  assert.equal(Object.values(store.documento.rooms).filter(r => r.levelId === poraoId).length, 1);
  assert.equal(Object.values(store.documento.rooms).filter(r => r.levelId === null).length, 1);
  assert.equal(Object.values(store.documento.rooms).filter(r => r.levelId === topoId).length, 1);

  await chamar('atlas_portas', { andar: null, portas: [{ perto: [6, 9] }] });
  const abTerreo = Object.values(store.documento.openings);
  assert.equal(abTerreo.length, 1);
  assert.equal(store.documento.walls[abTerreo[0]!.wallId]!.levelId ?? null, null);

  await chamar('atlas_portas', { andar: topoId, portas: [{ perto: [6, 9] }] });
  assert.equal(Object.values(store.documento.openings).length, 2);
  const abTopo = Object.values(store.documento.openings).find(a => a.id !== abTerreo[0]!.id)!;
  assert.equal(store.documento.walls[abTopo.wallId]!.levelId, topoId);

  // Escadas em porão -> térreo e térreo -> 1º andar
  await chamar('atlas_objetos', {
    andar: poraoId,
    objetos: [{ item: 'escada.caracol', pos: [4.5, 4.5], escada: { leva: null, posicao: [4.5, 4.5] } }],
  });
  await chamar('atlas_objetos', {
    andar: topoId,
    objetos: [{ item: 'escada.caracol', pos: [4.5, 4.5], escada: { leva: null } }],
  });
  const escPorao = Object.values(store.documento.props).find(p => p.levelId === poraoId)!;
  assert.equal(escPorao.interaction?.kind, 'stairs');
  assert.equal(escPorao.interaction?.toLevel, null);
  assert.deepEqual(escPorao.interaction?.toPosition, [4.5, 4.5]);

  // Luz, presença e região no porão carregam levelId
  await chamar('atlas_luzes', { andar: poraoId, luzes: [{ pos: [5, 5], preset: 'tocha' }] });
  await chamar('atlas_presenca', { andar: poraoId, pincel: 'mofo', forma: { disco: [5, 5], raio: 2 } });
  await chamar('atlas_regioes', { andar: poraoId, regioes: [{ tipo: 'note', poligono: [[3, 3], [6, 3], [6, 6], [3, 6]], texto: 'Subsolo' }] });
  assert.equal(Object.values(store.documento.lights)[0]!.levelId, poraoId);
  assert.equal(Object.values(store.documento.presence)[0]!.levelId, poraoId);
  assert.equal(Object.values(store.documento.regions)[0]!.levelId, poraoId);
});

test('atlas_edificio aceita rotacao em radianos e gera cômodos outline com aberturas e mobília', async () => {
  const { chamar, store } = montar();
  await chamar('atlas_mapa_criar', { nome: 'Oblíquo', largura: 60, altura: 60 });
  const res = await chamar('atlas_edificio', {
    edificios: [{
      nome: 'Cabana Oblíqua',
      origem: [6, 6],
      frente: 's',
      forma: 'L',
      alpendre: true,
      rotacao: 0.28,
      telhado: 'choupana',
      comodos: [
        { tipo: 'sala', area: 18, principal: true },
        { tipo: 'quarto', area: 10 },
      ],
    }],
  });
  assert.match(res, /Cabana Oblíqua/);
  assert.doesNotMatch(res, /\(erro\)/);
  const salas = Object.values(store.documento.rooms);
  assert.equal(salas.length, 3);
  for (const s of salas) {
    assert.ok(s.outline && s.outline.length >= 4);
  }
  assert.ok(Object.keys(store.documento.openings).length >= 2);
  assert.ok(Object.keys(store.documento.props).length >= 2);
});

test('atlas_portas e atlas_objetos criam transições entre mapas e resumirMapa inclui transicao', async () => {
  const { store, chamar } = montar();
  await chamar('atlas_comodos', {
    comodos: [{ rets: [[2, 2, 6, 6]], tipo: 'sala', nome: 'Entrada da Caverna' }],
  });

  await chamar('atlas_portas', {
    portas: [{
      perto: [6, 9],
      tipo: 'door',
      transicao: {
        mapa: 'mapa-taverna',
        entrada: 'porta-principal',
        andar: null,
        posicao: [4.5, 3.9],
      },
    }],
  });

  await chamar('atlas_objetos', {
    objetos: [{
      item: 'alcapao',
      pos: [6, 6],
      escada: {
        mapa: 'masmorra-subterranea',
        entrada: 'escada-entrada',
        leva: 'nivel-1',
        posicao: [10, 12],
      },
    }],
  });

  const doc = store.documento;
  validarMapa(doc);

  const abertura = Object.values(doc.openings)[0]!;
  assert.deepEqual(abertura.transition, {
    toMapId: 'mapa-taverna',
    toTargetId: 'porta-principal',
    toLevel: null,
    toPosition: [4.5, 3.9],
  });

  const alcapao = Object.values(doc.props)[0]!;
  assert.equal(alcapao.interaction?.kind, 'stairs');
  assert.equal(alcapao.interaction?.toMapId, 'masmorra-subterranea');
  assert.equal(alcapao.interaction?.toTargetId, 'escada-entrada');
  assert.equal(alcapao.interaction?.toLevel, 'nivel-1');
  assert.deepEqual(alcapao.interaction?.toPosition, [10, 12]);

  const resumo = resumirMapa(doc) as {
    transicoes?: { id: string; colecao: string; transicao: { mapa: string; entrada?: string; andar?: string | null } }[];
    objetos: { fonte: string; transicao?: { mapa: string; entrada?: string; andar?: string | null } }[];
  };
  assert.ok(Array.isArray(resumo.transicoes));
  assert.equal(resumo.transicoes!.length, 2);
  assert.deepEqual(
    resumo.transicoes!.find(t => t.colecao === 'openings')?.transicao,
    { mapa: 'mapa-taverna', entrada: 'porta-principal', andar: null, posicao: [4.5, 3.9] },
  );
  assert.deepEqual(
    resumo.objetos.find(o => o.fonte === 'alcapao')?.transicao,
    { mapa: 'masmorra-subterranea', entrada: 'escada-entrada', andar: 'nivel-1', posicao: [10, 12] },
  );
});


test('atlas_mapa_receber: grava um mapa pronto como novo e nunca por cima de um que existe', async () => {
  const salvos: string[] = [], existentes = new Set(['ja-existe']);
  const f = ferramentasDeEscrita({ store: () => null, repo: () => ({ salvar: async (m: any) => { salvos.push(m.id); return m; } }) as any, abrirMapa: async () => {}, existe: async (id: string) => existentes.has(id) }).find(x => x.nome === 'atlas_mapa_receber')!;
  await f.executar({ mapa: criarMapa({ id: 'novo', nome: 'Novo' }) });
  assert.deepEqual(salvos, ['novo']);
  await assert.rejects(async () => f.executar({ mapa: criarMapa({ id: 'ja-existe' }) }), /nada foi gravado/);
  await assert.rejects(async () => f.executar({ mapa: { schema: 'outro' } }));
  assert.deepEqual(salvos, ['novo']);
});
