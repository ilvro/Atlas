import { elipse, poli, type Parte } from '../descricao.ts';
import { tom } from '../materiais.ts';
import { mulberry32 } from '../ruido.ts';
import { LUZ_X, LUZ_Y, bolha, lente, sombraNoChao, tira } from '../organico.ts';
import { num, piso, type Receita } from './comum.ts';
import { ID, O, OURO, S, anel, arco, bloco, desgaste, em, osso, quadro, retR, type Quadro, type Tons } from './formas.ts';
import { desenhoDoOficio, entalheDe, escrever, sigilo, textoDe } from './tumba.ts';

// Os sarcófagos da tumba: pedra cinza entalhada, sem pintura. Três efígies (a orante de resplendor, o ossuário de costelas e
// espirais, a máscara solar de faixas), o rombo de quem bate por dentro e os braços longos de osso que saem dele e agarram o chão.
// O relevo é só luz e sombra: o fio claro a noroeste, a sombra a sudeste.

const LOUSA: Tons = { nanquim: '#121415', sombra: '#474c4c', base: '#686d6a', meio: '#808580', luz: '#9ea29b', brilho: '#c6c8be' };
const GRANITO: Tons = { nanquim: '#0d0e0f', sombra: '#34383a', base: '#4a4e4f', meio: '#585c5d', luz: '#6c706f', brilho: '#8a8d8a' };
const OSSO_VELHO = '#bdb6a2', GARRA = '#231f1a', ESCURO = '#070808', SULCO = '#191c1d';
const N = { contorno: 'leve' as const, sombraLeve: true, detalhe: 1 as const };
const D1: Partial<Parte> = { ...O, detalhe: 1 }, D2: Partial<Parte> = { ...O, detalhe: 2 }, D3: Partial<Parte> = { ...O, detalhe: 3 };
const inteiro = (v: number): number => Math.round(v);

/** Onde e com que pedra se entalha: o referencial (em unidades da efígie), a escala em metros, os tons e a altura do plano. */
interface Pincel { g: Quadro; s: number; t: Tons; z: number }
const desloca = (pts: number[], dx: number, dy: number): number[] => pts.map((v, i) => v + (i % 2 ? dy : dx));
const escala = (f: Quadro, s: number): Quadro => (u, v) => f(u * s, v * s);

/** Traço em relevo: a sombra a sudeste, o fio de luz a noroeste e o dorso por cima. */
function relevo(ps: Parte[], p: Pincel, uv: number[], w: number, ponta = 1, alto = 0): void {
  const pts = em(p.g, uv), W = w * p.s, d = W * 0.34, z = p.z + alto;
  ps.push(tira(desloca(pts, -LUZ_X * d, -LUZ_Y * d), W, p.t.nanquim, z, { ...D2, alfa: 0.8 }, ponta), tira(desloca(pts, LUZ_X * d, LUZ_Y * d), W * 0.85, p.t.brilho, z + 0.001, { ...D2, alfa: 0.75 }, ponta), tira(pts, W * 0.75, p.t.luz, z + 0.002, D2, ponta));
}
/** Sulco cavado: o fundo escuro e a parede de sudeste, que pega a luz. */
function sulco(ps: Parte[], p: Pincel, uv: number[], w: number, ponta = 1, alto = 0, cor = SULCO): void {
  const pts = em(p.g, uv), W = w * p.s, d = W * 0.35, z = p.z + alto;
  ps.push(tira(desloca(pts, -LUZ_X * d, -LUZ_Y * d), W * 0.9, p.t.brilho, z, { ...D3, alfa: 0.55 }, ponta), tira(pts, W, cor, z + 0.001, D2, ponta));
}
/** Volume em relevo (rosto, manto, medalhão): a sombra projetada, a borda de luz e o tampo. */
function bossa(ps: Parte[], p: Pincel, uv: number[], alto = 0, cor = p.t.luz): void {
  const pts = em(p.g, uv), d = 0.022 * p.s, z = p.z + alto;
  ps.push(poli(desloca(pts, -LUZ_X * d, -LUZ_Y * d), p.t.nanquim, z, { ...D2, alfa: 0.75 }), poli(desloca(pts, LUZ_X * d * 0.6, LUZ_Y * d * 0.6), p.t.brilho, z + 0.001, { ...D2, alfa: 0.7 }), poli(pts, cor, z + 0.002, D1));
  ps.push(poli(em(p.g, centrar(uv, 0.7, -0.03, -0.03)), tom(cor, 0.1), z + 0.003, { ...S, alfa: 0.5, detalhe: 2 }));
}
/** Encolhe (k) um contorno em torno do próprio centro e o desloca (dx, dy). */
function centrar(uv: number[], k: number, dx = 0, dy = 0): number[] {
  let cx = 0, cy = 0; const n = uv.length / 2; for (let i = 0; i < uv.length; i += 2) { cx += uv[i]!; cy += uv[i + 1]!; }
  cx /= n; cy /= n; return uv.map((v, i) => (i % 2 ? cy + (v - cy) * k + dy : cx + (v - cx) * k + dx));
}
const oval = (x: number, y: number, rx: number, ry: number, n = 18): number[] => anel(x, y, rx, ry, n).slice(0, -2);
/** Espiral de fora para dentro, a partir do ângulo `a0`. */
function espiralUV(x: number, y: number, R: number, voltas: number, sentido: number, a0 = 0, n = 28): number[] {
  const p: number[] = [];
  for (let k = 0; k <= n; k++) { const t = k / n, a = a0 + sentido * t * voltas * Math.PI * 2, d = R * (1 - t * 0.82); p.push(x + Math.cos(a) * d, y + Math.sin(a) * d); }
  return p;
}
/** Faixa de volutas correntes de (x0, y0) a (x1, y1): uma onda que se enrola em espiral, ora para um lado, ora para o outro. */
function volutas(ps: Parte[], p: Pincel, x0: number, y0: number, x1: number, y1: number, larg: number, n: number, w: number): void {
  const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L, P = L / n, R = Math.min(larg * 0.36, P * 0.36);
  const uv = (a: number, b: number): [number, number] => [x0 + ux * a - uy * b, y0 + uy * a + ux * b];
  for (let k = 0; k < n; k++) {
    const c = (k + 0.5) * P, lado = k % 2 ? 1 : -1, cx = c, cy = lado * larg * 0.06, onda: number[] = [];
    // a cauda: do pé da espiral anterior até a borda desta, por baixo (ou por cima) da faixa
    for (let j = 0; j <= 6; j++) { const t = j / 6, a = c - P * 0.5 + t * P * 0.5; onda.push(...uv(a, -lado * larg * 0.32 * Math.sin(t * Math.PI * 0.5) + lado * larg * 0.02)); }
    relevo(ps, p, onda, w, 0.8);
    const e = espiralUV(cx, cy, R, 1.15, lado, -lado * Math.PI / 2 + (lado < 0 ? Math.PI : 0), 22), pts: number[] = [];
    for (let i = 0; i < e.length; i += 2) pts.push(...uv(e[i]!, e[i + 1]!));
    relevo(ps, p, pts, w, 0.45);
  }
}
/** O medalhão do ofício: o disco em relevo, o aro e o desenho cavado no meio. */
function medalhao(ps: Parte[], p: Pincel, x: number, y: number, R: number, oficio: number, alto: number): void {
  if (oficio < 0 || oficio > 11) return;
  bossa(ps, p, oval(x, y, R, R, 20), alto, p.t.brilho);
  relevo(ps, p, anel(x, y, R * 0.86, R * 0.86, 20), 0.014, 1, alto + 0.004);
  const [cx, cy] = p.g(x, y);
  desenhoDoOficio(ps, oficio, cx, cy, R * 1.12 * p.s, p.z + alto + 0.01, SULCO);
}

