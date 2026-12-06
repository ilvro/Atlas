import fs from 'node:fs';
import { resolverCaminho } from './presets.ts';

export const MAX_IMAGEM_ATELIE = 15 * 1024 * 1024;

export type TipoImagem = 'image/png' | 'image/jpeg' | 'image/webp';

/** O pedaço da ponte usado para enviar imagens e consultar a vista no Ateliê (`Ponta` e `PontaParaPreset` satisfazem). */
export interface PontaParaImagem {
  conectada: () => boolean;
  apps: () => Record<string, unknown>;
  ativas: () => Array<{ nome: string }>;
  chamar: (
    ferramenta: string,
    args: Record<string, unknown>,
    prazoMs?: number,
  ) => Promise<
    | { ok: true; conteudo: Array<{ tipo: string; texto?: string; dados?: string; mime?: string }> }
    | { ok: false; erro: string }
  >;
}

export interface OpcoesDefinirImagem {
  id: string;
  arquivo: string;
  campo?: string;
  layerId?: string;
  tintaNoPapel?: boolean;
  onde?: string;
  tamanho?: string | number;
  rotacao?: number;
  moldura?: string;
  presa?: string;
  ver?: boolean;
}

/** Reconhece PNG, JPEG e WebP pelos bytes iniciais (a extensão não conta). */
export function tipoDaImagem(bytes: Uint8Array): TipoImagem | null {
  if (bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  const ascii = (de: number, ate: number) => String.fromCharCode(...bytes.slice(de, ate));
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Lê o arquivo, confere formato e tamanho e manda a imagem (base64) ao Ateliê conectado, para campo, layerId ou nova camada. */
export async function definirImagemNoAtelie(
  ponta: PontaParaImagem,
  opcoes: OpcoesDefinirImagem,
): Promise<unknown> {
  const temCampo = typeof opcoes.campo === 'string' && opcoes.campo.trim() !== '';
  const temLayerId = typeof opcoes.layerId === 'string' && opcoes.layerId.trim() !== '';
  if (temCampo && temLayerId) {
    throw new Error('passe "campo" ou "layerId", não ambos');
  }

  const arquivo = resolverCaminho(opcoes.arquivo);
  if (!fs.existsSync(arquivo)) throw new Error(`arquivo “${arquivo}” não existe`);
  const stat = fs.statSync(arquivo);
  if (!stat.isFile()) throw new Error(`“${arquivo}” não é um arquivo comum`);
  if (stat.size > MAX_IMAGEM_ATELIE) {
    throw new Error(`a imagem “${arquivo}” tem ${(stat.size / (1024 * 1024)).toFixed(1)} MB (limite de 15 MB); use uma versão menor`);
  }
  const bytes = fs.readFileSync(arquivo);
  const tipo = tipoDaImagem(bytes);
  if (!tipo) throw new Error(`“${arquivo}” não é PNG, JPEG nem WebP (os bytes iniciais não batem); se não houver uma imagem válida, deixe o campo vazio e avise o mestre`);

  const atelieConectado = ponta.conectada() && (ponta.apps().atelie !== undefined || ponta.ativas().some(f => f.nome.startsWith('atelie_')));
  if (!atelieConectado) {
    throw new Error('o Ateliê não está conectado à ponte: abra o Ateliê pela Mesa (mesa_abrir_apps com "atelie") e tente de novo');
  }

  const payload: Record<string, unknown> = {
    id: opcoes.id,
    ...(temCampo ? { campo: opcoes.campo!.trim() } : {}),
    ...(temLayerId ? { layerId: opcoes.layerId!.trim() } : {}),
    ...(!temCampo && !temLayerId ? { novaCamada: true } : {}),
    imagem: bytes.toString('base64'),
    tipo,
    ...(opcoes.tintaNoPapel !== undefined ? { tintaNoPapel: Boolean(opcoes.tintaNoPapel) } : {}),
    ...(opcoes.onde !== undefined ? { onde: opcoes.onde } : {}),
    ...(opcoes.tamanho !== undefined ? { tamanho: opcoes.tamanho } : {}),
    ...(opcoes.rotacao !== undefined ? { rotacao: opcoes.rotacao } : {}),
    ...(opcoes.moldura !== undefined ? { moldura: opcoes.moldura } : {}),
    ...(opcoes.presa !== undefined ? { presa: opcoes.presa } : {}),
  };

  const resp = await ponta.chamar('atelie_imagem_receber', payload);
  if (!resp.ok) throw new Error(resp.erro);
  const texto = resp.conteudo.map(c => (c.tipo === 'texto' ? c.texto ?? '' : '')).join('');
  let resultado: Record<string, unknown>;
  try {
    const parsed = JSON.parse(texto);
    resultado = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : { definido: true, resposta: parsed };
  } catch {
    resultado = { definido: true, resposta: texto };
  }

  if (opcoes.ver === true) {
    const respVer = await ponta.chamar('atelie_documento_ver', { id: opcoes.id });
    if (respVer.ok) {
      const img = respVer.conteudo.find(c => c.tipo === 'imagem' && typeof c.dados === 'string' && typeof c.mime === 'string');
      if (img && img.dados && img.mime) {
        return { ...resultado, vista: { dados: img.dados, mime: img.mime } };
      }
    }
  }

  return resultado;
}
