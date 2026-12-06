import { contextoDe, criarTela, type Contexto } from './canvas.ts';
import { desfocarAlfa } from './desfocar.ts';
import { caixaDasPartes, type Parte } from './descricao.ts';
import { pintarMaterial, tom, materialDe } from './materiais.ts';

export function caixaDe(p: Parte): { x: number; y: number; w: number; h: number } {
  if (p.forma === 'poli') { const pts = p.pts ?? [], xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2 === 1); const x0 = Math.min(...xs), y0 = Math.min(...ys); return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 }; }
  return { x: p.x! - p.w! / 2, y: p.y! - p.h! / 2, w: p.w!, h: p.h! };
}

export function caminho(ctx: Contexto, p: Parte): void {
  ctx.beginPath();
  if (p.forma === 'elipse') ctx.ellipse(p.x!, p.y!, p.w! / 2, p.h! / 2, 0, 0, Math.PI * 2);
  else if (p.forma === 'poli') { const pts = p.pts!; ctx.moveTo(pts[0]!, pts[1]!); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!); ctx.closePath(); }
  else if (p.raio) ctx.roundRect(p.x! - p.w! / 2, p.y! - p.h! / 2, p.w!, p.h!, p.raio);
  else ctx.rect(p.x! - p.w! / 2, p.y! - p.h! / 2, p.w!, p.h!);
}

export function ordenarPartes(partes: readonly Parte[]): Parte[] {
  return [...partes].sort((a, b) => a.z - b.z);
}

/**
 * Preenche uma parte desfocada sem `ctx.filter` (o WebKitGTK, do app de desktop, não tem): pinta numa tela à parte, do tamanho da parte,
 * desfoca o alfa e cola. Devolve `false` se o contexto não tem como (testes), e quem chama preenche com a borda dura.
 */
function preencherDesfocado(ctx: Contexto, p: Parte, cor: string, sigma: number): boolean {
  if (!('canvas' in ctx) || !ctx.canvas || typeof ctx.getTransform !== 'function' || typeof ctx.drawImage !== 'function') return false;
  const m = ctx.getTransform(), b = caixaDe(p), m3 = Math.ceil(sigma * 3) + 1;
  const cantos = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(([x, y]) => [m.a * x! + m.c * y! + m.e, m.b * x! + m.d * y! + m.f] as const);
  const x0 = Math.max(Math.floor(Math.min(...cantos.map(c => c[0]))) - m3, -m3), y0 = Math.max(Math.floor(Math.min(...cantos.map(c => c[1]))) - m3, -m3);
  const x1 = Math.min(Math.ceil(Math.max(...cantos.map(c => c[0]))) + m3, ctx.canvas.width + m3), y1 = Math.min(Math.ceil(Math.max(...cantos.map(c => c[1]))) + m3, ctx.canvas.height + m3);
  const w = x1 - x0, h = y1 - y0;
  if (w < 1 || h < 1) return true;
  const tela = criarTela(w, h), tc = contextoDe(tela, { willReadFrequently: true });
  // A cor enche a tela toda (o desfoque só mexe no alfa; fora da forma o RGB tem de ser o mesmo) e a forma vai para o alfa.
  tc.fillStyle = cor; tc.fillRect(0, 0, w, h);
  const img = tc.getImageData(0, 0, w, h), [r, g, bl] = [img.data[0]!, img.data[1]!, img.data[2]!];
  tc.clearRect(0, 0, w, h);
  tc.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0); tc.fillStyle = cor; caminho(tc, p); tc.fill();
  const alvo = tc.getImageData(0, 0, w, h), d = alvo.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = r; d[i + 1] = g; d[i + 2] = bl; }
  desfocarAlfa(d, w, h, sigma);
  tc.setTransform(1, 0, 0, 1, 0, 0); tc.putImageData(alvo, 0, 0);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(tela as CanvasImageSource, x0, y0); ctx.restore();
  return true;
}

/**
 * Renderizador Ilustrado: cada parte com sombra suave pela altura, material pintado, sombreado e traço de nanquim.
 * O contexto já está em metros; `res` (px por metro) só serve às sombras, que o canvas mede em pixels.
 */