// ---------- As três efígies, em unidades: a cabeça perto de v = −0,7, os pés em v = +0,9, os ombros em ±0,3 ----------

/** A orante (0): resplendor de raios finos, véu, mãos postas e o manto de pregas longas até a barra. */
function orante(ps: Parte[], p: Pincel, oficio: number): void {
  const hy = -0.66;
  for (let k = 0; k <= 16; k++) { const a = -Math.PI - 0.32 + k / 16 * (Math.PI + 0.64), r1 = k % 2 ? 0.29 : 0.38; relevo(ps, p, [Math.cos(a) * 0.15, hy + Math.sin(a) * 0.15, Math.cos(a) * r1, hy + Math.sin(a) * r1], 0.034, 0.25); }
  relevo(ps, p, arco(0, hy, 0.16, 0.16, -Math.PI - 0.32, 0.32, 18), 0.03);
  const manto = [-0.13, -0.5, -0.24, -0.44, -0.3, -0.1, -0.32, 0.4, -0.35, 0.84, -0.18, 0.88, 0, 0.86, 0.18, 0.88, 0.35, 0.84, 0.32, 0.4, 0.3, -0.1, 0.24, -0.44, 0.13, -0.5];
  bossa(ps, p, manto, 0.004);
  bossa(ps, p, [-0.15, -0.72, -0.12, -0.84, 0, -0.88, 0.12, -0.84, 0.15, -0.72, 0.17, -0.5, 0.1, -0.46, -0.1, -0.46, -0.17, -0.5], 0.008, p.t.meio);
  bossa(ps, p, oval(0, hy, 0.1, 0.125), 0.012, p.t.brilho);
  for (const l of [-1, 1]) sulco(ps, p, [l * 0.062, hy - 0.012, l * 0.03, hy - 0.004, l * 0.014, hy - 0.01], 0.01, 1, 0.016);
  sulco(ps, p, [0, hy - 0.002, 0.006, hy + 0.04], 0.008, 1, 0.016); sulco(ps, p, [-0.022, hy + 0.07, 0, hy + 0.074, 0.022, hy + 0.07], 0.009, 1, 0.016);
  for (const l of [-1, 1]) relevo(ps, p, [l * 0.22, -0.44, l * 0.22, -0.28, l * 0.1, -0.22, l * 0.03, -0.24], 0.05, 0.8, 0.014);
  for (const l of [-1, 1]) { const pts = em(p.g, [l * 0.028, -0.2, l * 0.035, -0.3, l * 0.006, -0.42, 0, -0.38, 0, -0.2]), d = 0.012 * p.s; ps.push(poli(desloca(pts, -LUZ_X * d, -LUZ_Y * d), p.t.nanquim, p.z + 0.02, { ...D2, alfa: 0.8 }), poli(pts, p.t.brilho, p.z + 0.021, D2)); }
  for (const x0 of [-0.2, -0.11, -0.03, 0.05, 0.13, 0.21]) sulco(ps, p, [x0 * 0.7, -0.14, x0 * 1.05 + 0.015, 0.3, x0 * 1.45, 0.83], 0.016, 0.4, 0.014);
  const barra: number[] = []; for (let k = 0; k <= 16; k++) { const u = -0.34 + k * 0.0425; barra.push(u, 0.82 + Math.sin(k * 1.6) * 0.018); } sulco(ps, p, barra, 0.016, 1, 0.014);
  for (const l of [-1, 1]) bossa(ps, p, oval(l * 0.075, 0.91, 0.055, 0.035, 12), 0.012, p.t.meio);
  medalhao(ps, p, 0, 0.36, 0.12, oficio, 0.02);
}

