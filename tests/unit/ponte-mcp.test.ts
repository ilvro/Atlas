import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { WebSocket } from 'ws';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ToolListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';
import { criarPonte } from '../../scripts/ponte/servidor.ts';
import { criarServidorMcp, lerGuia, converterConteudo, anotacoesDaFerramenta, ehLeitura, SEM_PONTE, CAMINHO_CATALOGO_BASE_PADRAO, type McpOpcoes, FERRAMENTAS_INTERNAS_OCULTAS } from '../../scripts/ponte/mcp.ts';
import { gerarCatalogoBase, ferramentasDoAtlasDoCodigo, ferramentasDoIrmaoDoCodigo, IRMAOS_DO_CATALOGO, pastaDoIrmao, FERRAMENTAS_LOCAIS_CATALOGO } from '../../scripts/ponte/catalogo.ts';

const esperar = async (cond: () => boolean | Promise<boolean>, ms = 3000) => {
  const fim = Date.now() + ms;
  while (!(await cond())) { if (Date.now() > fim) throw new Error('tempo esgotado'); await new Promise(r => setTimeout(r, 10)); }
};

async function subirPonte() {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ponte-mcp-'));
  const servidor = http.createServer((_q, s) => s.end('ok'));
  await new Promise<void>(r => servidor.listen(0, '127.0.0.1', r));
  const porta = (servidor.address() as AddressInfo).port;
  const origem = `http://127.0.0.1:${porta}`;
  const ponte = criarPonte({ origem, pastaDoToken: pasta });
  servidor.on('upgrade', (req, socket, cabeca) => { if (!ponte.aceitar(req, socket, cabeca)) socket.destroy(); });
  return { pasta, origem, porta, ponte, servidor, url: `ws://127.0.0.1:${porta}/__ponte` };
}

async function clienteMcp(url: string, lerToken: () => string, arquivoDoCache?: string, extras?: Partial<McpOpcoes>) {
  const cache = arquivoDoCache ?? path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-test-')), 'ferramentas.json');
  const basePadraoVazia = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-test-base-')), 'catalogo-base.json');
  const { server, ponta, fechar } = criarServidorMcp({
    url,
    lerToken,
    arquivoDoCache: cache,
    arquivoDoCatalogoBase: extras?.arquivoDoCatalogoBase ?? basePadraoVazia,
    atrasosMs: [20],
    ...extras,
  });
  const client = new Client({ name: 't', version: '0' });
  let mudancas = 0;
  client.setNotificationHandler(ToolListChangedNotificationSchema, () => { mudancas++; });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return { client, ponta, mudancas: () => mudancas, fechar: async () => { await fechar(); await client.close(); } };
}

const LOCAIS = ['ponte_estado', 'plataforma_guia', 'plataforma_ferramentas', 'plataforma_executar', 'plataforma_executar_destrutiva'];
const textoDe = (r: any) => r.content.map((c: any) => c.text ?? '').join('');

test('converterConteudo converte texto e imagem', () => {
  assert.deepEqual(converterConteudo({ tipo: 'texto', texto: 'oi' }), { type: 'text', text: 'oi' });
  assert.deepEqual(converterConteudo({ tipo: 'imagem', dados: 'AA', mime: 'image/png' }), { type: 'image', data: 'AA', mimeType: 'image/png' });
});

test('anotações MCP: readOnlyHint nas de leitura e destructiveHint: false nas de criar', () => {
  assert.deepEqual(anotacoesDaFerramenta('ponte_estado'), { readOnlyHint: true });
  assert.deepEqual(anotacoesDaFerramenta('mesa_campanha_atual'), { readOnlyHint: true });
  assert.deepEqual(anotacoesDaFerramenta('atlas_catalogo'), { readOnlyHint: true });
  assert.deepEqual(anotacoesDaFerramenta('campanha_listar'), { readOnlyHint: true });
  assert.deepEqual(anotacoesDaFerramenta('campanha_ler'), { readOnlyHint: true });
  assert.deepEqual(anotacoesDaFerramenta('campanha_entidade_ler'), { readOnlyHint: true });
  assert.deepEqual(anotacoesDaFerramenta('campanha_sessao_ler'), { readOnlyHint: true });
  assert.deepEqual(anotacoesDaFerramenta('atlas_mapas_listar'), { readOnlyHint: true });
  assert.deepEqual(anotacoesDaFerramenta('atlas_mapa_ler'), { readOnlyHint: true });
  assert.deepEqual(anotacoesDaFerramenta('atlas_o_que_vejo'), { readOnlyHint: true });
  assert.deepEqual(anotacoesDaFerramenta('atlas_ver_mapa'), { readOnlyHint: true });
  assert.equal(ehLeitura('atelie_documento_ver'), true);
  assert.deepEqual(anotacoesDaFerramenta('atelie_documento_ver'), { readOnlyHint: true });
  assert.deepEqual(anotacoesDaFerramenta('atlas_remover'), { destructiveHint: true });
  assert.deepEqual(anotacoesDaFerramenta('atlas_abrir'), { readOnlyHint: false, destructiveHint: false });
  assert.deepEqual(anotacoesDaFerramenta('mesa_abrir_apps'), { readOnlyHint: false, destructiveHint: false });
  assert.deepEqual(anotacoesDaFerramenta('atlas_momento_testar'), { readOnlyHint: false, destructiveHint: false });
  assert.deepEqual(anotacoesDaFerramenta('atlas_mapa_criar'), { destructiveHint: false });
  assert.deepEqual(anotacoesDaFerramenta('mesa_entidade_criar'), { destructiveHint: false });
  assert.deepEqual(anotacoesDaFerramenta('atlas_terreno'), {});
  assert.deepEqual(anotacoesDaFerramenta('atlas_comodos'), {});
});

