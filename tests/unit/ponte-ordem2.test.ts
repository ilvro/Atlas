import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  CAMINHO_REGRAS_ORDEM2_PADRAO,
  CATALOGOS_ORDEM2,
  consultarOrdem2,
  lerTopicosOrdem2,
} from '../../scripts/ponte/ordem2.ts';
import {
  CAMINHO_CATALOGO_BASE_PADRAO,
  EXECUTOR,
  FERRAMENTA_CARREGAR,
  chamarFerramenta,
  conectarNaPonte,
  listarFerramentas,
} from '../../scripts/ponte/mcp.ts';
import { ehSempre } from '../../scripts/ponte/niveis.ts';
import type { FerramentaDoApp } from '../../scripts/ponte/protocolo.ts';

test('ordem2: tópicos reais têm resumo e tamanho enxuto', () => {
  const topicos = lerTopicosOrdem2(CAMINHO_REGRAS_ORDEM2_PADRAO);
  const nomes = topicos.map(t => t.nome);
  for (const esperado of [
    'ameacas',
    'combate',
    'criacao',
    'dano-lesoes-traumas',
    'esconderijo',
    'investigacao',
    'pavor-relacoes',
    'perseguicao',
    'testes',
  ]) {
    assert.ok(nomes.includes(esperado), `tópico ausente: ${esperado}`);
  }
  for (const t of topicos) {
    assert.match(t.texto.split('\n', 1)[0]!, /^> resumo: .+/, `${t.nome} sem resumo`);
    assert.ok(Buffer.byteLength(t.texto) < 6000, `${t.nome} grande demais (${Buffer.byteLength(t.texto)} bytes)`);
  }
});

test('ordem2: sem argumentos devolve índice compacto (< 2 KB)', async () => {
  const r = await consultarOrdem2({});
  assert.equal(r.isError, undefined);
  const texto = r.content[0]!.text;
  assert.match(texto, /Índice do Sistema Ordem 2/);
  assert.match(texto, /`esconderijo`/);
  assert.match(texto, /`perseguicao`/);
  assert.match(texto, /vocacoes/);
  assert.ok(Buffer.byteLength(texto) < 2048, `índice grande demais: ${Buffer.byteLength(texto)} bytes`);
});

test('ordem2: consulta por tópico único, lista e erro em tópico inexistente', async () => {
  const r1 = await consultarOrdem2({ topico: 'esconderijo' });
  assert.equal(r1.isError, undefined);
  assert.match(r1.content[0]!.text, /Sopro na nuca/);
  assert.match(r1.content[0]!.text, /Chamar Atenção/);

  const r2 = await consultarOrdem2({ topico: ['perseguicao', 'pavor-relacoes'] });
  assert.equal(r2.isError, undefined);
  assert.match(r2.content[0]!.text, /Recuperar Fôlego/);
  assert.match(r2.content[0]!.text, /Abraçando o Pavor/);

  const rErr = await consultarOrdem2({ topico: 'nao-existe' });
  assert.equal(rErr.isError, true);

  const rTooMany = await consultarOrdem2({ topico: ['testes', 'combate', 'criacao', 'ameacas'] });
  assert.equal(rTooMany.isError, true);
});

test('ordem2: consulta catálogo do Dossiê em modo compacto e com busca detalhada', async () => {
  const rComp = await consultarOrdem2({ catalogo: 'vocacoes', limite: 5 });
  assert.equal(rComp.isError, undefined);
  const txtComp = rComp.content[0]!.text;
  assert.match(txtComp, /Modo compacto|Mostrando 5/);
  assert.ok(Buffer.byteLength(txtComp) < 2500, 'modo compacto deve ser enxuto');

  const rBusca = await consultarOrdem2({ catalogo: 'vocacoes', busca: 'policial' });
  assert.equal(rBusca.isError, undefined);
  assert.match(rBusca.content[0]!.text, /Policial/i);

  const rAmeaca = await consultarOrdem2({ catalogo: 'ameacas_presets', busca: 'aughisk' });
  assert.equal(rAmeaca.isError, undefined);
  assert.match(rAmeaca.content[0]!.text, /Aughisk/i);

  const rInvalido = await consultarOrdem2({ catalogo: 'inexistente' });
  assert.equal(rInvalido.isError, true);
  assert.ok(CATALOGOS_ORDEM2.length >= 10);
});

test('ordem2: busca global encontra tanto regras quanto itens de catálogo (sem acento)', async () => {
  const r = await consultarOrdem2({ busca: 'pavor' });
  assert.equal(r.isError, undefined);
  const texto = r.content[0]!.text;
  assert.match(texto, /## Regras/);
  assert.match(texto, /pavor-relacoes/);
});

test('ordem2: fica sob demanda fora de SEMPRE e funciona via plataforma_executar sem ponte aberta', async () => {
  assert.equal(ehSempre('ordem2_consultar'), false);

  const base = JSON.parse(fs.readFileSync(CAMINHO_CATALOGO_BASE_PADRAO, 'utf8')) as FerramentaDoApp[];
  const listadas = listarFerramentas(base, []);
  const nomesListados = listadas.map(f => f.name);
  assert.equal(nomesListados.includes('ordem2_consultar'), false, 'ordem2_consultar não deve entrar no tools/list');

  const carregar = listadas.find(f => f.name === FERRAMENTA_CARREGAR)!;
  assert.match(carregar.description, /ordem2_consultar/);

  const ponta = conectarNaPonte({
    url: 'ws://127.0.0.1:1/__ponte',
    lerToken: () => { throw new Error('offline'); },
    arquivoDoCatalogoBase: CAMINHO_CATALOGO_BASE_PADRAO,
  });
  try {
    const resp = await chamarFerramenta(ponta, EXECUTOR, {
      ferramenta: 'ordem2_consultar',
      args: { topico: 'esconderijo' },
    });
    assert.equal(resp.isError, undefined);
    assert.equal(resp.content[0]!.type, 'text');
    assert.match((resp.content[0] as { type: 'text'; text: string }).text, /Teste de Esconderijo/);
  } finally {
    ponta.fechar();
  }
});