/** O ossuário (1): o crânio de boca aberta sob arcos, a coluna e as costelas, as espirais do quadril e o ventre em gomos. */
function ossuario(ps: Parte[], p: Pincel, oficio: number, meia: (v: number) => number): void {
  const hy = -0.64;
  for (const R of [0.21, 0.27, 0.33]) relevo(ps, p, arco(0, hy + 0.05, R * 0.82, R, -Math.PI - 0.15, 0.15, 16), 0.022, 0.6);
  bossa(ps, p, [-0.1, hy - 0.14, 0, hy - 0.19, 0.1, hy - 0.14, 0.13, hy - 0.02, 0.09, hy + 0.08, 0.06, hy + 0.17, -0.06, hy + 0.17, -0.09, hy + 0.08, -0.13, hy - 0.02], 0.006, p.t.brilho);
  for (const l of [-1, 1]) ps.push(poli(em(p.g, oval(l * 0.05, hy - 0.02, 0.038, 0.034, 10)), ESCURO, p.z + 0.012, D1));
  ps.push(poli(em(p.g, [-0.012, hy + 0.035, 0.012, hy + 0.035, 0, hy + 0.07]), ESCURO, p.z + 0.012, D2), poli(em(p.g, oval(0, hy + 0.12, 0.042, 0.05, 12)), ESCURO, p.z + 0.012, D1));
  for (let k = -2; k <= 2; k++) sulco(ps, p, [k * 0.018, hy + 0.075, k * 0.018, hy + 0.09], 0.008, 1, 0.012);
  for (let v = -0.44; v <= 0.3; v += 0.058) bossa(ps, p, oval(0, v, 0.034, 0.02, 10), 0.01, p.t.brilho);
  for (let i = 0; i < 6; i++) { const v = -0.4 + i * 0.07, w = 0.27 - i * 0.012; for (const l of [-1, 1]) relevo(ps, p, [l * 0.035, v, l * w * 0.6, v - 0.015, l * w, v + 0.05, l * (w - 0.02), v + 0.15], 0.026, 0.45, 0.008); }
  for (const l of [-1, 1]) {
    relevo(ps, p, [l * 0.31, -0.46, l * 0.3, -0.1, l * 0.25, 0.12], 0.04, 0.7, 0.012);
    for (let f = 0; f < 4; f++) relevo(ps, p, [l * 0.25, 0.12, l * (0.23 - f * 0.03), 0.2 + f * 0.012, l * (0.17 - f * 0.03), 0.22 + f * 0.02], 0.014, 0.3, 0.014);
    relevo(ps, p, espiralUV(l * 0.17, 0.3, 0.095, 1.5, l, -Math.PI / 2), 0.026, 0.5, 0.012);
  }
  for (let k = 0; k < 9; k++) { const v = 0.44 + k * 0.058, w = meia(v) - 0.07; relevo(ps, p, [-w, v - 0.02, -w * 0.5, v + 0.012, 0, v + 0.03, w * 0.5, v + 0.012, w, v - 0.02], 0.022, 0.6, 0.006); }
  for (const l of [-1, 1]) relevo(ps, p, [l * (meia(-0.42) - 0.05), -0.42, l * (meia(0.4) - 0.04), 0.4, l * (meia(0.86) - 0.04), 0.86], 0.03, 1, 0.004);
  medalhao(ps, p, 0, 0.32, 0.075, oficio, 0.02);
}