export function desenharPartes(ctx: Contexto, partes: readonly Parte[], { res, seed = 1, sombras = true }: { res: number; seed?: number; sombras?: boolean }): void {
  ordenarPartes(partes).forEach((p, i) => {
    const b = caixaDe(p), s = seed * 31 + i;
    const alfa = p.alfa ?? 1;
    if (p.desfoque || p.brilho) {
      // Mancha macia ou emissiva: cor chapada (desfocada se houver `desfoque`, somada se `brilho`). Sem material, traço ou sombra.
      ctx.save(); ctx.globalAlpha = alfa;
      if (p.desfoque && 'filter' in ctx) ctx.filter = `blur(${Math.max(0.5, p.desfoque * res).toFixed(2)}px)`;
      if (p.brilho) ctx.globalCompositeOperation = 'lighter';
      const cor = materialDe(p.mat).base;
      if (!(p.desfoque && !('filter' in ctx) && preencherDesfocado(ctx, p, cor, Math.max(0.5, p.desfoque * res)))) { ctx.fillStyle = cor; caminho(ctx, p); ctx.fill(); }
      ctx.restore();
      return;
    }
    if (sombras && !p.semSombra && p.z > 0.03) {
      const leve = p.sombraLeve ? 0.35 : 1;
      ctx.save(); ctx.globalAlpha = alfa; ctx.shadowColor = `rgba(0,0,0,${0.55 * leve})`; ctx.shadowBlur = (0.04 + p.z * 0.08) * res; ctx.shadowOffsetX = ctx.shadowOffsetY = (0.015 + p.z * 0.045) * res * leve;
      ctx.fillStyle = '#000'; caminho(ctx, p); ctx.fill();
      // Oclusão de contato: uma sombra curta e centrada, que ancora a peça no chão (ou na peça de baixo) em qualquer direção.
      ctx.shadowColor = `rgba(0,0,0,${0.28 * (p.sombraLeve ? 0.5 : 1)})`; ctx.shadowBlur = (0.03 + Math.min(p.z, 1.2) * 0.05) * res; ctx.shadowOffsetX = ctx.shadowOffsetY = 0;
      caminho(ctx, p); ctx.fill(); ctx.restore();
    }
    ctx.save(); caminho(ctx, p); ctx.clip(); ctx.globalAlpha = alfa;
    pintarMaterial(ctx, p.mat, b, s, { dir: p.dir ?? 0 });
    if (p.suave) { ctx.restore(); return; }
    const g = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
    g.addColorStop(0, 'rgba(255,236,210,0.16)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
    ctx.fillStyle = g; ctx.fillRect(b.x, b.y, b.w, b.h);
    if (p.vidro) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.min(b.w, b.h) * 0.08; ctx.beginPath(); ctx.moveTo(b.x + b.w * 0.2, b.y + b.h); ctx.lineTo(b.x + b.w * 0.6, b.y); ctx.stroke(); }
    caminho(ctx, p); ctx.lineWidth = Math.min(0.06, Math.min(b.w, b.h) * 0.18); ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.stroke();
    ctx.restore();
    if (p.contorno !== false) {
      // Nanquim: firme só nas partes estruturais; leve e miúdo ganham um fio fino e ralo, sem o traço duplicado.
      const leve = p.contorno === 'leve' || p.detalhe === 3;
      caminho(ctx, p); ctx.strokeStyle = `rgba(14,10,12,${leve ? 0.28 : 0.8})`; ctx.lineWidth = leve ? 0.008 : 0.018; ctx.stroke();
      if (!leve) { ctx.save(); ctx.translate(0.004, -0.003); caminho(ctx, p); ctx.strokeStyle = 'rgba(14,10,12,0.22)'; ctx.lineWidth = 0.008; ctx.stroke(); ctx.restore(); }
    }
  });
}

/** Leva partes de uma face (u ao longo da parede, z do chão para cima) para o espaço da face (u, w = H − z). */
export function partesParaFace(partes: readonly Parte[], u: number, alturaDaParede: number): Parte[] {
  return partes.map(p => p.forma === 'poli' ? { ...p, pts: p.pts!.map((v, i) => (i % 2 ? alturaDaParede - v : u + v)) } : { ...p, x: u + p.x!, y: alturaDaParede - p.y! });
}

export { caixaDasPartes, tom, materialDe };