test('aviso de armazenamentos diferentes: mesmo id não avisa; ids diferentes avisam em ponte_estado e no resultado; sem armazenamento não avisa falso', async () => {
  const p = await subirPonte();
  const token = () => fs.readFileSync(path.join(p.pasta, 'token'), 'utf8').trim();
  const mcp = await clienteMcp(p.url, token);

  const uaFirefox = 'Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0';
  const uaWebkit = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15 WebKitGTK/2.44.0';

  // Caso 1: Dois registros com o mesmo id não avisam
  const abaMesa = new WebSocket(p.url, { origin: p.origem, headers: { 'user-agent': uaFirefox } });
  const abaAtlas = new WebSocket(p.url, { origin: p.origem, headers: { 'user-agent': uaWebkit } });
  const responder = (ws: WebSocket, resposta: string) => {
    ws.on('message', d => {
      const m = JSON.parse(String(d));
      if (m.tipo === 'chamar') ws.send(JSON.stringify({ tipo: 'resultado', id: m.id, ok: true, conteudo: [{ tipo: 'texto', texto: resposta }] }));
    });
  };
  responder(abaMesa, 'mesa ok');
  responder(abaAtlas, 'atlas ok');

  try {
    await Promise.all([
      new Promise<void>(r => abaMesa.once('open', () => r())),
      new Promise<void>(r => abaAtlas.once('open', () => r())),
    ]);

    abaMesa.send(JSON.stringify({
      tipo: 'registrar', app: 'mesa', titulo: 'Mesa',
      armazenamento: 'mesmo-id',
      ferramentas: [{ nome: 'mesa_ver', descricao: 'ver', esquema: { type: 'object' } }],
    }));
    abaAtlas.send(JSON.stringify({
      tipo: 'registrar', app: 'atlas', titulo: 'Atlas',
      armazenamento: 'mesmo-id',
      ferramentas: [{ nome: 'atlas_ver', descricao: 'ver', esquema: { type: 'object' } }],
    }));

    await esperar(() => mcp.ponta.ativas().length === 2);
    const estadoMesmoId = textoDe(await mcp.client.callTool({ name: 'ponte_estado', arguments: {} }));
    assert.match(estadoMesmoId, /mesa: Firefox/);
    assert.match(estadoMesmoId, /atlas: app da Mesa \(WebKit\)/);
    assert.doesNotMatch(estadoMesmoId, /lugares com dados separados/);

    const resMesmoId = await mcp.client.callTool({ name: 'atlas_ver', arguments: {} });
    assert.equal(textoDe(resMesmoId), 'atlas ok');

    // Caso 2: Mesa e Atlas com ids diferentes geram o aviso no ponte_estado e no resultado
    abaAtlas.send(JSON.stringify({
      tipo: 'registrar', app: 'atlas', titulo: 'Atlas',
      armazenamento: 'outro-id',
      ferramentas: [{ nome: 'atlas_ver', descricao: 'ver', esquema: { type: 'object' } }],
    }));

    await esperar(async () => /lugares com dados separados/.test(textoDe(await mcp.client.callTool({ name: 'ponte_estado', arguments: {} }))));
    const estadoSeparado = textoDe(await mcp.client.callTool({ name: 'ponte_estado', arguments: {} }));
    assert.match(estadoSeparado, /Mesa e Atlas estão em lugares com dados separados: mesa: Firefox; atlas: app da Mesa \(WebKit\); feche um deles\./);

    const resSeparado = await mcp.client.callTool({ name: 'atlas_ver', arguments: {} });
    assert.match(textoDe(resSeparado), /^Mesa e Atlas estão em lugares com dados separados: mesa: Firefox; atlas: app da Mesa \(WebKit\); feche um deles\.\n\natlas ok$/);

    // Caso 3: Cliente sem armazenamento é tratado como lugar desconhecido, sem aviso falso
    abaMesa.send(JSON.stringify({
      tipo: 'registrar', app: 'mesa', titulo: 'Mesa',
      ferramentas: [{ nome: 'mesa_ver', descricao: 'ver', esquema: { type: 'object' } }],
    }));

    await esperar(async () => !/lugares com dados separados/.test(textoDe(await mcp.client.callTool({ name: 'ponte_estado', arguments: {} }))));
    const estadoSemArm = textoDe(await mcp.client.callTool({ name: 'ponte_estado', arguments: {} }));
    assert.doesNotMatch(estadoSemArm, /lugares com dados separados/);
    const resSemArm = await mcp.client.callTool({ name: 'atlas_ver', arguments: {} });
    assert.equal(textoDe(resSemArm), 'atlas ok');
  } finally {
    abaMesa.terminate();
    abaAtlas.terminate();
    await mcp.fechar();
    p.ponte.fechar();
    p.servidor.closeAllConnections();
    p.servidor.close();
  }
});

test('sem ponte: só ponte_estado, com a explicação', async () => {
  const mcp = await clienteMcp('ws://127.0.0.1:1/__ponte', () => { throw new Error('sem token'); });
  try {
    const { tools } = await mcp.client.listTools();
    assert.deepEqual(tools.map(t => t.name), LOCAIS);
    const r = await mcp.client.callTool({ name: 'ponte_estado', arguments: {} });
    assert.match(textoDe(r), /npm run mesa-dev/);
    assert.equal(textoDe(r), SEM_PONTE);
    const x: any = await mcp.client.callTool({ name: 'atlas_x', arguments: {} });
    assert.equal(x.isError, true);
  } finally { await mcp.fechar(); }
});