/** A máscara solar (2): coroa de raios pontudos, a máscara de três olhos, o colar cravejado e as faixas de espirais. */
function mascaraSolar(ps: Parte[], p: Pincel, oficio: number, meia: (v: number) => number, raio = 0.52): void {
  const hy = -0.68;
  for (let k = 0; k <= 14; k++) { const a = -Math.PI - 0.42 + k / 14 * (Math.PI + 0.84), r1 = (k % 2 ? 0.8 : 1) * raio, b = 0.07, ca = Math.cos(a), sa = Math.sin(a); bossa(ps, p, [ca * 0.2 - sa * b, hy + sa * 0.2 + ca * b, ca * r1, hy + sa * r1, ca * 0.2 + sa * b, hy + sa * 0.2 - ca * b], 0, p.t.meio); }
  relevo(ps, p, arco(0, hy, 0.2, 0.2, -Math.PI - 0.42, 0.42, 18), 0.03, 1, 0.004);
  bossa(ps, p, oval(0, hy, 0.12, 0.16), 0.008, p.t.brilho);
  for (const l of [-1, 1]) { const [x, y] = p.g(l * 0.05, hy - 0.01); ps.push(lente(x - l * 0.03 * p.s, y, l < 0 ? 0 : Math.PI, 0.06 * p.s, 0.022 * p.s, ESCURO, p.z + 0.014, D1)); sulco(ps, p, [l * 0.015, hy - 0.05, l * 0.05, hy - 0.06, l * 0.085, hy - 0.045], 0.009, 1, 0.014); }
  sulco(ps, p, [0, hy - 0.02, 0, hy + 0.05], 0.01, 1, 0.014); sulco(ps, p, [-0.03, hy + 0.09, 0, hy + 0.095, 0.03, hy + 0.09], 0.012, 1, 0.014);
  bossa(ps, p, oval(0, hy - 0.1, 0.022, 0.022, 10), 0.016, p.t.luz);
  for (const R of [0.2, 0.3]) relevo(ps, p, arco(0, -0.6, R * 1.15, R, Math.PI * 0.12, Math.PI * 0.88, 14), 0.026, 1, 0.006);
  for (let k = 0; k <= 10; k++) { const a = Math.PI * (0.16 + k * 0.068); bossa(ps, p, oval(Math.cos(a) * 0.29, -0.6 + Math.sin(a) * 0.25, 0.016, 0.016, 8), 0.01, p.t.brilho); }
  for (const v of [-0.28, -0.17]) relevo(ps, p, [-meia(v) + 0.05, v, meia(v) - 0.05, v], 0.024, 1, 0.006);
  relevo(ps, p, espiralUV(0, -0.225, 0.045, 1.3, 1), 0.016, 0.5, 0.01);
  const faixas = [-0.06, 0.18, 0.42, 0.66, 0.88];
  for (const v of faixas) relevo(ps, p, [-meia(v) + 0.04, v, 0, v + 0.012, meia(v) - 0.04, v], 0.026, 1, 0.006);
  for (let k = 0; k < faixas.length - 1; k++) {
    const v = (faixas[k]! + faixas[k + 1]!) / 2, R = Math.min(0.08, (faixas[k + 1]! - faixas[k]!) * 0.36);
    if (k === 0 && oficio >= 0 && oficio <= 11) { medalhao(ps, p, 0, v, 0.09, oficio, 0.02); for (const l of [-1, 1]) relevo(ps, p, espiralUV(l * 0.2, v, R, 1.4, l), 0.02, 0.5, 0.01); continue; }
    for (const l of [-1, 1]) relevo(ps, p, espiralUV(l * 0.11, v, R, 1.4, l * (k % 2 ? 1 : -1)), 0.02, 0.5, 0.01);
    for (const l of [-1, 1]) for (const dv of [-0.05, 0.05]) bossa(ps, p, oval(l * (meia(v) - 0.08), v + dv, 0.014, 0.014, 8), 0.01, p.t.brilho);
  }
}

/** A efígie de um modelo (0, 1 ou 2) no pincel dado; `meia(v)` é a meia-largura do corpo na altura v. */
function efigie(ps: Parte[], p: Pincel, modelo: number, oficio: number, meia: (v: number) => number, raio?: number): void {
  if (modelo === 1) ossuario(ps, p, oficio, meia); else if (modelo === 2) mascaraSolar(ps, p, oficio, meia, raio); else orante(ps, p, oficio);
}

/** Os contornos (em unidades) dos três corpos: caixa chanfrada, cápsula de cabeça redonda e o casulo de ombros. */
function contorno(modelo: number): number[] {
  if (modelo === 1) return [...arco(0, -0.6, 0.4, 0.4, Math.PI, Math.PI * 2, 14), 0.38, 0.8, 0.44, 0.86, 0.44, 0.99, -0.44, 0.99, -0.44, 0.86, -0.38, 0.8];
  if (modelo === 2) return [...arco(0, -0.7, 0.3, 0.28, Math.PI, Math.PI * 2, 12), 0.42, -0.52, 0.46, -0.3, 0.4, 0.9, 0.34, 0.99, -0.34, 0.99, -0.4, 0.9, -0.46, -0.3, -0.42, -0.52];
  return [-0.4, -1, 0.4, -1, 0.48, -0.92, 0.5, -0.6, 0.44, 0.92, 0.38, 0.99, -0.38, 0.99, -0.44, 0.92, -0.5, -0.6, -0.48, -0.92];
}
/** Meia-largura do contorno na altura v (o ponto mais largo da linha horizontal). */
function meiaLargura(pts: number[]): (v: number) => number {
  return v => { let m = 0; const n = pts.length / 2; for (let i = 0; i < n; i++) { const ax = pts[i * 2]!, ay = pts[i * 2 + 1]!, bx = pts[((i + 1) % n) * 2]!, by = pts[((i + 1) % n) * 2 + 1]!; if ((ay - v) * (by - v) <= 0 && ay !== by) m = Math.max(m, Math.abs(ax + (bx - ax) * (v - ay) / (by - ay))); } return m; };
}

/** O corpo de pedra: a espessura que aparece a sudeste, o nanquim, o tampo com a luz a noroeste e a moldura em relevo. */
function corpo(ps: Parte[], p: Pincel, uv: number[], moldura: boolean): void {
  const z = p.z, at = (k: number, dx = 0, dy = 0) => em(p.g, centrar(uv, k, dx, dy));
  ps.push(poli(at(1, 0.07, 0.06), p.t.nanquim, z - 0.04, N), poli(at(0.99, 0.055, 0.045), p.t.sombra, z - 0.035, D1));
  ps.push(poli(at(1.02, 0.008, 0.01), p.t.nanquim, z - 0.02, { contorno: 'leve', semSombra: true, detalhe: 1 }), poli(at(1), p.t.base, z - 0.015, D1));
  ps.push(poli(at(0.9, LUZ_X * 0.03, LUZ_Y * 0.03), p.t.meio, z - 0.01, { ...S, detalhe: 1 }), poli(at(0.55, LUZ_X * 0.12, LUZ_Y * 0.1), p.t.luz, z - 0.008, { ...S, alfa: 0.45, detalhe: 2 }));
  if (moldura) relevo(ps, p, [...centrar(uv, 0.9), ...centrar(uv, 0.9).slice(0, 2)], 0.028, 1, -0.006);
}

