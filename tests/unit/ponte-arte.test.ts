import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ESTILOS_DE_ARTE,
  MODELO_IMAGEM_PADRAO,
  PROPORCOES_DE_ARTE,
  DESCRICAO_ILUSTRACAO_GERAR,
  ESQUEMA_ILUSTRACAO_GERAR,
  gerarIlustracao,
  lerConfiguracaoDeArte,
  montarPromptDeArte,
} from '../../scripts/ponte/arte.ts';
import { definirImagemNoAtelie, type PontaParaImagem } from '../../scripts/ponte/imagens.ts';
import { chamarFerramenta, ESQUEMA_IMAGEM_DEFINIR } from '../../scripts/ponte/mcp.ts';
import { FERRAMENTAS_LOCAIS_CATALOGO } from '../../scripts/ponte/catalogo.ts';

const PNG_MINIMO = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG_MINIMO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);

function tmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-arte-test-'));
}

function pontaMock(opcoes: { conectada?: boolean; erroReceber?: string; vistaBase64?: string } = {}) {
  const chamadas: Array<{ ferramenta: string; args: Record<string, any> }> = [];
  const ponta: PontaParaImagem = {
    conectada: () => opcoes.conectada !== false,
    apps: () => (opcoes.conectada === false ? {} : { atelie: { onde: 'Chrome' } }),
    ativas: () => [],
    chamar: async (ferramenta: string, args: Record<string, unknown>) => {
      chamadas.push({ ferramenta, args: args as Record<string, any> });
      if (ferramenta === 'atelie_imagem_receber') {
        if (opcoes.erroReceber) return { ok: false as const, erro: opcoes.erroReceber };
        return {
          ok: true as const,
          conteudo: [{ tipo: 'texto', texto: JSON.stringify({ definido: true, id: args.id, campo: args.campo, layerId: args.layerId ?? 'l-nova' }) }],
        };
      }
      if (ferramenta === 'atelie_documento_ver') {
        return {
          ok: true as const,
          conteudo: [{ tipo: 'imagem', dados: opcoes.vistaBase64 ?? 'VklTVEE=', mime: 'image/webp' }],
        };
      }
      return { ok: false as const, erro: `ferramenta inesperada: ${ferramenta}` };
    },
  };
  return { ponta, chamadas };
}

test('montarPromptDeArte: combina estilo e proporção e define tintaNoPapel padrão por estilo', () => {
  const bico = montarPromptDeArte('Mapa de um farol costeiro', 'bico-de-pena', '4:3');
  assert.equal(bico.estilo, 'bico-de-pena');
  assert.equal(bico.proporcao, '4:3');
  assert.equal(bico.tintaNoPapelPadrao, true);
  assert.match(bico.promptFinal, /Mapa de um farol costeiro/);
  assert.match(bico.promptFinal, /crosshatching/);
  assert.match(bico.promptFinal, /Aspect ratio 4:3/);

  const mapa = montarPromptDeArte('Rota do deserto', 'mapa-pergaminho', '16:9');
  assert.equal(mapa.tintaNoPapelPadrao, true);
  assert.match(mapa.promptFinal, /cartographic map/);

  const foto = montarPromptDeArte('Fachada do armazém 19 em 1978', 'foto-antiga', '3:4');
  assert.equal(foto.tintaNoPapelPadrao, false);
  assert.match(foto.promptFinal, /vintage archival photograph/);

  for (const estilo of Object.keys(ESTILOS_DE_ARTE)) {
    const r = montarPromptDeArte('Teste', estilo, '1:1');
    assert.equal(r.estilo, estilo);
  }
  for (const prop of PROPORCOES_DE_ARTE) {
    const r = montarPromptDeArte('Teste', 'bico-de-pena', prop);
    assert.equal(r.proporcao, prop);
  }

  assert.throws(() => montarPromptDeArte('', 'bico-de-pena', '1:1'), /prompt/);
  assert.throws(() => montarPromptDeArte('x', 'cyberpunk', '1:1'), /Estilo/);
  assert.throws(() => montarPromptDeArte('x', 'bico-de-pena', '21:9'), /Proporção/);
});