test('catálogo estável: abrir e fechar aba não muda tools/list nem notifica; erro com endereço; ferramenta removida sai', async () => {
  const p = await subirPonte();
  const token = () => fs.readFileSync(path.join(p.pasta, 'token'), 'utf8').trim();
  const cache = path.join(p.pasta, 'ferramentas.json');
  const mcp = await clienteMcp(p.url, token, cache);
  let aba = new WebSocket(p.url, { origin: p.origem });
  aba.on('error', () => {});
  aba.on('message', d => {
    const m = JSON.parse(String(d));
    if (m.tipo !== 'chamar') return;
    if (m.ferramenta === 'atlas_ver_mapa') aba.send(JSON.stringify({ tipo: 'resultado', id: m.id, ok: true, conteudo: [{ tipo: 'texto', texto: 'oi' }, { tipo: 'imagem', dados: 'AA==', mime: 'image/png' }] }));
    else if (m.ferramenta === 'atlas_mapa_criar') aba.send(JSON.stringify({ tipo: 'resultado', id: m.id, ok: true, conteudo: [{ tipo: 'texto', texto: 'criado' }] }));
    else aba.send(JSON.stringify({ tipo: 'resultado', id: m.id, ok: false, erro: 'deu ruim' }));
  });
  try {
    await new Promise<void>(r => aba.once('open', () => r()));
    aba.send(JSON.stringify({ tipo: 'registrar', app: 'atlas', titulo: 'Atlas', ferramentas: [
      { nome: 'atlas_ver_mapa', descricao: 'vê', esquema: { type: 'object', properties: {} } },
      { nome: 'atlas_mapa_criar', descricao: 'cria', esquema: { type: 'object' } },
    ] }));
    await esperar(() => mcp.mudancas() === 1);
    const { tools } = await mcp.client.listTools();
    assert.deepEqual(tools.map(t => t.name), [...LOCAIS, 'atlas_ver_mapa', 'atlas_mapa_criar']);
    assert.equal(tools.find(t => t.name === 'atlas_ver_mapa')?.annotations?.readOnlyHint, true);
    assert.equal(tools.find(t => t.name === 'atlas_mapa_criar')?.annotations?.destructiveHint, false);
    assert.match(textoDe(await mcp.client.callTool({ name: 'ponte_estado', arguments: {} })), /atlas.*\(2 ferramentas\)/);

    // Chama com sucesso
    const ok: any = await mcp.client.callTool({ name: 'atlas_ver_mapa', arguments: {} });
    assert.deepEqual(ok.content, [{ type: 'text', text: 'oi' }, { type: 'image', data: 'AA==', mimeType: 'image/png' }]);

    // Fecha a aba do Atlas: listTools não muda nem notifica!
    const mudancasAntes = mcp.mudancas();
    aba.close();
    await new Promise(r => setTimeout(r, 60));
    assert.equal(mcp.mudancas(), mudancasAntes);
    const toolsDepoisDeFechar = (await mcp.client.listTools()).tools;
    assert.deepEqual(toolsDepoisDeFechar.map(t => t.name), [...LOCAIS, 'atlas_ver_mapa', 'atlas_mapa_criar']);

    // Chamar ferramenta de app fechado devolve erro com endereço
    const erroFechado: any = await mcp.client.callTool({ name: 'atlas_ver_mapa', arguments: {} });
    assert.equal(erroFechado.isError, true);
    assert.equal(textoDe(erroFechado), `O Atlas não está aberto. Abra-o em http://127.0.0.1:${p.porta}/Atlas/ (ou peça mesa_abrir_apps) e tente de novo. (não há aba da Mesa aberta para abri-lo)`);

    // Reabre a aba com ferramenta nova: notifica uma vez
    aba = new WebSocket(p.url, { origin: p.origem });
    aba.on('error', () => {});
    await new Promise<void>(r => aba.once('open', () => r()));
    aba.send(JSON.stringify({ tipo: 'registrar', app: 'atlas', titulo: 'Atlas', ferramentas: [
      { nome: 'atlas_ver_mapa', descricao: 'vê', esquema: { type: 'object', properties: {} } },
      { nome: 'atlas_mapa_criar', descricao: 'cria', esquema: { type: 'object' } },
      { nome: 'atlas_novo', descricao: 'novo', esquema: { type: 'object' } },
    ] }));
    await esperar(() => mcp.mudancas() === 2);
    // atlas_novo não é SEMPRE: fica fora do tools/list e entra no índice de plataforma_ferramentas.
    const depoisDeNova = (await mcp.client.listTools()).tools;
    assert.deepEqual(depoisDeNova.map(t => t.name), [...LOCAIS, 'atlas_ver_mapa', 'atlas_mapa_criar']);
    assert.match(depoisDeNova.find(t => t.name === 'plataforma_ferramentas')?.description ?? '', /atlas_novo \(novo\)/);

    // Registrar as mesmas ferramentas de novo (ex.: recarregar ou focar aba) não notifica
    aba.send(JSON.stringify({ tipo: 'registrar', app: 'atlas', titulo: 'Atlas', ferramentas: [
      { nome: 'atlas_ver_mapa', descricao: 'vê', esquema: { type: 'object', properties: {} } },
      { nome: 'atlas_mapa_criar', descricao: 'cria', esquema: { type: 'object' } },
      { nome: 'atlas_novo', descricao: 'novo', esquema: { type: 'object' } },
    ] }));
    await new Promise(r => setTimeout(r, 60));
    assert.equal(mcp.mudancas(), 2);

    // Ferramenta removida do código: sai do cache quando o app dela se registra sem ela
    aba.send(JSON.stringify({ tipo: 'registrar', app: 'atlas', titulo: 'Atlas', ferramentas: [
      { nome: 'atlas_ver_mapa', descricao: 'vê', esquema: { type: 'object', properties: {} } },
    ] }));
    await esperar(() => mcp.mudancas() === 3);
    const depoisDeRemover = (await mcp.client.listTools()).tools;
    assert.deepEqual(depoisDeRemover.map(t => t.name), [...LOCAIS, 'atlas_ver_mapa']);
    assert.doesNotMatch(depoisDeRemover.find(t => t.name === 'plataforma_ferramentas')?.description ?? '', /atlas_novo/);
  } finally {
    aba.terminate();
    await mcp.fechar();
    p.ponte.fechar();
    p.servidor.closeAllConnections();
    p.servidor.close();
  }
});

test('o cache sobrevive a reiniciar o MCP', async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ponte-mcp-cache-'));
  const cache = path.join(pasta, 'ferramentas.json');
  fs.writeFileSync(cache, JSON.stringify([
    { nome: 'atlas_guardada', descricao: 'persistida', esquema: { type: 'object' }, app: 'atlas' },
  ], null, 2));

  const mcp = await clienteMcp('ws://127.0.0.1:1/__ponte', () => { throw new Error('sem token'); }, cache);
  try {
    const { tools } = await mcp.client.listTools();
    // sob demanda: fora do tools/list, mas no índice
    assert.deepEqual(tools.map(t => t.name), LOCAIS);
    assert.match(tools.find(t => t.name === 'plataforma_ferramentas')?.description ?? '', /atlas_guardada \(persistida\)/);
  } finally {
    await mcp.fechar();
  }
});

test('reconecta relendo o token quando a ponte reinicia', async () => {
  const p1 = await subirPonte();
  const mcp = await clienteMcp(p1.url, () => { throw new Error('x'); });
  await mcp.fechar();
  // Segunda rodada: ponte cai e volta na mesma porta com token novo.
  const pasta = p1.pasta;
  const mcp2 = await clienteMcp(p1.url, () => fs.readFileSync(path.join(pasta, 'token'), 'utf8').trim());
  try {
    await esperar(() => mcp2.ponta.conectada());
    p1.ponte.fechar();
    p1.servidor.closeAllConnections();
    await new Promise<void>(r => p1.servidor.close(() => r()));
    const ponte2 = criarPonte({ origem: p1.origem, pastaDoToken: pasta });
    const servidor2 = http.createServer();
    servidor2.on('upgrade', (req, socket, cabeca) => { if (!ponte2.aceitar(req, socket, cabeca)) socket.destroy(); });
    await new Promise<void>(r => servidor2.listen(p1.porta, '127.0.0.1', r));
    try {
      let estado = '';
      const fim = Date.now() + 3000;
      while (!/Ponte conectada/.test(estado) && Date.now() < fim) {
        estado = textoDe(await mcp2.client.callTool({ name: 'ponte_estado', arguments: {} }));
        await new Promise(r => setTimeout(r, 20));
      }
      assert.match(estado, /Ponte conectada/);
    } finally { ponte2.fechar(); servidor2.closeAllConnections(); servidor2.close(); }
  } finally { await mcp2.fechar(); }
});

test('dono estável: Atlas e Mesa registram campanha_listar em ordens diferentes, o dono é sempre mesa e não sai list_changed', async () => {
  const p = await subirPonte();
  const token = () => fs.readFileSync(path.join(p.pasta, 'token'), 'utf8').trim();
  const cache = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-estavel-')), 'ferramentas.json');
  const mcp = await clienteMcp(p.url, token, cache);

  const abrirAba = (app: string) => {
    const ws = new WebSocket(p.url, { origin: p.origem });
    return new Promise<WebSocket>((res) => {
      ws.once('open', () => {
        ws.send(JSON.stringify({
          tipo: 'registrar', app, titulo: app,
          ferramentas: [{ nome: 'campanha_listar', descricao: 'listar campanhas', esquema: { type: 'object' } }],
        }));
        res(ws);
      });
    });
  };

  try {
    await esperar(() => mcp.ponta.conectada());
    // Abre ambas as abas: Atlas primeiro, depois Mesa
    const abaAtlas = await abrirAba('atlas');
    const abaMesa = await abrirAba('mesa');

    await esperar(() => mcp.ponta.apps()['atlas'] !== undefined && mcp.ponta.apps()['mesa'] !== undefined);

    const ferramentas1 = (await mcp.client.listTools()).tools;
    const dono1 = mcp.ponta.catalogo().find(f => f.nome === 'campanha_listar')?.app;
    assert.equal(dono1, 'mesa');
    assert.equal(ferramentas1.find(t => t.name === 'campanha_listar')?.description, 'listar campanhas');

    const mudancasAntes = mcp.mudancas();

    // Inverte a ordem de foco entre Atlas e Mesa (o que antes fazia oscilar a ordem no m.lista)
    abaAtlas.send(JSON.stringify({ tipo: 'foco' }));
    await new Promise(r => setTimeout(r, 60));

    const dono2 = mcp.ponta.catalogo().find(f => f.nome === 'campanha_listar')?.app;
    assert.equal(dono2, 'mesa');
    // Não emitiu list_changed pois o catálogo permaneceu idêntico e estável
    assert.equal(mcp.mudancas(), mudancasAntes);

    abaMesa.send(JSON.stringify({ tipo: 'foco' }));
    await new Promise(r => setTimeout(r, 60));

    const dono3 = mcp.ponta.catalogo().find(f => f.nome === 'campanha_listar')?.app;
    assert.equal(dono3, 'mesa');
    assert.equal(mcp.mudancas(), mudancasAntes);

    abaAtlas.terminate();
    abaMesa.terminate();
  } finally {
    await mcp.fechar();
    p.ponte.fechar();
    p.servidor.closeAllConnections();
    p.servidor.close();
  }
});