/** Rosto raspado a cinzel, o rombo aberto por dentro com rachaduras e as unhadas em volta: o que já não está quieto. */
function rasgado(ps: Parte[], p: Pincel, r: () => number, hy: number | null, hx: number, hyR: number): void {
  if (hy !== null) {
  ps.push(poli(em(p.g, bolha(0, hy, 0.15, 0.17, 14, 0.18, r)), p.t.sombra, p.z + 0.03, D1), poli(em(p.g, bolha(0.01, hy + 0.01, 0.12, 0.14, 12, 0.2, r)), p.t.base, p.z + 0.031, { ...S, detalhe: 2 }));
  for (let k = 0; k < 16; k++) { const x = (r() - 0.5) * 0.24, y = hy + (r() - 0.5) * 0.28, a = r() * 3; sulco(ps, p, [x, y, x + Math.cos(a) * 0.06, y + Math.sin(a) * 0.06], 0.012, 0.4, 0.032); }
  }
  for (let k = 0; k < 7; k++) {
    let a = k / 7 * Math.PI * 2 + r() * 0.5, x = hx + Math.cos(a) * 0.15, y = hyR + Math.sin(a) * 0.13; const pts = [x, y];
    for (let j = 0; j < 4; j++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * (0.06 + r() * 0.05); y += Math.sin(a) * (0.06 + r() * 0.05); pts.push(x, y); }
    sulco(ps, p, pts, 0.016, 0.3, 0.03, ESCURO);
  }
  for (let g = 0; g < 4; g++) { const a = g * 1.6 + r(), x = hx + Math.cos(a) * 0.2, y = hyR + Math.sin(a) * 0.2; for (let u = 0; u < 4; u++) sulco(ps, p, [x + u * 0.022, y, x + u * 0.024 + Math.cos(a) * 0.12, y + Math.sin(a) * 0.12], 0.008, 0.3, 0.031); }
  const rombo = bolha(hx, hyR, 0.17, 0.14, 14, 0.25, r);
  ps.push(poli(em(p.g, centrar(rombo, 1.18)), p.t.nanquim, p.z + 0.034, { ...D1, alfa: 0.8 }), poli(em(p.g, rombo), ESCURO, p.z + 0.036, D1), poli(em(p.g, centrar(rombo, 0.6, 0.02, 0.03)), '#000000', p.z + 0.037, D2));
  for (let k = 0; k < 6; k++) { const a = r() * 6.28, d = 0.17 + r() * 0.06; ps.push(poli(em(p.g, bolha(hx + Math.cos(a) * d, hyR + Math.sin(a) * d * 0.85, 0.03, 0.022, 6, 0.3, r)), p.t.luz, p.z + 0.038, { contorno: 'leve', semSombra: true, detalhe: 2 })); }
}

/**
 * Um braço longo de osso saindo de (x, y) para `ang`: úmero, o cotovelo erguido (dobrado para `dobra`), rádio e ulna, e a mão
 * espalmada no chão com dedos compridos e garras. Sobe da boca (`z0`) até o cotovelo e desce até o chão, por isso faz sombra.
 */
export function bracoDeOsso(ps: Parte[], r: () => number, x: number, y: number, ang: number, L: number, z0: number, dobra: number): void {
  const c = Math.cos(ang), s = Math.sin(ang), nx = -s, ny = c;
  const ex = x + c * L * 0.5 + nx * dobra * L * 0.36, ey = y + s * L * 0.5 + ny * dobra * L * 0.36, wx = x + c * L - nx * dobra * L * 0.06, wy = y + s * L - ny * dobra * L * 0.06, zc = z0 + 0.5;
  osso(ps, x, y, Math.atan2(ey - y, ex - x), Math.hypot(ex - x, ey - y), 0.062, z0 + 0.2, OSSO_VELHO, r);
  const af = Math.atan2(wy - ey, wx - ex), lf = Math.hypot(wx - ex, wy - ey), px = -Math.sin(af) * 0.022, py = Math.cos(af) * 0.022;
  osso(ps, ex, ey, af, lf, 0.046, zc * 0.5, OSSO_VELHO, r);
  ps.push(tira([ex - px, ey - py, (ex + wx) / 2 - px * 1.6, (ey + wy) / 2 - py * 1.6, wx - px * 0.5, wy - py * 0.5], 0.016, tom(OSSO_VELHO, -0.25), zc * 0.5 + 0.01, { contorno: 'leve', semSombra: true, detalhe: 2 }, 0.6));
  ps.push(elipse(ex, ey, 0.085, 0.075, OSSO_VELHO, zc, N), elipse(ex + LUZ_X * 0.015, ey + LUZ_Y * 0.015, 0.04, 0.032, tom(OSSO_VELHO, 0.3), zc + 0.002, { ...S, detalhe: 2 }));
  for (let k = 0; k < 2; k++) { const t = 0.3 + k * 0.35, dx = x + (ex - x) * t, dy = y + (ey - y) * t; ps.push(tira([dx, dy, dx + 0.01, dy + 0.08 + r() * 0.08], 0.014, '#2c2a22', z0 + 0.19, { ...O, alfa: 0.7, detalhe: 3 }, 0.2)); }
  const hx = wx + Math.cos(af) * 0.05, hy = wy + Math.sin(af) * 0.05;
  ps.push(lente(wx - Math.cos(af) * 0.02, wy - Math.sin(af) * 0.02, af, 0.16, 0.1, OSSO_VELHO, 0.08, N));
  for (let j = 0; j < 5; j++) {
    const polegar = j === 4, fa = polegar ? af - 1.15 : af + (j - 1.5) * 0.3 + (r() - 0.5) * 0.12, Lf = polegar ? 0.13 : 0.22 + r() * 0.1, curva = (r() - 0.5) * 0.7;
    const bx = hx + (polegar ? -Math.sin(af) * -0.04 : -Math.sin(af) * (j - 1.5) * 0.026), by = hy + (polegar ? Math.cos(af) * -0.04 : Math.cos(af) * (j - 1.5) * 0.026), pts = [bx, by];
    let a = fa, px2 = bx, py2 = by;
    for (let k = 0; k < 3; k++) { px2 += Math.cos(a) * Lf / 3; py2 += Math.sin(a) * Lf / 3; pts.push(px2, py2); a += curva * 0.5; }
    ps.push(tira(pts, 0.024, OSSO_VELHO, 0.07, N, 0.55));
    for (let k = 1; k < 3; k++) ps.push(elipse(pts[k * 2]!, pts[k * 2 + 1]!, 0.032, 0.03, tom(OSSO_VELHO, 0.08), 0.072, { contorno: 'leve', semSombra: true, detalhe: 3 }));
    ps.push(lente(px2, py2, a, 0.08, 0.022, GARRA, 0.074, { contorno: 'leve', semSombra: true, detalhe: 2 }));
  }
}