test('lerConfiguracaoDeArte: erro claro sem GEMINI_API_KEY citando .env e atelie_desenho_acrescentar; lê de .env local', () => {
  const tmp = tmpDir();
  try {
    assert.throws(
      () => lerConfiguracaoDeArte({ env: {}, envPaths: [path.join(tmp, 'nao-existe.env')] }),
      /GEMINI_API_KEY[\s\S]*\.env[\s\S]*atelie_desenho_acrescentar/,
    );

    const envFile = path.join(tmp, '.env');
    fs.writeFileSync(envFile, '# comentario\nGEMINI_API_KEY="chave-do-env"\nATELIE_IMAGE_MODEL=imagen-3.0-generate-002\n');
    const cfg = lerConfiguracaoDeArte({ env: {}, envPaths: [envFile] });
    assert.equal(cfg.apiKey, 'chave-do-env');
    assert.equal(cfg.modelo, 'imagen-3.0-generate-002');

    // Variável de ambiente vence .env
    const cfgOverride = lerConfiguracaoDeArte({
      env: { GOOGLE_API_KEY: 'chave-process-env' },
      envPaths: [envFile],
    });
    assert.equal(cfgOverride.apiKey, 'chave-process-env');
    assert.equal(cfgOverride.modelo, 'imagen-3.0-generate-002');

    // Modelo padrão quando omitido
    const cfgPadrao = lerConfiguracaoDeArte({ env: { GEMINI_API_KEY: 'k' }, envPaths: [] });
    assert.equal(cfgPadrao.modelo, MODELO_IMAGEM_PADRAO);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('gerarIlustracao (Gemini inlineData): gera, grava em cache e envia para campo com tintaNoPapel: true', async () => {
  const tmp = tmpDir();
  try {
    const reqs: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fakeFetch: typeof globalThis.fetch = async (input, init) => {
      reqs.push({ url: String(input), init });
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ inlineData: { mimeType: 'image/png', data: PNG_MINIMO.toString('base64') } }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    };

    const { ponta, chamadas } = pontaMock();
    const res = await gerarIlustracao(
      ponta,
      {
        id: 'doc-mapa',
        campo: 'Mapa',
        prompt: 'Mapa da ilha da neblina com trilha até o farol',
        estilo: 'mapa-pergaminho',
        proporcao: '4:3',
      },
      {
        fetch: fakeFetch,
        env: { GEMINI_API_KEY: 'test-key-123' },
        envPaths: [],
        pastaCache: tmp,
        agora: () => new Date('2026-12-01T21:00:00.123Z'),
      },
    );

    assert.equal(reqs.length, 1);
    assert.match(reqs[0]!.url, /models\/gemini-2\.5-flash-image:generateContent$/);
    const body = JSON.parse(String(reqs[0]!.init?.body));
    assert.deepEqual(body.generationConfig.responseModalities, ['IMAGE']);
    assert.equal(body.generationConfig.imageConfig.aspectRatio, '4:3');

    assert.equal(res.tintaNoPapel, true);
    assert.equal(res.estilo, 'mapa-pergaminho');
    assert.equal(res.proporcao, '4:3');
    assert.ok(fs.existsSync(res.arquivo), 'imagem salva em cache local');
    assert.deepEqual(fs.readFileSync(res.arquivo), PNG_MINIMO);
    assert.match(path.basename(res.arquivo), /^20261201-210000-123-mapa-da-ilha-da-neblina.*\.png$/);

    assert.equal(chamadas.length, 1);
    assert.equal(chamadas[0]!.ferramenta, 'atelie_imagem_receber');
    assert.equal(chamadas[0]!.args.id, 'doc-mapa');
    assert.equal(chamadas[0]!.args.campo, 'Mapa');
    assert.equal(chamadas[0]!.args.tipo, 'image/png');
    assert.equal(chamadas[0]!.args.tintaNoPapel, true);
    assert.equal(chamadas[0]!.args.imagem, PNG_MINIMO.toString('base64'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('gerarIlustracao (Imagen :predict + layerId recriação + foto-antiga tintaNoPapel: false + ver: true)', async () => {
  const tmp = tmpDir();
  try {
    const reqs: Array<{ url: string; init: RequestInit | undefined }> = [];
    const fakeFetch: typeof globalThis.fetch = async (input, init) => {
      reqs.push({ url: String(input), init });
      return new Response(
        JSON.stringify({
          predictions: [{ bytesBase64Encoded: JPEG_MINIMO.toString('base64'), mimeType: 'image/jpeg' }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    };

    const { ponta, chamadas } = pontaMock({ vistaBase64: 'Rk9UT19WSVNUQQ==' });
    const res = await gerarIlustracao(
      ponta,
      {
        id: 'doc-evidencia',
        layerId: 'l-foto-antiga',
        prompt: 'Retrato borrado de suspeito no cais em 1962',
        estilo: 'foto-antiga',
        proporcao: '3:4',
        ver: true,
      },
      {
        fetch: fakeFetch,
        env: { GEMINI_API_KEY: 'k', ATELIE_IMAGE_MODEL: 'imagen-3.0-generate-002' },
        envPaths: [],
        pastaCache: tmp,
      },
    );

    assert.equal(reqs.length, 1);
    assert.match(reqs[0]!.url, /models\/imagen-3\.0-generate-002:predict$/);
    const body = JSON.parse(String(reqs[0]!.init?.body));
    assert.equal(body.parameters.sampleCount, 1);
    assert.equal(body.parameters.aspectRatio, '3:4');

    assert.equal(res.tintaNoPapel, false);
    assert.match(res.arquivo, /\.jpg$/);
    assert.deepEqual(res.vista, { dados: 'Rk9UT19WSVNUQQ==', mime: 'image/webp' });

    assert.deepEqual(chamadas.map(c => c.ferramenta), ['atelie_imagem_receber', 'atelie_documento_ver']);
    assert.equal(chamadas[0]!.args.layerId, 'l-foto-antiga');
    assert.equal(chamadas[0]!.args.campo, undefined);
    assert.equal(chamadas[0]!.args.tintaNoPapel, false);
    assert.equal(chamadas[0]!.args.tipo, 'image/jpeg');
    assert.deepEqual(chamadas[1]!.args, { id: 'doc-evidencia' });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('gerarIlustracao: novaCamada com posição/moldura/presa e não chama fetch quando Ateliê desconectado', async () => {
  const tmp = tmpDir();
  try {
    let fetchChamado = 0;
    const fakeFetch: typeof globalThis.fetch = async () => {
      fetchChamado++;
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ inlineData: { data: PNG_MINIMO.toString('base64') } }] } }],
        }),
        { status: 200 },
      );
    };

    // Ateliê desconectado não desperdiça chamada de API
    await assert.rejects(
      gerarIlustracao(
        pontaMock({ conectada: false }).ponta,
        { id: 'd1', prompt: 'Símbolo solar' },
        { fetch: fakeFetch, env: { GEMINI_API_KEY: 'k' }, envPaths: [], pastaCache: tmp },
      ),
      /mesa_abrir_apps/,
    );
    assert.equal(fetchChamado, 0);

    // Nova camada com opções de posicionamento
    const { ponta, chamadas } = pontaMock();
    const res = await gerarIlustracao(
      ponta,
      {
        id: 'd1',
        prompt: 'Símbolo solar gravado em pedra',
        estilo: 'bico-de-pena',
        novaCamada: { onde: 'canto-inf-dir', tamanho: 'medio', rotacao: -4 },
        moldura: 'nenhuma',
        presa: 'fita',
      },
      { fetch: fakeFetch, env: { GEMINI_API_KEY: 'k' }, envPaths: [], pastaCache: tmp },
    );

    assert.equal(fetchChamado, 1);
    assert.equal(res.tintaNoPapel, true);
    assert.deepEqual(chamadas[0]!.args.novaCamada, { onde: 'canto-inf-dir', tamanho: 'medio', rotacao: -4 });
    assert.equal(chamadas[0]!.args.presa, 'fita');
    assert.equal(chamadas[0]!.args.tintaNoPapel, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('definirImagemNoAtelie evoluído: aceita layerId, tintaNoPapel, onde, tamanho, rotacao, moldura, presa e ver', async () => {
  const tmp = tmpDir();
  try {
    const arq = path.join(tmp, 'esboco.png');
    fs.writeFileSync(arq, PNG_MINIMO);

    const { ponta, chamadas } = pontaMock({ vistaBase64: 'VkVSX0lNRw==' });
    const r = await definirImagemNoAtelie(ponta, {
      id: 'doc-2',
      layerId: 'l-ilust',
      arquivo: arq,
      tintaNoPapel: true,
      rotacao: 2.5,
      presa: 'clipe',
      ver: true,
    }) as Record<string, unknown>;

    assert.equal(chamadas.length, 2);
    assert.equal(chamadas[0]!.ferramenta, 'atelie_imagem_receber');
    assert.equal(chamadas[0]!.args.layerId, 'l-ilust');
    assert.equal(chamadas[0]!.args.tintaNoPapel, true);
    assert.equal(chamadas[0]!.args.rotacao, 2.5);
    assert.equal(chamadas[0]!.args.presa, 'clipe');
    assert.equal(chamadas[1]!.ferramenta, 'atelie_documento_ver');
    assert.deepEqual(r.vista, { dados: 'VkVSX0lNRw==', mime: 'image/webp' });

    // Via chamarFerramenta do MCP, devolve bloco image junto com JSON quando ver: true
    const pontaMcp = {
      ...ponta,
      motivo: () => null,
      avisoArmazenamento: () => null,
      catalogo: () => [],
      origemHttp: () => 'http://127.0.0.1:5100',
      fechar: () => {},
    };
    const rMcp = await chamarFerramenta(pontaMcp as never, 'atelie_imagem_definir', {
      id: 'doc-2',
      arquivo: arq,
      onde: 'topo',
      tamanho: 'grande',
      tintaNoPapel: true,
      ver: true,
    });
    assert.equal(rMcp.isError, undefined);
    assert.equal(rMcp.content.length, 2);
    assert.equal(rMcp.content[0]!.type, 'text');
    assert.equal(rMcp.content[1]!.type, 'image');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('esquemas MCP de atelie_ilustracao_gerar e atelie_imagem_definir respeitam orçamento de descrições e catálogo local', () => {
  assert.ok(DESCRICAO_ILUSTRACAO_GERAR.length <= 180);
  const varrer = (o: unknown, caminho: string) => {
    if (!o || typeof o !== 'object') return;
    const d = (o as { description?: unknown }).description;
    if (typeof d === 'string') {
      assert.ok(d.length <= 80, `${caminho} tem ${d.length} chars (máx 80): "${d}"`);
    }
    for (const [k, v] of Object.entries(o)) varrer(v, `${caminho}.${k}`);
  };
  varrer(ESQUEMA_ILUSTRACAO_GERAR, 'atelie_ilustracao_gerar');
  varrer(ESQUEMA_IMAGEM_DEFINIR, 'atelie_imagem_definir');

  const entrada = FERRAMENTAS_LOCAIS_CATALOGO.find(f => f.nome === 'atelie_ilustracao_gerar');
  assert.ok(entrada, 'atelie_ilustracao_gerar deve constar em FERRAMENTAS_LOCAIS_CATALOGO');
  assert.equal(entrada.app, 'atelie');
  assert.deepEqual(entrada.anotacoes, { destrutiva: false });
});