test('erros de conexão: token errado cita o token e sem servidor cita o atalho do desktop', async () => {
  const p = await subirPonte();
  // Token errado
  const mcpTokenErrado = await clienteMcp(p.url, () => 'token-invalido-errado');
  try {
    await esperar(() => mcpTokenErrado.ponta.motivo() === 'token-invalido');
    const r1 = await mcpTokenErrado.client.callTool({ name: 'ponte_estado', arguments: {} });
    assert.match(textoDe(r1), /recusou o token/);
  } finally {
    await mcpTokenErrado.fechar();
    p.ponte.fechar();
    p.servidor.closeAllConnections();
    p.servidor.close();
  }

  // Sem servidor
  const mcpSemServidor = await clienteMcp('ws://127.0.0.1:1/__ponte', () => 'qualquer-token');
  try {
    const r2 = await mcpSemServidor.client.callTool({ name: 'ponte_estado', arguments: {} });
    assert.match(textoDe(r2), /atalho do app de desktop/);
  } finally {
    await mcpSemServidor.fechar();
  }
});

test('prazo de chamada: escrita avisa que a operação pode ter sido feita; leitura recebe mensagem curta; resposta tardia é ignorada', async () => {
  const p = await subirPonte();
  const token = () => fs.readFileSync(path.join(p.pasta, 'token'), 'utf8').trim();
  const mcp = await clienteMcp(p.url, token, undefined, { prazoMs: 40 });
  const aba = new WebSocket(p.url, { origin: p.origem });
  aba.on('error', () => {});
  aba.on('message', d => {
    const m = JSON.parse(String(d));
    if (m.tipo === 'chamar' && m.ferramenta === 'atlas_mapa_criar') {
      setTimeout(() => {
        aba.send(JSON.stringify({ tipo: 'resultado', id: m.id, ok: true, conteudo: [{ tipo: 'texto', texto: 'criado atrasado' }] }));
      }, 80);
    }
  });
  try {
    await new Promise<void>(r => aba.once('open', () => r()));
    aba.send(JSON.stringify({
      tipo: 'registrar',
      app: 'atlas',
      titulo: 'Atlas',
      ferramentas: [
        { nome: 'atlas_mapa_criar', descricao: 'cria', esquema: { type: 'object' } },
        { nome: 'atlas_mapa_ler', descricao: 'lê', esquema: { type: 'object' } },
      ],
    }));
    await esperar(() => mcp.ponta.ativas().some(f => f.nome === 'atlas_mapa_criar'));

    // Chamada de escrita estoura o prazo
    const rEscrita: any = await mcp.client.callTool({ name: 'atlas_mapa_criar', arguments: {} });
    assert.equal(rEscrita.isError, true);
    assert.match(textoDe(rEscrita), /"atlas_mapa_criar" não respondeu em 0 s\. A operação pode ter sido feita mesmo assim: confira com a ferramenta de leitura/);

    // Espera a resposta tardia chegar na aba e garante que nada quebrou (resposta tardia foi ignorada sem lançar erro)
    await new Promise(r => setTimeout(r, 100));

    // Chamada de leitura estoura o prazo
    const rLeitura: any = await mcp.client.callTool({ name: 'atlas_mapa_ler', arguments: {} });
    assert.equal(rLeitura.isError, true);
    assert.match(textoDe(rLeitura), /"atlas_mapa_ler" não respondeu em 0 s; tente de novo\./);
  } finally {
    aba.terminate();
    await mcp.fechar();
    p.ponte.fechar();
    p.servidor.closeAllConnections();
    p.servidor.close();
  }
});

test('notificação de progresso: cliente com progressToken recebe avisos a cada intervalo', async () => {
  const p = await subirPonte();
  const token = () => fs.readFileSync(path.join(p.pasta, 'token'), 'utf8').trim();
  const mcp = await clienteMcp(p.url, token, undefined, { intervaloDeProgressoMs: 25, prazoMs: 250 });
  const aba = new WebSocket(p.url, { origin: p.origem });
  aba.on('error', () => {});
  aba.on('message', d => {
    const m = JSON.parse(String(d));
    if (m.tipo === 'chamar') {
      setTimeout(() => {
        aba.send(JSON.stringify({ tipo: 'resultado', id: m.id, ok: true, conteudo: [{ tipo: 'texto', texto: 'sucesso' }] }));
      }, 70);
    }
  });
  try {
    await new Promise<void>(r => aba.once('open', () => r()));
    aba.send(JSON.stringify({
      tipo: 'registrar',
      app: 'atlas',
      titulo: 'Atlas',
      ferramentas: [{ nome: 'atlas_mapa_criar', descricao: 'cria', esquema: { type: 'object' } }],
    }));
    await esperar(() => mcp.ponta.ativas().some(f => f.nome === 'atlas_mapa_criar'));

    const notificacoes: any[] = [];
    const r: any = await mcp.client.callTool(
      { name: 'atlas_mapa_criar', arguments: {} },
      undefined,
      { onprogress: p => notificacoes.push(p) },
    );
    assert.equal(r.isError, undefined);
    assert.equal(textoDe(r), 'sucesso');
    assert.ok(notificacoes.length >= 2, `esperava >= 2 notificações, recebeu ${notificacoes.length}`);
    assert.equal(notificacoes[0].message, 'esperando a aba…');
    assert.equal(notificacoes[0].progress, 1);
  } finally {
    aba.terminate();
    await mcp.fechar();
    p.ponte.fechar();
    p.servidor.closeAllConnections();
    p.servidor.close();
  }
});