/** Sarcófago de pé num plinto, inclinado para trás: o corpo de pedra entalhado com a efígie, ou rasgado com os braços para fora. */
function sarcofagoDePe(seed: number, estado: number, oficio: number, modelo: number, bracos: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], uv = contorno(modelo), meia = meiaLargura(uv);
  sombraNoChao(ps, [-0.78, -1.08, 0.82, -1.08, 0.86, 1.18, -0.76, 1.18], 0.02, '#0a0909', 0.65);
  bloco(ps, ID, 1.36, 2.24, GRANITO, 0.16, 0.08); desgaste(ps, r, ID, 1.36, 2.24, GRANITO, 0.16, 4);
  const p: Pincel = { g: quadro(0, 0.02), s: 1, t: LOUSA, z: 0.62 };
  corpo(ps, p, uv, modelo !== 1);
  if (modelo === 0) { ps.push(poli(em(p.g, centrar(uv, 0.8, 0, 0.01)), LOUSA.sombra, p.z - 0.004, D1), poli(em(p.g, centrar(uv, 0.78, -0.01, 0.015)), LOUSA.base, p.z - 0.003, { ...S, detalhe: 1 })); for (const l of [-1, 1]) volutas(ps, p, l * 0.43, -0.78, l * 0.4, 0.76, 0.09, 6, 0.016); }
  efigie(ps, p, modelo, estado === 1 ? -1 : oficio, meia);
  if (estado === 1) {
    rasgado(ps, p, r, modelo === 1 ? -0.64 : -0.68, 0, -0.06);
    const n = Math.min(7, Math.max(0, bracos)), ang = [Math.PI / 2 - 0.1, 0.2, Math.PI - 0.25, 0.95, Math.PI - 0.9, -0.45, Math.PI + 0.5], orig: [number, number][] = [[0, -0.04], [0.42, 0.2], [-0.42, -0.25], [0.4, 0.6], [-0.38, 0.55], [0.44, -0.4], [-0.44, -0.6]];
    for (let k = 0; k < n; k++) bracoDeOsso(ps, r, orig[k]![0], orig[k]![1] + 0.02, ang[k]! + (r() - 0.5) * 0.2, (k === 0 ? 1.4 : 1.15) + r() * 0.4, 0.72, k % 2 ? 1 : -1);
  }
  return ps;
}

/** Sarcófago de arca (deitado): o plinto, as colunas dos cantos, a caixa e a tampa com volutas e a efígie; a tampa pode estar
 * empurrada de lado, com a fresta escura e os braços que saem por ela e pelas rachaduras. */
function sarcofagoDeArca(seed: number, modelo: number, oficio: number, aberta: boolean, bracos: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, [-0.84, -1.42, 0.86, -1.42, 0.9, 1.46, -0.84, 1.46], 0.02, '#0a0909', 0.65);
  bloco(ps, ID, 1.62, 2.72, GRANITO, 0.14, 0.08); desgaste(ps, r, ID, 1.62, 2.72, GRANITO, 0.14, 4);
  bloco(ps, ID, 1.36, 2.46, LOUSA, 0.74, 0.1); desgaste(ps, r, ID, 1.36, 2.46, LOUSA, 0.74, 3);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const f = quadro(sx * 0.66, sy * 1.21); bloco(ps, f, 0.3, 0.3, LOUSA, 0.82, 0.07); bloco(ps, f, 0.18, 0.18, GRANITO, 0.86, 0.04); }
  if (aberta) ps.push(poli(retR(ID, 0, 0, 1.12, 2.22, 0.04), ESCURO, 0.86, D1), poli(retR(ID, -0.04, -0.05, 1.02, 2.1, 0.04), '#000000', 0.861, D2));
  const f = aberta ? quadro(0.2, 0.26, 0.1) : ID;
  bloco(ps, f, 1.4, 2.5, LOUSA, 0.92, 0.11);
  const p: Pincel = { g: f, s: 1, t: LOUSA, z: 0.95 };
  ps.push(poli(retR(f, 0, 0, 1.0, 2.1, 0.04), LOUSA.sombra, 0.948, D1), poli(retR(f, -0.01, -0.01, 0.97, 2.07, 0.04), LOUSA.base, 0.949, { ...S, detalhe: 1 }));
  for (const l of [-1, 1]) { volutas(ps, p, l * 0.6, -1.08, l * 0.6, 1.08, 0.15, 8, 0.02); volutas(ps, p, -0.44, l * 1.13, 0.44, l * 1.13, 0.12, 3, 0.018); }
  const k = 0.95, g: Pincel = { g: escala(f, k), s: k, t: LOUSA, z: 0.955 };
  if (modelo !== 0) corpo(ps, g, centrar(contorno(modelo), 0.92), false);
  efigie(ps, g, modelo, oficio, modelo === 0 ? () => 0.38 : meiaLargura(centrar(contorno(modelo), 0.92)), 0.44);
  const n = Math.min(8, Math.max(0, bracos));
  if (n > 0) {
    // a tampa rachou de dentro: o rombo no peito e as fendas
    rasgado(ps, g, r, null, 0.06, 0.1);
    const orig: [number, number, number][] = aberta
      ? [[-0.62, -0.6, Math.PI + 0.2], [-0.62, 0.5, Math.PI - 0.3], [-0.3, -1.18, -Math.PI / 2 - 0.4], [0.06, 0.1, Math.PI / 2 + 0.6], [-0.62, 0, Math.PI + 0.05], [0.3, -1.12, -Math.PI / 2 + 0.3], [0.9, 0.6, 0.3], [0.9, -0.4, -0.2]]
      : [[0.06, 0.1, Math.PI / 2 + 0.4], [0.06, 0.1, 0.1], [0.06, 0.1, Math.PI - 0.1], [0.7, -0.6, -0.3], [-0.7, 0.6, Math.PI + 0.3], [0.7, 0.7, 0.5], [-0.7, -0.7, Math.PI - 0.4], [0.3, 1.25, Math.PI / 2]];
    for (let j = 0; j < n; j++) { const [x, y, a] = orig[j]!, [ox, oy] = j < 3 && !aberta ? g.g(x, y) : [x, y]; bracoDeOsso(ps, r, ox, oy, a + (r() - 0.5) * 0.25, 1.15 + r() * 0.4, 1.0, j % 2 ? 1 : -1); }
  }
  return ps;
}

/** Sarcófago real aberto e vazio: a caixa de lousa sobre o plinto, as colunas dos cantos, os sigilos cavados na borda e o fundo escuro. */
function sarcofagoVazio(seed: number, placa: boolean, entalhe: number[] | null): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, [-1.52, -2.42, 1.54, -2.42, 1.56, 2.46, -1.5, 2.46], 0.02, '#0a0909', 0.65);
  bloco(ps, ID, 2.9, 4.6, GRANITO, 0.2, 0.16); desgaste(ps, r, ID, 2.9, 4.6, GRANITO, 0.2, 5);
  bloco(ps, ID, 2.4, 4.1, LOUSA, 0.9, 0.12); desgaste(ps, r, ID, 2.4, 4.1, LOUSA, 0.9, 4);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const f = quadro(sx * 1.16, sy * 1.99); bloco(ps, f, 0.42, 0.42, LOUSA, 1.0, 0.08); bloco(ps, f, 0.26, 0.26, GRANITO, 1.05, 0.05); }
  const p: Pincel = { g: ID, s: 1, t: LOUSA, z: 0.93 };
  for (const l of [-1, 1]) { volutas(ps, p, -0.72, l * 1.9, 0.72, l * 1.9, 0.2, 4, 0.026); volutas(ps, p, l * 1.12, -1.6, l * 1.12, 1.6, 0.14, 8, 0.02); }
  ps.push(poli(retR(ID, 0, 0, 1.76, 3.42, 0.08), LOUSA.nanquim, 0.91, { contorno: 'leve', semSombra: true, detalhe: 1 }), poli(retR(ID, 0.08, 0.1, 1.6, 3.24, 0.06), '#1a1c1c', 0.912, D1), poli(retR(ID, 0.14, 0.16, 1.4, 3.0, 0.05), '#262928', 0.913, { ...S, detalhe: 1 }));
  for (let k = 0; k < 12; k++) { const y = -1.5 + k * 0.272; for (const l of [-1, 1]) sigilo(ps, quadro(l * 0.98, y), k + (l > 0 ? 3 : 0), 0.16, k % 3 ? SULCO : OURO.sombra, 0.935, { alfa: 0.9 }); }
  const cy = 0.35;
  if (entalhe) ps.push(poli(entalhe.map((v, k) => v * 0.74 + (k % 2 ? 0.34 : 0.06) + 0.02), '#000000', 0.93, { ...S, detalhe: 1 }), poli(entalhe.map((v, k) => v * 0.74 + (k % 2 ? 0.34 : 0.06)), '#8c8a80', 0.932, { ...S, detalhe: 1 }));
  else {
    ps.push(elipse(0.06, cy, 0.86, 0.86, ESCURO, 0.93, D1), tira(anel(0.06, cy, 0.5), 0.05, '#5c5e5a', 0.935, D1));
    for (let k = 0; k < 14; k++) { const a = k * Math.PI / 7, d = k % 2 ? 0.64 : 0.74; ps.push(lente(0.06 + Math.cos(a) * 0.5, cy + Math.sin(a) * 0.5, a + 0.25, d - 0.46, 0.09, ESCURO, 0.936, D2)); }
  }
  for (let k = 0; k < 5; k++) { const x = (r() - 0.5) * 1.2, y = (r() - 0.5) * 2.8; ps.push(poli(bolha(x, y, 0.05 + r() * 0.07, 0.04 + r() * 0.05, 7, 0.4, r), '#3a3c3a', 0.94, { ...O, alfa: 0.8, detalhe: 3 })); }
  if (placa) { const f = quadro(0.06, -1.02, 0.04); bloco(ps, f, 1.1, 0.8, OURO, 0.95, 0.06); sigilo(ps, (u, v) => f(u, v - 0.16), 7, 0.3, OURO.nanquim, 0.97); for (let k = 0; k < 3; k++) ps.push(tira(em(f, [-0.42, 0.04 + k * 0.1, 0.38, 0.04 + k * 0.1]), 0.02, OURO.sombra, 0.97, D2)); }
  return ps;
}