test('catálogo base: base com jukebox_listar e cache vazio traz a ferramenta sem aba aberta', async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ponte-mcp-base-'));
  const arquivoBase = path.join(pasta, 'catalogo-base.json');
  fs.writeFileSync(arquivoBase, JSON.stringify([
    { nome: 'jukebox_listar', descricao: 'lista', esquema: { type: 'object' }, app: 'jukebox' },
  ]));
  const mcp = await clienteMcp('ws://127.0.0.1:1/__ponte', () => { throw new Error('sem token'); }, undefined, {
    arquivoDoCatalogoBase: arquivoBase,
  });
  try {
    const { tools } = await mcp.client.listTools();
    assert.deepEqual(tools.map(t => t.name), LOCAIS);
    assert.match(tools.find(t => t.name === 'plataforma_ferramentas')?.description ?? '', /jukebox_listar \(lista\)/);
  } finally {
    await mcp.fechar();
  }
});

test('catálogo base: cache com descrição nova vence a base', async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ponte-mcp-base-'));
  const arquivoBase = path.join(pasta, 'catalogo-base.json');
  const arquivoCache = path.join(pasta, 'ferramentas.json');
  fs.writeFileSync(arquivoBase, JSON.stringify([
    { nome: 'jukebox_listar', descricao: 'descrição velha', esquema: { type: 'object' }, app: 'jukebox' },
  ]));
  fs.writeFileSync(arquivoCache, JSON.stringify([
    { nome: 'jukebox_listar', descricao: 'descrição nova do cache', esquema: { type: 'object' }, app: 'jukebox' },
  ]));
  const mcp = await clienteMcp('ws://127.0.0.1:1/__ponte', () => { throw new Error('sem token'); }, arquivoCache, {
    arquivoDoCatalogoBase: arquivoBase,
  });
  try {
    const { tools } = await mcp.client.listTools();
    assert.match(tools.find(t => t.name === 'plataforma_ferramentas')?.description ?? '', /jukebox_listar \(descrição nova do cache\)/);
    const carregada = textoDe(await mcp.client.callTool({ name: 'plataforma_ferramentas', arguments: { nomes: ['jukebox_listar'] } }));
    assert.match(carregada, /"descricao": "descrição nova do cache"/);
  } finally {
    await mcp.fechar();
  }
});

test('catálogo base: aba do Atlas registrando sem uma ferramenta da base faz ela sair', async () => {
  const p = await subirPonte();
  const token = () => fs.readFileSync(path.join(p.pasta, 'token'), 'utf8').trim();
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ponte-mcp-base-'));
  const arquivoBase = path.join(pasta, 'catalogo-base.json');
  const arquivoCache = path.join(pasta, 'ferramentas.json');
  fs.writeFileSync(arquivoBase, JSON.stringify([
    { nome: 'atlas_antiga', descricao: 'antiga', esquema: { type: 'object' }, app: 'atlas' },
    { nome: 'atlas_continua', descricao: 'continua', esquema: { type: 'object' }, app: 'atlas' },
  ]));
  const mcp = await clienteMcp(p.url, token, arquivoCache, { arquivoDoCatalogoBase: arquivoBase });
  const aba = new WebSocket(p.url, { origin: p.origem });
  aba.on('error', () => {});
  try {
    await new Promise<void>(r => aba.once('open', () => r()));
    // Aba do Atlas se registra apenas com 'atlas_continua'
    aba.send(JSON.stringify({
      tipo: 'registrar',
      app: 'atlas',
      titulo: 'Atlas',
      ferramentas: [
        { nome: 'atlas_continua', descricao: 'continua', esquema: { type: 'object' } },
      ],
    }));
    await esperar(() => mcp.mudancas() === 1);
    const { tools } = await mcp.client.listTools();
    assert.deepEqual(tools.map(t => t.name), LOCAIS);
    const indice = tools.find(t => t.name === 'plataforma_ferramentas')?.description ?? '';
    assert.match(indice, /atlas_continua \(continua\)/);
    assert.doesNotMatch(indice, /atlas_antiga/);
  } finally {
    aba.terminate();
    await mcp.fechar();
    p.ponte.fechar();
    p.servidor.closeAllConnections();
    p.servidor.close();
  }
});

test('gerarCatalogoBase sobre cache de teste gera JSON ordenado, descarta campos de rede e avisa de apps faltantes', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ponte-mcp-gerar-'));
  const cache = path.join(pasta, 'ferramentas.json');
  const destino = path.join(pasta, 'catalogo-base.json');
  fs.writeFileSync(cache, JSON.stringify([
    { nome: 'z_ferramenta', descricao: 'z', esquema: {}, app: 'atlas', armazenamento: 'id1', onde: 'Firefox' },
    { nome: 'a_ferramenta', descricao: 'a', esquema: {}, app: 'mesa', armazenamento: 'id2' },
  ]));
  const r = gerarCatalogoBase(cache, destino);
  assert.equal(r.total, 2);
  assert.deepEqual(r.faltantes.sort(), ['atelie', 'ficha', 'jukebox']);
  const gerado = JSON.parse(fs.readFileSync(destino, 'utf8'));
  assert.equal(gerado.length, 2);
  assert.equal(gerado[0].nome, 'a_ferramenta');
  assert.equal(gerado[1].nome, 'z_ferramenta');
  assert.equal(gerado[0].armazenamento, undefined);
  assert.equal(gerado[0].onde, undefined);
});

test('catálogo base: as ferramentas atlas_* do código batem com o catálogo (nome, descrição, esquema e anotações)', () => {
  const instrucao = 'Rode `npm run ponte:catalogo` e faça commit de scripts/ponte/catalogo-base.json.';
  const base = JSON.parse(fs.readFileSync(CAMINHO_CATALOGO_BASE_PADRAO, 'utf8')) as { nome: string; descricao: string; esquema: unknown; app: string; anotacoes?: unknown }[];
  const doCodigo = ferramentasDoAtlasDoCodigo();
  assert.ok(doCodigo.length >= 24);
  for (const f of doCodigo) {
    const b = base.find(x => x.nome === f.nome);
    assert.ok(b, `${f.nome} não está no catálogo base. ${instrucao}`);
    assert.equal(b.app, 'atlas', `${f.nome}: app diferente no catálogo base. ${instrucao}`);
    assert.equal(b.descricao, f.descricao, `${f.nome}: descrição defasada no catálogo base. ${instrucao}`);
    assert.deepEqual(b.esquema, JSON.parse(JSON.stringify(f.esquema)), `${f.nome}: esquema defasado no catálogo base. ${instrucao}`);
    assert.deepEqual(b.anotacoes, f.anotacoes, `${f.nome}: anotações defasadas no catálogo base. ${instrucao}`);
  }
  const sobrando = base.filter(b => b.app === 'atlas' && b.nome.startsWith('atlas_') && !doCodigo.some(f => f.nome === b.nome)).map(b => b.nome);
  assert.deepEqual(sobrando, [], `ferramentas que não existem mais no Atlas. ${instrucao}`);
});