/** A tampa da arca real, de face para baixo: a borda de encaixe em relevo, uma quina lascada e a frase riscada em muitas mãos. */
function tampaVirada(seed: number, texto: string): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], forma = (k: number, dx = 0, dy = 0) => retR(quadro(dx, dy), 0, 0, 1.7 * k, 3.7 - 1.7 * (1 - k), 0.12 * k);
  sombraNoChao(ps, forma(1.06), 0.02, '#0a0909', 0.6);
  ps.push(poli(forma(1.03, 0.03, 0.05), LOUSA.nanquim, 0.5, N), poli(forma(1), LOUSA.luz, 0.51, D1), poli(forma(0.86), LOUSA.sombra, 0.52, { contorno: 'leve', semSombra: true, detalhe: 1 }), poli(forma(0.82, 0.03, 0.04), LOUSA.base, 0.522, { ...S, detalhe: 1 }));
  ps.push(poli([0.85, -1.85, 0.5, -1.85, 0.62, -1.62, 0.85, -1.5], LOUSA.sombra, 0.53, D2), poli([0.82, -1.8, 0.56, -1.8, 0.64, -1.66, 0.82, -1.56], LOUSA.base, 0.531, D2));
  relevo(ps, { g: ID, s: 1, t: LOUSA, z: 0.515 }, [...forma(0.93), ...forma(0.93).slice(0, 2)], 0.03);
  for (let y = -0.6; y < 0.55; y += 0.15) escrever(ps, quadro(0, 0, Math.PI / 2 + (r() - 0.5) * 0.03), texto, -1.5 + r() * 0.25, y, 0.11, 0.075, 2.9, r() < 0.8 ? '#4a1c12' : '#141010', 0.53, 0.014, r, 0.85);
  return ps;
}

// ---------- Receitas ----------
const T = { generos: ['antiguidade', 'deserto', 'fantasia'], kit: 'tumba' }, FN = ['templo', 'cripta', 'porao'];
const campo = (id: string, rotulo: string, padrao: number, min: number, max: number, passo: number) => ({ id, rotulo, tipo: 'numero' as const, padrao, min, max, passo });
const i = (p: { seed: number; params: Record<string, unknown> }, id: string, padrao: number, max: number): number => inteiro(num(p, id, padrao, 0, max));
const MODELO = campo('modelo', 'Efígie (0 orante, 1 ossuário, 2 máscara solar)', 0, 0, 2, 1);

export const RECEITAS_DOS_SARCOFAGOS: Receita[] = [
  { id: 'sarcofago-de-pe', nome: 'Sarcófago de pé', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['sarcofago', 'de-pe', 'efigie', 'pedra', 'entalhado', 'espirais', 'tumba', 'cripta', 'bracos', 'horror'], pegada: [1.5, 2.3], altura: 2.2,
    campos: [MODELO, campo('estado', 'Estado (0 inteiro, 1 rasgado e sem rosto)', 0, 0, 1, 1), campo('oficio', 'Desenho do ofício (0 a 11)', 0, 0, 11, 1), campo('bracos', 'Braços para fora, se rasgado (0 a 7)', 0, 0, 7, 1)],
    gerar: p => piso([1.5, 2.3], sarcofagoDePe(p.seed, i(p, 'estado', 0, 1), i(p, 'oficio', 0, 11), i(p, 'modelo', 0, 2), i(p, 'bracos', 0, 7))) },
  { id: 'sarcofago-de-arca', nome: 'Sarcófago de arca', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['sarcofago', 'arca', 'tumulo', 'jazigo', 'efigie', 'pedra', 'entalhado', 'espirais', 'tumba', 'cripta', 'bracos', 'horror'], pegada: [1.7, 2.8], altura: 1.1,
    campos: [MODELO, campo('oficio', 'Desenho do ofício (0 a 11; 12 sem)', 12, 0, 12, 1), campo('aberta', 'Tampa empurrada de lado (0 ou 1)', 0, 0, 1, 1), campo('bracos', 'Braços para fora (0 a 8)', 0, 0, 8, 1)],
    gerar: p => piso([1.7, 2.8], sarcofagoDeArca(p.seed, i(p, 'modelo', 0, 2), i(p, 'oficio', 12, 12), i(p, 'aberta', 0, 1) === 1, i(p, 'bracos', 0, 8))) },
  { id: 'sarcofago-vazio', nome: 'Sarcófago real aberto', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['sarcofago', 'aberto', 'vazio', 'rei', 'placa', 'ouro', 'tumba'], pegada: [3, 4.8], altura: 1.1,
    campos: [campo('placa', 'Placa de ouro (0 ou 1)', 1, 0, 1, 1)], gerar: p => piso([3, 4.8], sarcofagoVazio(p.seed, i(p, 'placa', 1, 1) === 1, entalheDe(p.params))) },
  { id: 'tampa-de-sarcofago', nome: 'Tampa de sarcófago virada', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['tampa', 'sarcofago', 'virada', 'inscricao', 'frase', 'tumba'], pegada: [1.8, 3.8], altura: 0.5, gerar: p => piso([1.8, 3.8], tampaVirada(p.seed, textoDe(p.params))) },
];