for (const irmao of IRMAOS_DO_CATALOGO) {
  test(`catálogo base: as ferramentas de ${irmao.app} no código de ../${irmao.pasta} batem com o catálogo`, async t => {
    if (!pastaDoIrmao(irmao, raizDoAtlas)) { t.skip(`repositório ../${irmao.pasta} não existe`); return; }
    const instrucao = 'Rode `npm run ponte:catalogo` e faça commit de scripts/ponte/catalogo-base.json.';
    const base = JSON.parse(fs.readFileSync(CAMINHO_CATALOGO_BASE_PADRAO, 'utf8')) as { nome: string; descricao: string; esquema: unknown; app: string; anotacoes?: unknown }[];
    const doCodigo = await ferramentasDoIrmaoDoCodigo(irmao, raizDoAtlas);
    assert.ok(doCodigo.length >= 3, `${irmao.app}: poucas ferramentas montadas`);
    for (const f of doCodigo) {
      const b = base.find(x => x.nome === f.nome);
      assert.ok(b, `${f.nome} não está no catálogo base. ${instrucao}`);
      assert.equal(b.app, irmao.app, `${f.nome}: app diferente no catálogo base. ${instrucao}`);
      assert.equal(b.descricao, f.descricao, `${f.nome}: descrição defasada no catálogo base. ${instrucao}`);
      assert.deepEqual(b.esquema, JSON.parse(JSON.stringify(f.esquema)), `${f.nome}: esquema defasado no catálogo base. ${instrucao}`);
      assert.deepEqual(b.anotacoes, f.anotacoes, `${f.nome}: anotações defasadas no catálogo base. ${instrucao}`);
    }
    const locais = FERRAMENTAS_LOCAIS_CATALOGO.map(f => f.nome);
    const sobrando = base.filter(b => b.app === irmao.app && !locais.includes(b.nome) && !doCodigo.some(f => f.nome === b.nome)).map(b => b.nome);
    assert.deepEqual(sobrando, [], `ferramentas que não existem mais em ${irmao.app}. ${instrucao}`);
  });
}

test('gerarCatalogoBase: app do código ignora o cache; app fora do cache parte do catálogo atual', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ponte-mcp-irmaos-'));
  const destino = path.join(pasta, 'catalogo-base.json');
  const cache = path.join(pasta, 'ferramentas.json');
  fs.writeFileSync(destino, JSON.stringify([
    { nome: 'jukebox_x', descricao: 'atual', esquema: {}, app: 'jukebox' },
    { nome: 'ficha_velha', descricao: 'removida', esquema: {}, app: 'ficha' },
  ]));
  fs.writeFileSync(cache, JSON.stringify([
    { nome: 'ficha_velha', descricao: 'do cache', esquema: {}, app: 'ficha' },
    { nome: 'atelie_y', descricao: 'cache', esquema: {}, app: 'atelie' },
  ]));
  const nova = { nome: 'ficha_nova', descricao: 'n', esquema: {}, app: 'ficha' };
  const r = gerarCatalogoBase(cache, destino, [], [nova]);
  const gerado = JSON.parse(fs.readFileSync(destino, 'utf8')) as { nome: string }[];
  assert.deepEqual(gerado.map(g => g.nome), ['atelie_y', 'ficha_nova', 'jukebox_x']);
  assert.deepEqual(r.fontes, { ficha: 'código', atelie: 'cache', jukebox: 'catálogo atual' });
});

test('gerarCatalogoBase troca as atlas_* pelas do código, mantém os outros apps e, sem cache, parte do catálogo atual', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ponte-mcp-atlas-'));
  const destino = path.join(pasta, 'catalogo-base.json');
  fs.writeFileSync(destino, JSON.stringify([
    { nome: 'atlas_velha', descricao: 'removida', esquema: {}, app: 'atlas' },
    { nome: 'mesa_x', descricao: 'm', esquema: {}, app: 'mesa' },
    { nome: 'jukebox_preset_receber', descricao: 'interna', esquema: {}, app: 'jukebox' },
  ]));
  const nova = { nome: 'atlas_nova', descricao: 'n', esquema: { type: 'object' }, app: 'atlas' };
  gerarCatalogoBase(path.join(pasta, 'nao-existe.json'), destino, [], [nova]);
  const gerado = JSON.parse(fs.readFileSync(destino, 'utf8')) as { nome: string }[];
  assert.deepEqual(gerado.map(g => g.nome), ['atlas_nova', 'mesa_x']);
});

test('com .ponte apagado, o índice de plataforma_ferramentas traz as jukebox_* e mesa_elenco do catalogo-base padrão', async () => {
  const cacheInexistente = path.join(os.tmpdir(), `inexistente-${Date.now()}`, 'ferramentas.json');
  const { server, fechar } = criarServidorMcp({
    url: 'ws://127.0.0.1:1/__ponte',
    lerToken: () => { throw new Error('sem token'); },
    arquivoDoCache: cacheInexistente,
    arquivoDoCatalogoBase: CAMINHO_CATALOGO_BASE_PADRAO,
  });
  const client = new Client({ name: 't', version: '0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  try {
    const { tools } = await client.listTools();
    // Sob demanda: o índice de plataforma_ferramentas traz as jukebox_* e mesa_elenco*.
    const indice = tools.find(t => t.name === 'plataforma_ferramentas')?.description ?? '';
    for (const nome of ['jukebox_listar', 'jukebox_tocar', 'jukebox_efeito', 'jukebox_parar', 'jukebox_preset_ler', 'jukebox_preset_adicionar', 'mesa_elenco', 'mesa_elenco_ler']) {
      assert.match(indice, new RegExp(`${nome} \\(`), `${nome} deve estar no índice`);
    }
  } finally {
    await fechar();
    await client.close();
  }
});

test('anotações declaradas vencem o palpite por nome', () => {
  // Sem declarada, atlas_terreno cai no palpite {}
  assert.deepEqual(anotacoesDaFerramenta('atlas_terreno'), {});
  // Com declarada destrutiva: true, vira destructiveHint: true
  assert.deepEqual(anotacoesDaFerramenta('atlas_terreno', { destrutiva: true }), { destructiveHint: true });
  // Leitura declarada
  assert.deepEqual(anotacoesDaFerramenta('minha_leitura', { leitura: true }), { readOnlyHint: true });
  // Abertura / idempotente declarada
  assert.deepEqual(anotacoesDaFerramenta('minha_abrir', { destrutiva: false, idempotente: true }), { destructiveHint: false, idempotentHint: true });
});

test('todas as ferramentas do Atlas e da Mesa declaram anotacoes e trazem annotations no tools/list', async () => {
  const { ferramentasDeLeitura } = await import('../../src/app/ponte-leitura.ts');
  const { ferramentasDeEscrita } = await import('../../src/app/ponte-escrita.ts');
  const { ferramentasDaCampanha } = await import('../../mesa-core/src/ponte.ts');
  // @ts-ignore
  const { ferramentasDeCena, ferramentasDeElenco, ferramentasDeEntidade, ferramentasDeSessao } = await import('../../../Mesa/src/app/ponte-escrita.ts');

  const fakeCtxAtlasLeitura = { repo: () => null, mapaAberto: () => null, abrirMapa: async () => {} };
  const fakeCtxAtlasEscrita = { repo: () => null, store: () => null, abrirMapa: async () => {} };
  const atlasTools = [
    ...ferramentasDaCampanha(async () => null as any),
    ...ferramentasDeLeitura(fakeCtxAtlasLeitura),
    ...ferramentasDeEscrita(fakeCtxAtlasEscrita),
  ];

  const fakeCtxMesa: any = { campanha: async () => null, entidades: async () => [], ligacoes: async () => [], sessoes: async () => [] };
  const mesaTools = [
    ...ferramentasDeSessao(fakeCtxMesa),
    ...ferramentasDeEntidade(fakeCtxMesa),
    ...ferramentasDeCena(fakeCtxMesa),
    ...ferramentasDeElenco(fakeCtxMesa),
    { nome: 'mesa_campanha_atual', anotacoes: { leitura: true } },
    { nome: 'mesa_o_que_vejo', anotacoes: { leitura: true } },
  ];

  for (const t of atlasTools) {
    assert.ok(t.anotacoes, `Ferramenta do Atlas "${t.nome}" deve declarar anotacoes`);
  }
  for (const t of mesaTools) {
    assert.ok(t.anotacoes, `Ferramenta da Mesa "${t.nome}" deve declarar anotacoes`);
  }

  // Verifica no tools/list a partir do catalogo-base
  const { server, fechar } = criarServidorMcp({
    url: 'ws://127.0.0.1:1/__ponte',
    lerToken: () => { throw new Error('sem token'); },
    arquivoDoCache: path.join(os.tmpdir(), `vazio-${Date.now()}`, 'ferramentas.json'),
    arquivoDoCatalogoBase: CAMINHO_CATALOGO_BASE_PADRAO,
  });
  const client = new Client({ name: 't', version: '0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  try {
    const { tools } = await client.listTools();
    const atlasENomes = [...atlasTools.map(t => t.nome), ...mesaTools.map(t => t.nome)];
    for (const nome of atlasENomes) {
      if (FERRAMENTAS_INTERNAS_OCULTAS.includes(nome)) continue;
      const tool = tools.find(t => t.name === nome);
      if (tool) {
        assert.ok(tool.annotations, `Ferramenta "${nome}" deve trazer annotations no tools/list`);
        continue;
      }
      // Sob demanda: as anotações vêm em plataforma_ferramentas.
      const carregada: any = await client.callTool({ name: 'plataforma_ferramentas', arguments: { nomes: [nome] } });
      const dados = JSON.parse(carregada.content[0].text);
      assert.equal(dados.nome, nome, `Ferramenta "${nome}" deve estar no catálogo`);
      assert.ok(Object.keys(dados.anotacoes).length > 0, `Ferramenta "${nome}" deve trazer anotacoes em plataforma_ferramentas`);
    }
  } finally {
    await fechar();
    await client.close();
  }
});

test('instruções do servidor: client.getInstructions() devolve o texto configurado ou undefined', async () => {
  // Com instruções
  const mcpCom = await clienteMcp('ws://127.0.0.1:1/__ponte', () => { throw new Error('sem token'); }, undefined, {
    instrucoes: 'instruções de teste da plataforma',
  });
  try {
    assert.equal(mcpCom.client.getInstructions(), 'instruções de teste da plataforma');
  } finally {
    await mcpCom.fechar();
  }

  // Sem instruções
  const mcpSem = await clienteMcp('ws://127.0.0.1:1/__ponte', () => { throw new Error('sem token'); });
  try {
    assert.equal(mcpSem.client.getInstructions(), undefined);
  } finally {
    await mcpSem.fechar();
  }
});


const TITULOS_DO_INSTRUCOES_ANTIGO = [
  'Seu papel', 'Antes de construir', 'Compor um mapa', 'Projete antes de construir', 'Ordem de construção',
  'Confira com os olhos depois de cada bloco', 'Regras que valem ouro', 'Momentos', 'Planejar uma sessão',
  '1. Leia antes de propor', '2. Converse e escreva o plano, sem construir nada', '3. Com o plano aprovado, construa nesta ordem',
  '4. Termine com um resumo', 'Documentos, fichas e trilha', 'Abrir os apps que faltam', 'Quando uma ferramenta falha',
  'De quem é cada coisa', 'Respeito ao que é do mestre', 'Um pedido curto, em blocos',
];

test('plataforma_guia: enum das seções, índice com resumos, texto da seção e erro com a lista', async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'guia-test-'));
  fs.writeFileSync(path.join(pasta, 'b-segunda.md'), '> resumo: a segunda\n\nTexto da segunda.\n');
  fs.writeFileSync(path.join(pasta, 'a-primeira.md'), '> resumo: a primeira\n\nTexto da primeira.\n');
  fs.writeFileSync(path.join(pasta, 'ignorado.txt'), 'não é seção');
  const mcp = await clienteMcp('ws://127.0.0.1:1/__ponte', () => { throw new Error('sem token'); }, undefined, { pastaDoGuia: pasta });
  try {
    const { tools } = await mcp.client.listTools();
    const guia = tools.find(t => t.name === 'plataforma_guia')!;
    assert.deepEqual((guia.inputSchema.properties as any).secao.enum, ['a-primeira', 'b-segunda']);
    assert.deepEqual(guia.annotations, { readOnlyHint: true, idempotentHint: true });
    const indice = textoDe(await mcp.client.callTool({ name: 'plataforma_guia', arguments: {} }));
    assert.match(indice, /a-primeira: a primeira/);
    assert.match(indice, /b-segunda: a segunda/);
    assert.match(textoDe(await mcp.client.callTool({ name: 'plataforma_guia', arguments: { secao: 'b-segunda' } })), /Texto da segunda/);
    const erro: any = await mcp.client.callTool({ name: 'plataforma_guia', arguments: { secao: 'nada' } });
    assert.equal(erro.isError, true);
    assert.match(textoDe(erro), /a-primeira, b-segunda/);

    // B3: criar um .md novo depois de criar o servidor faz a seção aparecer em listTools e em plataforma_guia
    fs.writeFileSync(path.join(pasta, 'c-terceira.md'), '> resumo: a terceira\n\nTexto da terceira.\n');
    const { tools: toolsDepois } = await mcp.client.listTools();
    const guiaDepois = toolsDepois.find(t => t.name === 'plataforma_guia')!;
    assert.deepEqual((guiaDepois.inputSchema.properties as any).secao.enum, ['a-primeira', 'b-segunda', 'c-terceira']);
    assert.match(textoDe(await mcp.client.callTool({ name: 'plataforma_guia', arguments: { secao: 'c-terceira' } })), /Texto da terceira/);

    // B3: lista de até 4 seções devolve as seções concatenadas, cada uma com título
    const multi = textoDe(await mcp.client.callTool({ name: 'plataforma_guia', arguments: { secao: ['a-primeira', 'c-terceira'] } }));
    assert.match(multi, /# a-primeira[\s\S]*Texto da primeira[\s\S]*# c-terceira[\s\S]*Texto da terceira/);

    // Mais de 4 seções é recusado
    const maisDeQuatro: any = await mcp.client.callTool({ name: 'plataforma_guia', arguments: { secao: ['a-primeira', 'b-segunda', 'c-terceira', 'a-primeira', 'b-segunda'] } });
    assert.equal(maisDeQuatro.isError, true);
    assert.match(textoDe(maisDeQuatro), /no máximo 4/);

    // Seção inexistente na lista dá a lista das que existem
    const erroLista: any = await mcp.client.callTool({ name: 'plataforma_guia', arguments: { secao: ['a-primeira', 'nao-existe'] } });
    assert.equal(erroLista.isError, true);
    assert.match(textoDe(erroLista), /a-primeira, b-segunda, c-terceira/);

    // Se um arquivo falhar (ex.: subpasta com nome .md) ou a pasta sumir, devolve o que deu e um aviso sem derrubar
    fs.mkdirSync(path.join(pasta, 'd-quebrado.md'));
    const comFalha = textoDe(await mcp.client.callTool({ name: 'plataforma_guia', arguments: { secao: 'a-primeira' } }));
    assert.match(comFalha, /Aviso:.*d-quebrado\.md/);
    assert.match(comFalha, /Texto da primeira/);
    fs.rmSync(pasta, { recursive: true, force: true });
    const semPasta = textoDe(await mcp.client.callTool({ name: 'plataforma_guia', arguments: {} }));
    assert.match(semPasta, /Aviso:.*pasta do guia/);
  } finally {
    await mcp.fechar();
  }
});

test('núcleo e guia reais: núcleo com menos de 6 KB e nenhum título do instrucoes.md antigo se perde', () => {
  const pasta = path.resolve(import.meta.dirname, '..', '..', 'docs', 'assistente');
  const nucleo = fs.readFileSync(path.join(pasta, 'nucleo.md'), 'utf8');
  assert.ok(Buffer.byteLength(nucleo) < 6144, 'nucleo.md deve ter menos de 6 KB');
  const guia = lerGuia(path.join(pasta, 'guia'));
  assert.ok(guia.length >= 5);
  for (const s of guia) assert.match(s.texto.split('\n', 1)[0]!, /^> resumo: .+/, `${s.nome} sem resumo`);
  const tudo = [nucleo, ...guia.map(s => s.texto)].join('\n');
  const titulos = new Set(tudo.split('\n').filter(l => /^#{2,3} /.test(l)).map(l => l.replace(/^#+ /, '').trim()));
  for (const t of TITULOS_DO_INSTRUCOES_ANTIGO) assert.ok(titulos.has(t), `título perdido: ${t}`);
});

test('instruções do servidor: com o núcleo real, getInstructions() devolve o núcleo', async () => {
  const nucleo = fs.readFileSync(path.resolve(import.meta.dirname, '..', '..', 'docs', 'assistente', 'nucleo.md'), 'utf8');
  const mcp = await clienteMcp('ws://127.0.0.1:1/__ponte', () => { throw new Error('sem token'); }, undefined, { instrucoes: nucleo });
  try {
    assert.equal(mcp.client.getInstructions(), nucleo);
    assert.ok(Buffer.byteLength(mcp.client.getInstructions()!) < 6144);
  } finally {
    await mcp.fechar();
  }
});

// Orçamento do catálogo (PM5b + etapas D e H). A meta da ficha era 25 KB, mas só o esquema (sem texto) já passa disso: o teto vale o que se alcançou encurtando textos.
const MAXIMO_POR_FERRAMENTA_BYTES = 4_500;
const raizDoAtlas = path.resolve(import.meta.dirname, '..', '..');

test('catálogo base: cada ferramenta dentro do limite, descrições até 400 caracteres e campos até 80', () => {
  const base = JSON.parse(fs.readFileSync(CAMINHO_CATALOGO_BASE_PADRAO, 'utf8')) as { nome: string; descricao: string; esquema: unknown }[];
  for (const t of base) {
    const bytes = Buffer.byteLength(JSON.stringify({ nome: t.nome, descricao: t.descricao, esquema: t.esquema }));
    assert.ok(bytes <= MAXIMO_POR_FERRAMENTA_BYTES, `${t.nome} com ${bytes} bytes`);
  }
  const longos: string[] = [];
  const varrer = (o: unknown, nome: string) => {
    if (!o || typeof o !== 'object') return;
    const d = (o as { description?: unknown }).description;
    if (typeof d === 'string' && d.length > 80) longos.push(`${nome}: ${d.length}`);
    for (const v of Object.values(o)) varrer(v, nome);
  };
  for (const t of base) {
    assert.ok(t.descricao.length <= 400, `${t.nome}: descrição com ${t.descricao.length} caracteres`);
    varrer(t.esquema, t.nome);
  }
  assert.deepEqual(longos, []);
});

test('catálogo base: toda citação de "plataforma_guia ferramentas-X" tem o arquivo e a seção da ferramenta', () => {
  const base = JSON.parse(fs.readFileSync(CAMINHO_CATALOGO_BASE_PADRAO, 'utf8')) as { nome: string; descricao: string }[];
  let citadas = 0;
  for (const t of base) {
    const m = /plataforma_guia ferramentas-([a-z]+)/.exec(t.descricao);
    if (!m) continue;
    citadas++;
    const arquivo = path.join(raizDoAtlas, 'docs', 'assistente', 'guia', `ferramentas-${m[1]}.md`);
    assert.ok(fs.existsSync(arquivo), `falta ${arquivo}`);
    const secoes = fs.readFileSync(arquivo, 'utf8').split('\n').filter(l => l.startsWith('## ')).map(l => l.slice(3).trim());
    assert.ok(secoes.includes(t.nome), `${t.nome} não tem seção em ferramentas-${m[1]}.md`);
  }
  assert.ok(citadas > 20);
});

test('catálogo base: atelie_documento_ver e atelie_camadas_listar são leitura (plataforma_executar); remover/editar camadas são destrutivas', async () => {
  const { server, fechar } = criarServidorMcp({
    url: 'ws://127.0.0.1:1/__ponte',
    lerToken: () => { throw new Error('sem token'); },
    arquivoDoCache: path.join(os.tmpdir(), `vazio-atelie-${Date.now()}`, 'ferramentas.json'),
    arquivoDoCatalogoBase: CAMINHO_CATALOGO_BASE_PADRAO,
  });
  const client = new Client({ name: 't', version: '0' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  try {
    const res: any = await client.callTool({
      name: 'plataforma_ferramentas',
      arguments: { nomes: ['atelie_documento_ver', 'atelie_camadas_listar', 'atelie_documento_remover', 'atelie_camadas_editar', 'atelie_camadas_remover'] },
    });
    const carregadas = res.content
      .map((c: any) => { try { return JSON.parse(c.text); } catch { return null; } })
      .filter((x: any) => x && typeof x.nome === 'string');
    const porNome = Object.fromEntries(carregadas.map((x: any) => [x.nome, x]));
    assert.equal(porNome.atelie_documento_ver.executor, 'plataforma_executar');
    assert.equal(porNome.atelie_documento_ver.anotacoes.readOnlyHint, true);
    assert.equal(porNome.atelie_camadas_listar.executor, 'plataforma_executar');
    assert.equal(porNome.atelie_camadas_listar.anotacoes.readOnlyHint, true);
    assert.equal(porNome.atelie_documento_remover.executor, 'plataforma_executar_destrutiva');
    assert.equal(porNome.atelie_documento_remover.anotacoes.destructiveHint, true);
    assert.equal(porNome.atelie_camadas_editar.executor, 'plataforma_executar_destrutiva');
    assert.equal(porNome.atelie_camadas_remover.executor, 'plataforma_executar_destrutiva');
  } finally {
    await fechar();
    await client.close();
  }
});
