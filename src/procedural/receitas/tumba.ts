import { elipse, poli, ret, type Parte } from '../descricao.ts';
import { tom } from '../materiais.ts';
import { mulberry32 } from '../ruido.ts';
import { LUZ_X, LUZ_Y, bolha, lente, sombraNoChao, tira } from '../organico.ts';
import { num, parede, piso, type LuzDeReceita, type Receita } from './comum.ts';
import { BRONZE, ID, LATAO, MADEIRA, O, OURO, S, anel, arco, bloco, cilindro, desgaste, disco, em, osso, quadro, retR, type Quadro, type Tons } from './formas.ts';

// Tumba no deserto: sarcófagos de pé, espelhos de latão, portas de pedra, painéis pintados e inscrições. Arenito claro e pintura em
// ocre e azul-lápis; o ouro fica só nas peças de tesouro e nos sigilos. O `z` é moderado, como no resto do kit da antiguidade.

export const CALCARIO: Tons = { nanquim: '#2a2218', sombra: '#8a7a60', base: '#b4a284', meio: '#c8b798', luz: '#dccdb0', brilho: '#eee2ca' };
export const ARENITO: Tons = { nanquim: '#2a1c10', sombra: '#7e6646', base: '#a68c66', meio: '#bca27a', luz: '#d0b891', brilho: '#e6d2ae' };
const FERRUGEM: Tons = { nanquim: '#1c120c', sombra: '#4a3628', base: '#6a503c', meio: '#7e634a', luz: '#967a5e', brilho: '#b09878' };
const LINHO: Tons = { nanquim: '#1e170f', sombra: '#5e4e38', base: '#86735a', meio: '#9c8a6e', luz: '#b4a286', brilho: '#cdbd9f' };
const AZUL = '#27498c', OCRE = '#b0702a', OCRE_ESCURO = '#7c481c', TINTA = '#1e1612', CREME = '#e6d8b8', PRETO = '#0b0908', AREIA = '#c8b184';
const N = { contorno: 'leve' as const, sombraLeve: true, detalhe: 1 as const };

/** Letras de traço (0 a 1 em x e y, y para baixo): o bastante para inscrições em qualquer frase sem acento. */
const LETRAS: Record<string, number[][]> = {
  A: [[0, 1, 0.5, 0, 1, 1], [0.22, 0.6, 0.78, 0.6]], B: [[0, 1, 0, 0, 0.7, 0.1, 0.7, 0.42, 0, 0.5, 0.9, 0.6, 0.85, 0.95, 0, 1]], C: [[1, 0.12, 0.4, 0, 0, 0.5, 0.4, 1, 1, 0.88]],
  D: [[0, 0, 0, 1, 0.7, 0.9, 1, 0.5, 0.7, 0.1, 0, 0]], E: [[1, 0, 0, 0, 0, 1, 1, 1], [0, 0.5, 0.75, 0.5]], F: [[1, 0, 0, 0, 0, 1], [0, 0.5, 0.75, 0.5]],
  G: [[1, 0.12, 0.4, 0, 0, 0.5, 0.4, 1, 1, 0.9, 1, 0.55, 0.6, 0.55]], H: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0.5, 1, 0.5]], I: [[0.5, 0, 0.5, 1]], J: [[0.8, 0, 0.8, 0.8, 0.4, 1, 0, 0.8]],
  K: [[0, 0, 0, 1], [1, 0, 0, 0.55, 1, 1]], L: [[0, 0, 0, 1, 1, 1]], M: [[0, 1, 0.1, 0, 0.5, 0.65, 0.9, 0, 1, 1]], N: [[0, 1, 0, 0, 1, 1, 1, 0]],
  O: [[0.5, 0, 0, 0.5, 0.5, 1, 1, 0.5, 0.5, 0]], P: [[0, 1, 0, 0, 0.9, 0.1, 0.9, 0.45, 0, 0.55]], Q: [[0.5, 0, 0, 0.5, 0.5, 1, 1, 0.5, 0.5, 0], [0.6, 0.7, 1, 1]],
  R: [[0, 1, 0, 0, 0.9, 0.1, 0.9, 0.42, 0, 0.52, 1, 1]], S: [[1, 0.1, 0.4, 0, 0.05, 0.25, 0.95, 0.7, 0.6, 1, 0, 0.9]], T: [[0, 0, 1, 0], [0.5, 0, 0.5, 1]], U: [[0, 0, 0, 0.8, 0.5, 1, 1, 0.8, 1, 0]],
  V: [[0, 0, 0.5, 1, 1, 0]], W: [[0, 0, 0.2, 1, 0.5, 0.35, 0.8, 1, 1, 0]], X: [[0, 0, 1, 1], [1, 0, 0, 1]], Y: [[0, 0, 0.5, 0.5, 1, 0], [0.5, 0.5, 0.5, 1]], Z: [[0, 0, 1, 0, 0, 1, 1, 1]],
};
const FRASE_PADRAO = 'AQUI DORME O REI';
const textoDe = (p: Record<string, unknown>): string => {
  const t = typeof p.texto === 'string' ? p.texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z ]/g, '').trim().slice(0, 60) : '';
  return t || FRASE_PADRAO;
};
/** Escreve `texto` em traços a partir de (x, y), letra de `a` de altura, em até `max` metros; devolve a largura usada. */
function escrever(ps: Parte[], f: Quadro, texto: string, x: number, y: number, a: number, w: number, max: number, cor: string, z: number, esp: number, r: () => number, alfa = 1): number {
  let u = 0;
  for (const c of texto) {
    if (u + w > max) break;
    const dy = (r() - 0.5) * a * 0.12;
    for (const t of LETRAS[c] ?? []) ps.push(tira(em(f, t.map((v, i) => (i % 2 ? y + dy + v * a : x + u + v * w))), esp, cor, z, { ...O, alfa, detalhe: 2 }));
    u += w * (c === ' ' ? 0.9 : 1.4);
  }
  return u;
}

/** Um dos símbolos dourados das Horas: 0 sol nascente, 1 balança, 2 espelho, 3 tabuleta, 4 ampulheta, 5 olho, 6 barca, 7 coroa do eclipse. */
export function sigilo(ps: Parte[], f: Quadro, tipo: number, s: number, cor: string, z: number, extra: Partial<Parte> = {}): void {
  const e: Partial<Parte> = { ...O, detalhe: 2, ...extra }, k = s / 2, t = (pts: number[], w = 0.16) => ps.push(tira(em(f, pts.map(v => v * k)), k * w, cor, z, e));
  const roda = (x: number, y: number, rr: number) => t(anel(x, y, rr, rr, 16));
  switch (((tipo % 8) + 8) % 8) {
    case 0: t([-1, 0.6, 1, 0.6]); t(arco(0, 0.6, 0.55, 0.55, Math.PI, Math.PI * 2)); for (const a of [-2.6, -2.1, -1.57, -1.04, -0.54]) t([Math.cos(a) * 0.75, 0.6 + Math.sin(a) * 0.75, Math.cos(a) * 1.1, 0.6 + Math.sin(a) * 1.1]); break;
    case 1: t([0, -0.8, 0, 0.8]); t([-0.8, -0.5, 0.8, -0.5]); for (const l of [-0.8, 0.8]) { t([l - 0.3, 0.2, l, -0.5, l + 0.3, 0.2], 0.1); t(arco(l, 0.2, 0.32, 0.25, 0, Math.PI)); } break;
    case 2: roda(0, -0.25, 0.6); t([0, 0.35, 0, 0.95]); t([-0.35, 0.95, 0.35, 0.95]); break;
    case 3: t([-0.6, -0.8, 0.6, -0.8, 0.6, 0.8, -0.6, 0.8, -0.6, -0.8]); for (const y of [-0.4, 0, 0.4]) t([-0.3, y, 0.3, y], 0.1); break;
    case 4: t([-0.6, -0.85, 0.6, -0.85, -0.6, 0.85, 0.6, 0.85, -0.6, -0.85]); break;
    case 5: t(arco(0, 0.35, 0.95, 0.85, Math.PI * 1.1, Math.PI * 1.9)); t(arco(0, -0.45, 0.95, 0.85, Math.PI * 0.1, Math.PI * 0.9)); roda(0, 0, 0.22); break;
    case 6: t(arco(0, -0.2, 0.95, 0.8, Math.PI * 0.05, Math.PI * 0.95)); t([0, 0.5, 0, -0.5]); roda(0, -0.55, 0.28); break;
    default: roda(0, 0, 0.5); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, d = i % 2 ? 0.8 : 1; t([Math.cos(a) * 0.66, Math.sin(a) * 0.66, Math.cos(a) * d, Math.sin(a) * d], 0.11); }
  }
}

const inteiro = (v: number): number => Math.round(v);

/** Sarcófago de pé num plinto, inclinado para trás: o corpo antropoide pintado, com a face, as espirais e o desenho do ofício na tampa. */
function sarcofagoDePe(seed: number, estado: number, oficio: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], t: Tons = estado === 1 ? FERRUGEM : { nanquim: '#24160a', sombra: '#6e451f', base: '#946229', meio: '#a87434', luz: '#bd8a48', brilho: '#d8ac6c' };
  sombraNoChao(ps, [-0.75, -1.05, 0.8, -1.05, 0.85, 1.15, -0.75, 1.15], 0.02, '#0d0a08', 0.6);
  bloco(ps, ID, 1.5, 2.3, ARENITO, 0.18, 0.1); desgaste(ps, r, ID, 1.5, 2.3, ARENITO, 0.18, 3);
  const forma = (k: number, dx = 0, dy = 0): number[] => {
    const lado: [number, number][] = [[0, -0.98], [0.22, -0.94], [0.36, -0.78], [0.38, -0.6], [0.33, -0.48], [0.56, -0.34], [0.58, -0.05], [0.46, 0.5], [0.36, 0.88], [0.4, 0.98], [0, 1.0]];
    return [...lado.flatMap(([x, y]) => [x * k + dx, y * (0.5 + k * 0.5) + dy]), ...lado.slice(1, -1).reverse().flatMap(([x, y]) => [-x * k + dx, y * (0.5 + k * 0.5) + dy])];
  };
  ps.push(poli(forma(1.1, 0.04, 0.06), t.nanquim, 0.5, N), poli(forma(1.08), t.sombra, 0.55, { ...O, detalhe: 1 }), poli(forma(0.98), t.base, 0.6, { contorno: 'leve', semSombra: true, detalhe: 1 }));
  ps.push(poli(forma(0.84, LUZ_X * 0.05, LUZ_Y * 0.03), t.meio, 0.605, { ...S, detalhe: 1 }), poli(forma(0.5, LUZ_X * 0.14, LUZ_Y * 0.06), t.luz, 0.61, { ...S, alfa: 0.7, detalhe: 2 }));
  ps.push(tira([...forma(0.9), ...forma(0.9).slice(0, 2)], 0.025, t.sombra, 0.62, { ...O, alfa: 0.8, detalhe: 2 }));
  // Espirais em relevo nas espáduas e nas pernas: o modelo gótico dos que foram sepultados.
  const espiral = (x: number, y: number, R: number, l: number, cor: string) => { const p: number[] = []; for (let k = 0; k <= 20; k++) { const a = k * 0.6, d = R * (1 - k / 22); p.push(x + Math.cos(a) * d * l, y + Math.sin(a) * d); } ps.push(tira(p, 0.032, cor, 0.63, { ...O, detalhe: 2 })); };
  for (const l of [-1, 1]) { espiral(l * 0.36, -0.2, 0.15, l, estado === 1 ? t.sombra : AZUL); espiral(l * 0.28, 0.62, 0.11, l, estado === 1 ? t.sombra : OCRE_ESCURO); }
  if (estado === 1) {
    // O sem rosto: liso, riscado por dentro e por fora, com o buraco de onde saem os braços.
    for (let g = 0; g < 9; g++) { const x = -0.3 + r() * 0.5, y = -0.75 + r() * 1.5, a = 1.1 + r() * 0.9, l = 0.2 + r() * 0.24; for (let k = 0; k < 4; k++) ps.push(tira([x + k * 0.045, y, x + k * 0.045 + Math.cos(a) * l * 0.4, y + Math.sin(a) * l * 0.5, x + k * 0.05 + Math.cos(a) * l, y + Math.sin(a) * l], 0.018, k % 2 ? t.nanquim : t.brilho, 0.66, { ...O, alfa: 0.85, detalhe: 2 }, 0.2)); }
    ps.push(poli(bolha(0, -0.02, 0.2, 0.17, 12, 0.22, r), t.nanquim, 0.665, { contorno: 'leve', detalhe: 1 }), poli(bolha(0.01, 0, 0.15, 0.12, 12, 0.2, r), PRETO, 0.67, { ...O, detalhe: 1 }));
  } else {
    // Toucado azul, rosto pintado, colar de contas e a cena do ofício.
    ps.push(elipse(0, -0.7, 0.64, 0.5, AZUL, 0.64, { contorno: 'leve', semSombra: true, detalhe: 1 }));
    for (const l of [-1, 1]) { ps.push(ret(l * 0.25, -0.43, 0.2, 0.36, AZUL, 0.641, { contorno: 'leve', semSombra: true, raio: 0.04, detalhe: 2 })); for (let k = 0; k < 4; k++) ps.push(ret(l * 0.25, -0.56 + k * 0.085, 0.19, 0.022, OCRE, 0.645, { ...O, detalhe: 2 })); }
    for (let k = -3; k <= 3; k++) ps.push(tira([k * 0.06, -0.93 + Math.abs(k) * 0.015, k * 0.09, -0.82], 0.022, OCRE, 0.643, { ...O, detalhe: 3 }));
    const pele = ['#a8764a', '#8e5c38', '#b8885a', '#7a4c30'][inteiro(oficio) % 4]!;
    ps.push(elipse(0, -0.66, 0.36, 0.42, pele, 0.65, { contorno: 'leve', semSombra: true, detalhe: 1 }), elipse(-0.05, -0.71, 0.18, 0.22, tom(pele, 0.2), 0.652, { ...S, detalhe: 2 }));
    for (const l of [-1, 1]) ps.push(elipse(l * 0.085, -0.7, 0.1, 0.05, CREME, 0.656, { ...O, detalhe: 2 }), elipse(l * 0.08, -0.7, 0.045, 0.045, TINTA, 0.658, { ...O, detalhe: 2 }), tira([l * 0.02, -0.75, l * 0.09, -0.765, l * 0.165, -0.73], 0.02, TINTA, 0.657, { ...O, detalhe: 2 }));
    ps.push(tira([0, -0.69, -0.01, -0.6, 0.02, -0.59], 0.016, tom(pele, -0.35), 0.656, { ...O, detalhe: 3 }), tira([-0.06, -0.535, 0, -0.525, 0.06, -0.535], 0.024, tom(pele, -0.45), 0.656, { ...O, detalhe: 3 }));
    [AZUL, OCRE, CREME, OCRE_ESCURO].forEach((c, j) => ps.push(tira(arco(0, -0.56, 0.3 + j * 0.045, 0.22 + j * 0.045, Math.PI * 0.17, Math.PI * 0.83), 0.036, c, 0.646 + j * 0.001, { ...O, detalhe: 2 })));
    ps.push(poli(retR(ID, 0, 0.17, 0.5, 0.46, 0.03), OCRE_ESCURO, 0.66, { ...O, detalhe: 1 }), poli(retR(ID, 0, 0.17, 0.44, 0.4, 0.02), CREME, 0.662, { ...O, detalhe: 1 }));
    desenhoDoOficio(ps, inteiro(oficio), 0, 0.17, 0.32, 0.67);
    for (const y of [0.5, 0.82]) ps.push(ret(0, y, 0.74 - y * 0.2, 0.045, AZUL, 0.655, { ...O, detalhe: 2 }), ret(0, y + 0.045, 0.72 - y * 0.2, 0.02, OCRE, 0.655, { ...O, detalhe: 2 }));
    for (let k = 0; k < 5; k++) ps.push(poli(bolha((r() - 0.5) * 0.7, -0.2 + r() * 1.1, 0.03 + r() * 0.04, 0.03 + r() * 0.05, 8, 0.4, r), t.base, 0.68, { ...O, alfa: 0.8, detalhe: 3 }));
  }
  for (let k = 0; k < 3; k++) ps.push(poli(bolha(-0.5 + r(), 1.05, 0.22, 0.07, 10, 0.3, r), AREIA, 0.22, { ...S, alfa: 0.6, detalhe: 3 }));
  return ps;
}

/** O desenho do ofício (12 tipos): remo, cântaro, foice, pão, cálamo, harpa, tear, martelo, leque, lança, chave e estrela. */
export function desenhoDoOficio(ps: Parte[], tipo: number, x: number, y: number, s: number, z: number): void {
  const k = s / 2, f = quadro(x, y), c = tipo % 2 ? AZUL : OCRE_ESCURO, t = (p: number[], w = 0.2) => ps.push(tira(em(f, p.map(v => v * k)), k * w, c, z, { ...O, detalhe: 2 })), e = (u: number, v: number, w: number, h: number) => ps.push(elipse(x + u * k, y + v * k, w * k, h * k, c, z, { ...O, detalhe: 2 }));
  switch (tipo % 12) {
    case 0: t([-0.8, 0.8, 0.4, -0.4]); e(0.6, -0.6, 0.6, 0.6); break;
    case 1: e(0, 0.2, 1.2, 1.3); t([0, -0.4, 0, -0.9], 0.35); t([-0.3, -0.9, 0.3, -0.9]); break;
    case 2: t(arco(0, 0, 0.75, 0.75, Math.PI * 1.0, Math.PI * 1.9)); t([-0.75, 0, -0.5, 0.9], 0.25); break;
    case 3: e(0, 0.1, 1.7, 1); ps.push(...[-0.4, 0, 0.4].map(u => tira([x + u * k, y - 0.15 * k, x + (u + 0.1) * k, y + 0.35 * k], k * 0.12, CREME, z + 0.001, { ...O, detalhe: 3 }))); break;
    case 4: t([-0.7, 0.8, 0.6, -0.8]); t([-0.8, 0.9, 0.5, 0.9], 0.12); break;
    case 5: t(arco(0.2, 0, 0.8, 0.9, Math.PI * 0.5, Math.PI * 1.5)); for (const u of [-0.35, 0, 0.3]) t([u, -0.8, u, 0.8], 0.08); break;
    case 6: t([-0.8, -0.7, 0.8, -0.7]); t([-0.8, 0.7, 0.8, 0.7]); for (const u of [-0.6, -0.2, 0.2, 0.6]) t([u, -0.7, u, 0.7], 0.1); break;
    case 7: t([0, -0.4, 0, 0.9]); t([-0.6, -0.5, 0.6, -0.5], 0.5); break;
    case 8: t([0, 0, 0, 1]); for (const a of [-2.5, -2, -1.57, -1.14, -0.64]) t([0, 0, Math.cos(a) * 0.95, Math.sin(a) * 0.95], 0.18); break;
    case 9: t([-0.5, 0.9, 0.4, -0.5]); ps.push(poli(em(f, [0.2, -0.45, 0.65, -1, 0.6, -0.25].map(v => v * k)), c, z, { ...O, detalhe: 2 })); break;
    case 10: t(anel(0, -0.5, 0.35, 0.4, 14)); t([0, -0.1, 0, 0.9]); t([0, 0.5, 0.4, 0.5]); t([0, 0.85, 0.4, 0.85]); break;
    default: for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 0.4; t([0, 0, Math.cos(a) * 0.9, Math.sin(a) * 0.9], 0.24); }
  }
}

/** Ampulheta de bronze e vidro soprado sobre um pedestal de dois degraus, deitada o bastante para se ver a areia. */
function ampulheta(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, bolha(0, 0, 1.1, 1.1, 18, 0.02, r), 0.02, '#0d0a08', 0.5);
  disco(ps, 0, 0, 1.0, ARENITO, 0.2); disco(ps, 0, 0, 0.78, CALCARIO, 0.5);
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; sigilo(ps, quadro(Math.cos(a) * 0.89, Math.sin(a) * 0.89, a + Math.PI / 2), k, 0.14, OCRE_ESCURO, 0.52); }
  ps.push(poli([-0.36, -0.6, 0.36, -0.6, 0.05, 0, 0.36, 0.6, -0.36, 0.6, -0.05, 0], '#20343c', 0.9, N), poli([-0.32, -0.58, 0.32, -0.58, 0.03, 0, 0.32, 0.58, -0.32, 0.58, -0.03, 0], '#6e8a8c', 0.91, { ...O, alfa: 0.8, detalhe: 1 }));
  ps.push(poli([-0.22, -0.36, 0.22, -0.36, 0.02, 0, -0.02, 0], '#c87a3a', 0.92, { ...O, detalhe: 1 }), poli([-0.3, 0.55, -0.12, 0.34, 0, 0.28, 0.12, 0.34, 0.3, 0.55], '#c87a3a', 0.92, { ...O, detalhe: 1 }), tira([0, -0.02, 0, 0.32], 0.02, '#e0a050', 0.925, { ...O, detalhe: 2 }));
  ps.push(tira([-0.24, -0.5, -0.06, -0.1], 0.035, '#e8f2ee', 0.93, { ...S, alfa: 0.7, detalhe: 2 }, 0.3), tira([-0.24, 0.5, -0.06, 0.12], 0.025, '#e8f2ee', 0.93, { ...S, alfa: 0.5, detalhe: 2 }, 0.3));
  for (const l of [-1, 1]) { cilindro(ps, l * 0.42, -0.6, l * 0.42, 0.6, 0.08, 0.08, BRONZE, 0.95); cilindro(ps, -0.52, l * 0.63, 0.52, l * 0.63, 0.13, 0.13, BRONZE, 1.0); for (const m of [-1, 1]) disco(ps, l * 0.5, m * 0.63, 0.07, BRONZE, 1.02); }
  return ps;
}

/** Espelho redondo de latão num suporte giratório (garfo e pé de três braços), com a face polida voltada para +y. */
function espelho(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, bolha(0, 0, 0.85, 0.75, 16, 0.03, r), 0.02, '#0d0a08', 0.5);
  disco(ps, 0, 0, 0.7, ARENITO, 0.12);
  for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, d = k % 6 ? 0.06 : 0.12; ps.push(tira([Math.cos(a) * 0.64, Math.sin(a) * 0.64, Math.cos(a) * (0.64 - d), Math.sin(a) * (0.64 - d)], 0.016, ARENITO.nanquim, 0.14, { ...O, alfa: 0.7, detalhe: 3 })); }
  for (const a of [0.5, 2.6, -1.57]) cilindro(ps, 0, 0, Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0.12, 0.07, BRONZE, 0.3);
  cilindro(ps, -0.72, -0.1, 0.72, -0.1, 0.09, 0.09, BRONZE, 0.7);
  for (const l of [-1, 1]) disco(ps, l * 0.7, -0.1, 0.09, BRONZE, 0.75);
  // O disco inclinado para trás: elipse larga, com o aro e o reflexo.
  ps.push(elipse(0.02, 0.07, 1.26, 0.82, LATAO.nanquim, 0.9, N), elipse(0, 0.04, 1.22, 0.78, LATAO.sombra, 0.91, { ...O, detalhe: 1 }), elipse(0, 0.02, 1.18, 0.72, LATAO.luz, 0.92, { ...O, detalhe: 1 }), elipse(0, 0.03, 1.02, 0.58, LATAO.base, 0.93, { contorno: 'leve', semSombra: true, detalhe: 1 }));
  ps.push(elipse(-0.06, -0.02, 0.84, 0.42, LATAO.meio, 0.932, { ...S, detalhe: 1 }), poli([-0.42, 0.12, -0.2, -0.2, 0.0, -0.23, -0.26, 0.24], LATAO.brilho, 0.935, { ...S, alfa: 0.85, detalhe: 2 }), poli([0.02, 0.27, 0.2, -0.18, 0.26, -0.16, 0.1, 0.27], '#fff4cc', 0.936, { ...S, alfa: 0.55, detalhe: 2 }));
  ps.push(tira([0, -0.36, 0, -0.75], 0.07, MADEIRA.nanquim, 0.8, { contorno: 'leve', detalhe: 1 }), tira([0, -0.36, 0, -0.73], 0.04, MADEIRA.luz, 0.81, { ...O, detalhe: 2 }));
  return ps;
}

/** Piso basculante: lajes grandes sobre um eixo de pedra no meio (ao longo de x), com a fresta escura em volta. */
function pisoDeBalanca(seed: number, C: number, L: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], nx = Math.max(2, inteiro(C / 2.4)), ny = Math.max(1, inteiro(L / 2 / 2.2)), E = 0.55, w = (C - 0.3) / nx, h = (L / 2 - E / 2 - 0.15) / ny;
  ps.push(ret(0, 0, C, L, '#14100c', 0.005, { ...O, detalhe: 1 }));
  for (const m of [-1, 1]) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = -C / 2 + 0.15 + w * (i + 0.5), y = m * (E / 2 + h * (j + 0.5)), k = (r() - 0.5) * 0.16, t: Tons = { ...CALCARIO, base: tom(CALCARIO.base, k), meio: tom(CALCARIO.meio, k), luz: tom(CALCARIO.luz, k) };
    const f = quadro(x, y), z = 0.02;
    ps.push(poli(retR(f, 0, 0, w - 0.07, h - 0.07, 0.04), t.sombra, z, { ...O, detalhe: 1 }), poli(retR(f, -0.015, -0.02, w - 0.11, h - 0.12, 0.04), t.luz, z + 0.002, { ...O, detalhe: 1 }), poli(retR(f, 0.01, 0.015, w - 0.16, h - 0.17, 0.04), t.meio, z + 0.003, { ...O, detalhe: 1 }));
    for (let q = 0; q < 5; q++) ps.push(poli(bolha(x + (r() - 0.5) * w * 0.7, y + (r() - 0.5) * h * 0.7, 0.12 + r() * 0.4, 0.08 + r() * 0.25, 10, 0.35, r), r() < 0.5 ? t.luz : t.base, z + 0.004, { ...S, alfa: 0.35, detalhe: 2 }));
    if (r() < 0.45) { let a = r() * 6.28, u = x + (r() - 0.5) * w * 0.4, v = y + (r() - 0.5) * h * 0.4; const p = [u, v]; for (let q = 0; q < 5; q++) { a += (r() - 0.5) * 1.3; u += Math.cos(a) * 0.16; v += Math.sin(a) * 0.16; p.push(u, v); } ps.push(tira(p, 0.025, t.nanquim, z + 0.005, { ...O, alfa: 0.6, detalhe: 2 }, 0.2)); }
  }
  // O eixo: um cilindro de pedra entre as duas metades, em tambores, com os mancais de bronze nas pontas.
  const n = Math.max(2, inteiro(C / 2)); for (let i = 0; i < n; i++) cilindro(ps, -C / 2 + 0.25 + i * (C - 0.5) / n + 0.02, 0, -C / 2 + 0.25 + (i + 1) * (C - 0.5) / n - 0.02, 0, E - 0.12, E - 0.12, FERRUGEM, 0.06);
  for (const l of [-1, 1]) { bloco(ps, quadro(l * (C / 2 - 0.32), 0), 0.6, 0.9, BRONZE, 0.12, 0.08); disco(ps, l * (C / 2 - 0.3), 0, 0.2, BRONZE, 0.16); }
  // Riscos de peso: marcas de ocre de um lado e do outro.
  for (const m of [-1, 1]) for (let k = -2; k <= 2; k++) ps.push(poli(retR(quadro(k * C / 6, m * (L / 2 - 0.5)), 0, 0, 0.5, 0.1, 0.04), k ? OCRE : AZUL, 0.04, { ...O, alfa: 0.55, detalhe: 2 }));
  return ps;
}

/** Montes de moedas com taças, pratos e uma ou outra gema; `tamanho` é o diâmetro do monte. */
function monteDeMoedas(seed: number, D: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], R = D / 2;
  sombraNoChao(ps, bolha(0, 0, R * 0.95, R * 0.8, 20, 0.12, r), 0.02, '#0d0a08', 0.55);
  ps.push(poli(bolha(0.03, 0.04, R * 0.82, R * 0.7, 26, 0.1, r), OURO.nanquim, 0.1, N), poli(bolha(0, 0, R * 0.8, R * 0.68, 26, 0.1, r), OURO.sombra, 0.12, { ...O, detalhe: 1 }), poli(bolha(-R * 0.1, -R * 0.1, R * 0.6, R * 0.5, 22, 0.12, r), OURO.base, 0.2, { ...S, detalhe: 1 }), poli(bolha(-R * 0.16, -R * 0.16, R * 0.36, R * 0.3, 18, 0.15, r), OURO.meio, 0.28, { ...S, detalhe: 1 }));
  const n = Math.min(260, inteiro(70 * D * D / 2 + 30));
  for (let k = 0; k < n; k++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * (r() < 0.16 ? 1 : 0.8), x = Math.cos(a) * d * R, y = Math.sin(a) * d * R * 0.86, w = 0.1 + r() * 0.05, h = w * (0.6 + r() * 0.4), z = 0.13 + (1 - d) * 0.3 + k * 0.0001, l = (x * LUZ_X + y * LUZ_Y) / R;
    const cor = l > 0.2 ? (r() < 0.4 ? OURO.brilho : OURO.luz) : l > -0.25 ? OURO.meio : OURO.base;
    ps.push(elipse(x + 0.01, y + 0.013, w + 0.015, h + 0.015, OURO.nanquim, z, { ...O, alfa: 0.8, detalhe: 2 }), elipse(x, y, w, h, cor, z + 0.00005, { ...O, detalhe: 2 }));
  }
  for (let k = 0; k < Math.max(1, inteiro(D * 1.3)); k++) {
    const a = r() * 6.28, d = R * (0.2 + r() * 0.45), x = Math.cos(a) * d, y = Math.sin(a) * d * 0.8, f = quadro(x, y, r() * 6.28), z = 0.5 + k * 0.01;
    if (k % 2 === 0) { ps.push(poli(em(f, [-0.02, -0.15, 0.2, -0.11, 0.2, 0.11, -0.02, 0.15]), OURO.nanquim, z, { ...N }), poli(em(f, [0, -0.13, 0.18, -0.09, 0.18, 0.09, 0, 0.13]), OURO.meio, z + 0.002, { ...O, detalhe: 1 }), tira(em(f, [0.18, 0, 0.36, 0]), 0.05, OURO.base, z + 0.002, { contorno: 'leve', detalhe: 2 }), tira(em(f, [0.36, -0.1, 0.36, 0.1]), 0.05, OURO.luz, z + 0.003, { contorno: 'leve', detalhe: 2 }), tira(em(f, [0.02, -0.07, 0.16, -0.05]), 0.03, OURO.brilho, z + 0.004, { ...O, detalhe: 3 })); const [bx, by] = f(-0.01, 0); ps.push(elipse(bx, by, 0.1, 0.22, OURO.sombra, z + 0.003, { ...O, detalhe: 2 })); }
    else { disco(ps, x, y, 0.2, OURO, z, 0.17); ps.push(elipse(x, y, 0.24, 0.2, OURO.base, z + 0.015, { contorno: 'leve', detalhe: 2 })); }
  }
  for (let k = 0; k < inteiro(D * 2); k++) { const a = r() * 6.28, d = R * r() * 0.7, x = Math.cos(a) * d, y = Math.sin(a) * d * 0.8, c = ['#8a1e24', '#27498c', '#2c8480'][k % 3]!; ps.push(elipse(x, y, 0.08, 0.07, TINTA, 0.6, { ...O, detalhe: 2 }), elipse(x, y, 0.06, 0.05, c, 0.601, { ...O, detalhe: 2 }), elipse(x - 0.012, y - 0.012, 0.02, 0.02, tom(c, 0.6), 0.602, { ...O, detalhe: 3 })); }
  return ps;
}

/** Porta de pedra vista como as faces de parede (rebatida para +y): 0 laje lisa, 1 disco solar com sete pastilhas, 2 doze sigilos em fila. */
function portaDePedra(seed: number, l: number, tipo: number): { pegada: [number, number]; partes: Parte[] } {
  const r = mulberry32(seed), ps: Parte[] = [], H = tipo === 1 ? 1.9 : tipo === 2 ? 1.2 : 0.9, f = quadro(0, 0);
  sombraNoChao(ps, [-l / 2, -H * 0.4, l / 2, -H * 0.4, l / 2, H * 0.44, -l / 2, H * 0.44], 0.02, '#0d0a08', 0.5);
  bloco(ps, f, l, H, ARENITO, 0.4, 0.09); desgaste(ps, r, f, l, H, ARENITO, 0.4, 4);
  ps.push(poli(retR(f, 0, 0.03, l - 0.3, H - 0.3, 0.02), ARENITO.sombra, 0.42, { ...O, alfa: 0.6, detalhe: 1 }), poli(retR(f, 0.015, 0.05, l - 0.36, H - 0.36, 0.02), ARENITO.meio, 0.422, { ...O, detalhe: 1 }));
  if (tipo === 1) {
    for (const s of [-1, 1]) { const x = s * (l / 2 - 0.42); for (let k = 0; k < 5; k++) sigilo(ps, quadro(x, -H * 0.32 + k * H * 0.16), k + 2, 0.2, OCRE_ESCURO, 0.43); }
    const cy = -0.24; for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, x = Math.cos(a), y = Math.sin(a); ps.push(tira([x * 0.5, cy + y * 0.5, x * (k % 2 ? 0.58 : 0.66), cy + y * (k % 2 ? 0.58 : 0.66)], 0.06, k % 2 ? OCRE : OURO.luz, 0.43, { ...O, detalhe: 2 }, 0.4)); }
    disco(ps, 0, cy, 0.47, OURO, 0.5); ps.push(elipse(0, cy, 0.62, 0.62, OURO.sombra, 0.52, { ...O, detalhe: 1 }), elipse(-0.01, cy - 0.01, 0.56, 0.56, OURO.meio, 0.522, { ...O, detalhe: 1 }));
    sigilo(ps, quadro(0, cy), 5, 0.44, OURO.nanquim, 0.53);
    for (let k = 0; k < 7; k++) { const x = (k - 3) * Math.min(0.42, (l - 1.2) / 7), q = quadro(x, 0.58); ps.push(poli(retR(q, 0, 0, 0.32, 0.36, 0.03), PRETO, 0.44, { ...O, detalhe: 1 })); bloco(ps, q, 0.24, 0.28, OURO, 0.46, 0.04); sigilo(ps, q, k, 0.15, OURO.nanquim, 0.475); }
  } else if (tipo === 2) {
    for (let k = 0; k < 12; k++) { const q = quadro((k - 5.5) * (l - 0.6) / 12, 0.03); ps.push(elipse(...(q(0, 0) as [number, number]), 0.3, 0.3, ARENITO.sombra, 0.43, { ...O, detalhe: 1 })); sigilo(ps, q, k, 0.21, '#c89a34', 0.44); }
  } else for (let k = 0; k < 3; k++) ps.push(tira([-l * 0.4, -H * 0.2 + k * H * 0.2, l * 0.4, -H * 0.2 + k * H * 0.2 + (r() - 0.5) * 0.03], 0.02, ARENITO.sombra, 0.43, { ...O, alfa: 0.6, detalhe: 2 }));
  return { pegada: [l, H], partes: ps };
}

/** Verga de porta vista de cima: a viga de pedra que cruza o vão, com a pintura e o sigilo dourado que brilha. */
function verga(seed: number, l: number, tipo: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  bloco(ps, ID, l, 0.62, CALCARIO, 0.6, 0.05); desgaste(ps, r, ID, l, 0.62, CALCARIO, 0.6, 3);
  for (const s of [-1, 1]) for (let k = 0; k < Math.floor(l * 2) - 1; k++) { const x = s * (0.4 + k * 0.24); if (Math.abs(x) < l / 2 - 0.15) ps.push(ret(x, 0, 0.13, 0.36, k % 2 ? OCRE : AZUL, 0.62, { ...O, alfa: 0.85, detalhe: 2 })); }
  ps.push(elipse(0, 0, 0.56, 0.56, '#3a2608', 0.63, { ...O, detalhe: 1 })); sigilo(ps, ID, tipo, 0.42, '#a8741c', 0.64, { brilho: true });
  return ps;
}

/** Iluminado: estátua de pé, com manto, mãos postas e a boca costurada a fio de ouro. */
function iluminado(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], t = FERRUGEM;
  sombraNoChao(ps, bolha(0, 0, 0.95, 1.1, 16, 0.03, r), 0.02, '#0d0a08', 0.55);
  bloco(ps, ID, 1.7, 2.0, ARENITO, 0.25, 0.12); desgaste(ps, r, ID, 1.7, 2.0, ARENITO, 0.25, 4);
  const m = [-0.2, -0.75, 0.2, -0.75, 0.62, -0.38, 0.66, 0.1, 0.52, 0.84, -0.52, 0.84, -0.66, 0.1, -0.62, -0.38];
  ps.push(poli(m.map((v, i) => v * 1.05 + (i % 2 ? 0.03 : 0.02)), t.nanquim, 0.7, N), poli(m, t.sombra, 0.71, { ...O, detalhe: 1 }), poli(m.map((v, i) => v * 0.9 + (i % 2 ? -0.02 : -0.03)), t.base, 0.72, { ...S, detalhe: 1 }), poli(m.map((v, i) => v * 0.66 + (i % 2 ? -0.06 : -0.09)), t.meio, 0.73, { ...S, detalhe: 1 }));
  for (let k = 0; k < 9; k++) { const x = -0.44 + k * 0.11; ps.push(tira([x * 0.7, 0.2, x * 0.95, 0.5, x, 0.82], 0.028, k < 4 ? t.luz : t.nanquim, 0.74, { ...O, alfa: 0.6, detalhe: 2 }, 0.3)); }
  for (const s of [-1, 1]) cilindro(ps, s * 0.54, -0.22, s * 0.07, 0.2, 0.22, 0.14, t, 0.85);
  ps.push(poli([-0.12, 0.08, 0, 0.0, 0.12, 0.08, 0.06, 0.34, -0.06, 0.34], t.luz, 0.9, { contorno: 'leve', detalhe: 1 }), tira([0, 0.02, 0, 0.32], 0.018, t.nanquim, 0.91, { ...O, detalhe: 2 }));
  ps.push(elipse(0.02, -0.4, 0.66, 0.72, t.nanquim, 1.0, N), elipse(0, -0.42, 0.62, 0.68, t.sombra, 1.01, { ...O, detalhe: 1 }), elipse(0, -0.36, 0.46, 0.56, t.meio, 1.02, { contorno: 'leve', semSombra: true, detalhe: 1 }), elipse(-0.06, -0.44, 0.24, 0.28, t.luz, 1.03, { ...S, detalhe: 2 }));
  for (const s of [-1, 1]) ps.push(elipse(s * 0.1, -0.42, 0.13, 0.07, t.nanquim, 1.04, { ...O, detalhe: 2 }), tira([s * 0.04, -0.49, s * 0.18, -0.47], 0.025, t.sombra, 1.04, { ...O, detalhe: 2 }));
  ps.push(tira([0, -0.4, -0.01, -0.29, 0.03, -0.28], 0.025, t.sombra, 1.04, { ...O, detalhe: 2 }), tira([-0.14, -0.2, 0.14, -0.2], 0.035, t.nanquim, 1.04, { ...O, detalhe: 2 }));
  for (let k = -3; k <= 3; k++) ps.push(tira([k * 0.045 - 0.015, -0.25, k * 0.045 + 0.015, -0.15], 0.02, OURO.brilho, 1.05, { ...O, detalhe: 2 }));
  ps.push(tira([0.15, -0.16, 0.2, -0.02, 0.16, 0.06], 0.016, OURO.luz, 1.05, { ...O, detalhe: 2 }));
  return ps;
}

/** Corpos mumificados entrelaçados e encolhidos: dorsos enfaixados, braços que se abraçam e três cabeças baixas. */
function mumiaEntrelacada(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, bolha(0, 0, 1.15, 1.0, 20, 0.06, r), 0.02, '#0d0a08', 0.7);
  const membro = (p: number[], w: number, z: number, escuro = 0) => {
    const t = { ...LINHO, base: tom(LINHO.base, escuro), meio: tom(LINHO.meio, escuro), luz: tom(LINHO.luz, escuro) };
    ps.push(tira(p.map((v, i) => v + (i % 2 ? 0.025 : 0.02)), w + 0.06, t.nanquim, z, N, 0.6), tira(p, w, t.base, z + 0.005, { ...O, detalhe: 1 }, 0.6), tira(p.map((v, i) => v + (i % 2 ? -w : -w) * 0.12), w * 0.6, t.meio, z + 0.007, { ...S, detalhe: 1 }, 0.5), tira(p.map(v => v - w * 0.2), w * 0.24, t.luz, z + 0.009, { ...S, detalhe: 2 }, 0.4));
    for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2]! - p[i]!, dy = p[i + 3]! - p[i + 1]!, L = Math.hypot(dx, dy) || 1, n = Math.max(2, inteiro(L / 0.1)); for (let k = 0; k < n; k++) { const u = (k + 0.5) / n, x = p[i]! + dx * u, y = p[i + 1]! + dy * u, nx = -dy / L * w * 0.4, ny = dx / L * w * 0.4; ps.push(tira([x - nx, y - ny, x + dx / L * 0.05, y + dy / L * 0.05, x + nx, y + ny], 0.02, r() < 0.5 ? t.sombra : t.nanquim, z + 0.011, { ...O, alfa: 0.65, detalhe: 2 }, 0.4)); } }
  };
  membro([-0.85, 0.35, -0.6, -0.35, 0, -0.65], 0.6, 0.35, -0.1); membro([0.85, 0.3, 0.65, -0.35, 0.05, -0.6], 0.6, 0.38, -0.06); membro([-0.3, 0.6, 0, 0.1, 0.3, -0.25], 0.62, 0.5);
  membro([-0.9, 0.2, -0.5, 0.7, 0.05, 0.62], 0.24, 0.62); membro([0.9, 0.2, 0.55, 0.72, -0.1, 0.48], 0.24, 0.66); membro([-0.5, -0.45, 0.1, -0.05, 0.55, 0.2], 0.2, 0.7); membro([0.55, -0.45, -0.05, 0.1, -0.5, 0.3], 0.2, 0.74); membro([0, 0.85, 0.4, 0.45, 0.75, 0.6], 0.17, 0.78);
  for (const [x, y, z] of [[-0.42, -0.12, 0.86], [0.4, 0.0, 0.88], [0.0, 0.34, 0.92]] as const) {
    ps.push(elipse(x + 0.02, y + 0.03, 0.36, 0.48, LINHO.nanquim, z, N), elipse(x, y, 0.32, 0.44, LINHO.base, z + 0.005, { ...O, detalhe: 1 }), elipse(x - 0.05, y - 0.06, 0.26, 0.3, LINHO.luz, z + 0.007, { ...S, alfa: 0.8, detalhe: 1 }));
    for (let k = 0; k < 5; k++) ps.push(tira([x - 0.17, y - 0.16 + k * 0.07, x, y - 0.13 + k * 0.07 + (r() - 0.5) * 0.04, x + 0.17, y - 0.17 + k * 0.07], 0.016, LINHO.sombra, z + 0.01, { ...O, detalhe: 2 }));
    for (const l of [-1, 1]) ps.push(lente(x + l * 0.02, y + 0.09, l > 0 ? 0.35 : Math.PI - 0.35, 0.13, 0.06, PRETO, z + 0.012, { ...O, detalhe: 2 }));
    ps.push(poli([x - 0.05, y + 0.16, x + 0.05, y + 0.15, x + 0.035, y + 0.24, x - 0.03, y + 0.23], PRETO, z + 0.012, { ...O, detalhe: 2 }));
  }
  return ps;
}

/** O corpo seco encostado na parede (costas em −y): roupa de viajante, cabeça tombada e o caderno no colo. */
function corpoSeco(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, bolha(0, 0.1, 0.55, 0.85, 16, 0.06, r), 0.02, '#0d0a08', 0.55);
  const pano = (p: number[], w: number, c: string, z: number) => ps.push(tira(p.map(v => v + 0.015), w + 0.05, tom(c, -0.65), z, N, 0.8), tira(p, w, c, z + 0.004, { ...O, detalhe: 1 }, 0.8), tira(p.map(v => v - w * 0.18), w * 0.3, tom(c, 0.22), z + 0.006, { ...S, detalhe: 2 }, 0.5));
  pano([-0.1, 0.05, -0.28, 0.5, -0.2, 0.95], 0.22, '#5e4a36', 0.2); pano([0.1, 0.05, 0.34, 0.4, 0.16, 0.72], 0.22, '#5e4a36', 0.24);
  for (const [x, y] of [[-0.2, 1.02], [0.12, 0.8]] as const) ps.push(elipse(x, y, 0.16, 0.24, '#2e2014', 0.26, { contorno: 'leve', detalhe: 1 }));
  const c = '#8a5a34'; ps.push(poli(bolha(0, -0.2, 0.36, 0.36, 14, 0.06, r), tom(c, -0.65), 0.4, N), poli(bolha(-0.01, -0.22, 0.33, 0.33, 14, 0.06, r), c, 0.41, { ...O, detalhe: 1 }), poli(bolha(-0.08, -0.28, 0.18, 0.18, 12, 0.1, r), tom(c, 0.2), 0.42, { ...S, detalhe: 2 }));
  pano([-0.3, -0.24, -0.4, 0.1, -0.14, 0.26], 0.16, c, 0.45); pano([0.3, -0.24, 0.4, 0.06, 0.14, 0.24], 0.16, c, 0.45);
  for (const s of [-1, 1]) osso(ps, s * 0.14, 0.25, s > 0 ? 2.8 : 0.4, 0.14, 0.05, 0.5, '#c2b08e', r);
  ps.push(poli(retR(quadro(0, 0.22, 0.12), 0, 0, 0.36, 0.28, 0.02), '#3a1e12', 0.52, N), poli(retR(quadro(0, 0.22, 0.12), 0, 0, 0.32, 0.24, 0.01), CREME, 0.53, { ...O, detalhe: 1 }), tira(em(quadro(0, 0.22, 0.12), [0, -0.12, 0, 0.12]), 0.016, '#8a7a5a', 0.535, { ...O, detalhe: 2 }));
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) ps.push(tira(em(quadro(0, 0.22, 0.12), [s * 0.03, -0.08 + k * 0.04, s * 0.13, -0.08 + k * 0.04]), 0.01, TINTA, 0.536, { ...O, alfa: 0.7, detalhe: 3 }));
  ps.push(elipse(0.1, -0.3, 0.3, 0.32, '#2a2016', 0.6, N), elipse(0.09, -0.31, 0.26, 0.28, '#b8a47e', 0.61, { ...O, detalhe: 1 }), elipse(0.05, -0.35, 0.14, 0.14, '#d2c29c', 0.62, { ...S, detalhe: 2 }));
  ps.push(elipse(0.05, -0.24, 0.07, 0.07, PRETO, 0.63, { ...O, detalhe: 2 }), elipse(0.15, -0.24, 0.07, 0.07, PRETO, 0.63, { ...O, detalhe: 2 }), tira([-0.04, -0.42, 0.08, -0.46, 0.22, -0.4], 0.1, '#7a2e22', 0.64, { contorno: 'leve', detalhe: 2 }));
  return ps;
}

/** Desabamento: blocos de arenito de todo tamanho num monte, com o pó e as lascas; `comprimento` × `largura`. */
function desabamento(seed: number, C: number, L: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], dentro = () => { const a = r() * 6.28, d = Math.sqrt(r()); return [Math.cos(a) * d * (C / 2 - 0.4), Math.sin(a) * d * (L / 2 - 0.4), d] as const; };
  sombraNoChao(ps, bolha(0, 0, C / 2 - 0.2, L / 2 - 0.2, 30, 0.12, r), 0.02, '#1a120a', 0.7);
  ps.push(poli(bolha(0, 0, C / 2 - 0.25, L / 2 - 0.25, 40, 0.1, r), tom(ARENITO.sombra, -0.25), 0.05, { ...S, alfa: 0.8, desfoque: 0.18, detalhe: 1 }));
  for (let k = 0; k < Math.min(160, C * L * 2.4); k++) { const [x, y] = dentro(); ps.push(poli(bolha(x, y, 0.06 + r() * 0.12, 0.05 + r() * 0.1, 6, 0.3, r), tom(ARENITO.base, (r() - 0.6) * 0.5), 0.08, { contorno: 'leve', semSombra: true, detalhe: 2 })); }
  const n = Math.min(90, inteiro(C * L * 1.1));
  const pedras = Array.from({ length: n }, () => { const [x, y, d] = dentro(); return { x, y, d, s: (0.22 + r() * 0.5) * (1.1 - d * 0.5) }; }).sort((a, b) => b.d - a.d);
  for (const { x, y, d, s } of pedras) {
    const g = bolha(0, 0, s, s * (0.65 + r() * 0.3), 7, 0.2, r, r() * 6), z = 0.2 + (1 - d) * 0.5, k = (r() - 0.5) * 0.18, em2 = (e: number, dx: number, dy: number) => g.map((v, i) => (i % 2 ? y + v * e + dy : x + v * e + dx));
    ps.push(poli(em2(1.06, 0.04, 0.05), ARENITO.nanquim, z, N), poli(em2(1, 0, 0), tom(ARENITO.sombra, k), z + 0.004, { ...O, detalhe: 1 }), poli(em2(0.86, LUZ_X * s * 0.14, LUZ_Y * s * 0.14), tom(ARENITO.base, k), z + 0.006, { ...O, detalhe: 1 }), poli(em2(0.6, LUZ_X * s * 0.24, LUZ_Y * s * 0.24), tom(ARENITO.luz, k), z + 0.008, { ...O, detalhe: 2 }));
    if (r() < 0.5) ps.push(tira([x - s * 0.5, y + (r() - 0.5) * s * 0.4, x, y + (r() - 0.5) * s * 0.3, x + s * 0.45, y + (r() - 0.5) * s * 0.5], 0.02, ARENITO.nanquim, z + 0.01, { ...O, alfa: 0.5, detalhe: 2 }, 0.3));
  }
  return ps;
}

/** Areia que o tempo soprou para dentro: mancha macia, ondulada, com a crista clara para o noroeste. */
function areiaSoprada(seed: number, C: number, L: number, forca: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  for (let k = 0; k < 5; k++) { const e = 0.82 - k * 0.12; ps.push(poli(bolha((r() - 0.5) * C * 0.03, (r() - 0.5) * L * 0.03, C / 2 * e, L / 2 * e, 30, 0.07, r), tom(AREIA, -0.1 + k * 0.05), 0.006 + k * 0.001, { ...S, alfa: 0.46 * forca, desfoque: Math.min(0.28, Math.min(C, L) * 0.06), detalhe: 1 })); }
  for (let k = 0; k < Math.min(60, C * L * 0.9); k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.7, x = Math.cos(a) * d * C / 2, y = Math.sin(a) * d * L / 2, l = 0.35 + r() * 0.7, p = [x - l, y + 0.05, x - l * 0.3, y - 0.04, x + l * 0.4, y + 0.05, x + l, y - 0.01]; ps.push(tira(p.map((v, i) => (i % 2 ? v + 0.035 : v)), 0.05, tom(AREIA, -0.36), 0.014, { ...S, alfa: 0.4 * forca, detalhe: 2 }, 0.1), tira(p, 0.04, tom(AREIA, 0.24), 0.015, { ...S, alfa: 0.5 * forca, detalhe: 2 }, 0.1)); }
  for (let k = 0; k < Math.min(140, C * L * 3); k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.95; ps.push(elipse(Math.cos(a) * d * C / 2, Math.sin(a) * d * L / 2, 0.04, 0.03, r() < 0.5 ? tom(AREIA, -0.35) : tom(AREIA, 0.3), 0.016, { ...O, alfa: 0.6 * forca, detalhe: 3 })); }
  return ps;
}

/** Sarcófago real aberto: a caixa de pedra vista de cima, vazia, com o disco negro de coroa espinhosa entalhado no fundo e a placa de ouro. */
/** O polígono de um entalhe livre (`params.entalhe`: pontos inteiros de −1000 a 1000, buracos em sentido oposto), ou `null`. */
const entalheDe = (p: Record<string, unknown>): number[] | null => (Array.isArray(p.entalhe) && p.entalhe.length >= 6 && p.entalhe.length % 2 === 0 && p.entalhe.length <= 16_000 && p.entalhe.every(v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1200) ? (p.entalhe as number[]).map(v => v / 1000) : null);
const CRUZ = [-0.12, -0.9, 0.12, -0.9, 0.12, -0.12, 0.9, -0.12, 0.9, 0.12, 0.12, 0.12, 0.12, 0.9, -0.12, 0.9, -0.12, 0.12, -0.9, 0.12, -0.9, -0.12, -0.12, -0.12];
/** Um sinal cavado na pedra: a aresta de baixo apanha luz, a de cima fica na sombra, e o fundo do sulco é escuro. */
function entalhar(ps: Parte[], pts: readonly number[], cx: number, cy: number, R: number, z: number, t: Tons, alfa: number): void {
  const p = (d: number) => pts.map((v, i) => v * R + (i % 2 ? cy : cx) + d), e = Math.max(0.012, R * 0.013);
  ps.push(poli(p(e), t.brilho, z, { ...S, alfa: alfa * 0.7, detalhe: 1 }), poli(p(-e * 0.7), t.nanquim, z + 0.001, { ...S, alfa: alfa * 0.6, detalhe: 1 }), poli(p(0), tom(t.nanquim, 0.06), z + 0.002, { ...S, alfa, detalhe: 1 }));
}

/** Entalhe no chão, gasto pelos passos: manchas de pó claro cobrem trechos do sulco. */
function entalheNoChao(seed: number, D: number, pts: readonly number[], gasto: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  entalhar(ps, pts, 0, 0, D / 2, 0.006, ARENITO, 0.9 - gasto * 0.3);
  for (let k = 0; k < 14 * gasto; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * D * 0.38, s = D * (0.05 + r() * 0.06); ps.push(poli(bolha(Math.cos(a) * d, Math.sin(a) * d, s, s * 0.7, 12, 0.25, r), '#c4a273', 0.01, { ...S, alfa: 0.5, desfoque: s * 0.3, detalhe: 2 })); }
  return ps;
}

/** Roda solar embutida no piso: disco vermelho-ocre, raios finos e doze casas quadradas em volta, uma por hora. */
function rodaSolar(seed: number, D: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], R = D / 2, z = 0.004, sup: Partial<Parte> = { ...S, detalhe: 1 };
  ps.push(elipse(0, 0, D, D, '#5e3a1c', z, sup), elipse(0, 0, D * 0.975, D * 0.975, '#dcb984', z + 0.001, sup), tira(anel(0, 0, R * 0.9, R * 0.9, 72), R * 0.02, '#8a4a20', z + 0.002, sup));
  for (let k = 0; k < 72; k++) { const a = k * Math.PI / 36, c = Math.cos(a), s = Math.sin(a), l = k % 6 === 0 ? 0.62 : k % 3 === 0 ? 0.56 : 0.48; ps.push(tira([c * R * 0.26, s * R * 0.26, c * R * l, s * R * l], R * (k % 6 === 0 ? 0.026 : 0.01), k % 6 === 0 ? '#6e2c14' : k % 3 === 0 ? AZUL : '#9a6a34', z + 0.003, { ...sup, alfa: 0.85 }, k % 6 ? 0.2 : 1)); }
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, f = quadro(Math.cos(a) * R * 0.74, Math.sin(a) * R * 0.74, a); ps.push(poli(retR(f, 0, 0, R * 0.13, R * 0.13), '#6e2c14', z + 0.004, sup), poli(retR(f, 0, 0, R * 0.095, R * 0.095), k % 4 ? '#dcb984' : '#7a4020', z + 0.005, sup)); }
  ps.push(elipse(0, 0, R * 0.5, R * 0.5, '#f0dcb0', z + 0.006, sup), elipse(0, 0, R * 0.45, R * 0.45, '#a03a1c', z + 0.007, sup), elipse(-R * 0.02, -R * 0.02, R * 0.3, R * 0.3, '#b8502a', z + 0.008, { ...sup, alfa: 0.8 }), elipse(0, 0, R * 0.1, R * 0.1, '#5a1c0e', z + 0.009, sup));
  for (let k = 0; k < 26; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * R * 0.85, s = R * (0.02 + r() * 0.07); ps.push(poli(bolha(Math.cos(a) * d, Math.sin(a) * d, s, s * 0.6, 10, 0.35, r), '#b8966a', z + 0.01, { ...sup, alfa: 0.4 })); }
  return ps;
}

function sarcofagoVazio(seed: number, placa: boolean, entalhe: number[] | null): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, [-1.5, -2.4, 1.5, -2.4, 1.5, 2.4, -1.5, 2.4], 0.02, '#0d0a08', 0.6);
  bloco(ps, ID, 2.9, 4.6, ARENITO, 0.2, 0.16); desgaste(ps, r, ID, 2.9, 4.6, ARENITO, 0.2, 5);
  bloco(ps, ID, 2.4, 4.1, CALCARIO, 0.9, 0.12);
  ps.push(poli(retR(ID, 0, 0, 1.76, 3.42, 0.2), PRETO, 0.91, { contorno: 'leve', semSombra: true, detalhe: 1 }), poli(retR(ID, 0.08, 0.1, 1.6, 3.24, 0.16), '#2e261c', 0.912, { ...O, detalhe: 1 }), poli(retR(ID, 0.14, 0.16, 1.4, 3.0, 0.14), '#4a3e2e', 0.913, { ...S, detalhe: 1 }));
  for (let k = 0; k < 26; k++) { const a = k / 26 * Math.PI * 2, u = Math.abs(Math.cos(a)), x = Math.sign(Math.cos(a)) * Math.min(1.04, u * 2.6), y = Math.sin(a) * 1.86; sigilo(ps, quadro(x, y), k, 0.2, k % 2 ? AZUL : OCRE_ESCURO, 0.92); }
  const cy = 0.35;
  if (entalhe) ps.push(poli(entalhe.map((v, k) => v * 0.74 + (k % 2 ? 0.34 : 0.06) + 0.02), PRETO, 0.93, { ...S, detalhe: 1 }), poli(entalhe.map((v, k) => v * 0.74 + (k % 2 ? 0.34 : 0.06)), '#c2a878', 0.932, { ...S, detalhe: 1 }));
  else {
  ps.push(elipse(0.06, cy, 0.86, 0.86, PRETO, 0.93, { ...O, detalhe: 1 }), tira(anel(0.06, cy, 0.5), 0.05, '#8a7652', 0.935, { ...O, detalhe: 1 }));
  for (let k = 0; k < 14; k++) { const a = k * Math.PI / 7, d = k % 2 ? 0.64 : 0.74; ps.push(lente(0.06 + Math.cos(a) * 0.5, cy + Math.sin(a) * 0.5, a + 0.25, d - 0.46, 0.09, PRETO, 0.936, { ...O, detalhe: 2 })); }
  }
  if (placa) { const f = quadro(0.06, -1.02, 0.04); bloco(ps, f, 1.1, 0.8, OURO, 0.95, 0.06); sigilo(ps, (u, v) => f(u, v - 0.16), 7, 0.3, OURO.nanquim, 0.97); for (let k = 0; k < 3; k++) ps.push(tira(em(f, [-0.42, 0.04 + k * 0.1, 0.38, 0.04 + k * 0.1]), 0.02, OURO.sombra, 0.97, { ...O, detalhe: 2 })); }
  return ps;
}

/** Tampa antropoide pesada, de face para baixo: o avesso côncavo, coberto de uma frase riscada em muitas mãos. */
function tampaVirada(seed: number, texto: string): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], forma = (k: number, dx = 0, dy = 0) => retR(quadro(dx, dy), 0, 0, 1.7 * k, 3.7 - 1.7 * (1 - k), 0.55 * k);
  sombraNoChao(ps, forma(1.06), 0.02, '#0d0a08', 0.6);
  ps.push(poli(forma(1.04, 0.03, 0.05), CALCARIO.nanquim, 0.5, N), poli(forma(1), CALCARIO.luz, 0.51, { ...O, detalhe: 1 }), poli(forma(0.84), CALCARIO.sombra, 0.52, { contorno: 'leve', semSombra: true, detalhe: 1 }), poli(forma(0.8, 0.03, 0.04), CALCARIO.base, 0.522, { ...S, detalhe: 1 }));
  for (let y = -0.6; y < 0.55; y += 0.15) escrever(ps, quadro(0, 0, Math.PI / 2 + (r() - 0.5) * 0.03), texto, -1.5 + r() * 0.25, y, 0.11, 0.075, 2.9, r() < 0.8 ? '#4a1c12' : TINTA, 0.53, 0.014, r, 0.85);
  return ps;
}

/** Chão coberto pela frase repetida, em muitas mãos (riscada, pintada e em sangue seco). */
function inscricaoNoChao(seed: number, C: number, L: number, texto: string): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], cores = [TINTA, TINTA, '#5a1c12', '#5a1c12', AZUL, OCRE_ESCURO, '#f0e6cc'];
  for (let y = -L / 2 + 0.08; y < L / 2 - 0.3;) {
    const a = 0.16 + r() * 0.16; let x = -C / 2 + r() * 0.2;
    while (x < C / 2 - 0.5) { const m = C / 2 - x - 0.1, ang = (r() - 0.5) * Math.min(0.04, 0.3 / C); x += escrever(ps, quadro(0, 0, ang), texto, x, y, a, a * (0.46 + r() * 0.14), m, cores[Math.floor(r() * cores.length)]!, 0.008, 0.016 + r() * 0.014, r, 0.5 + r() * 0.4) + 0.25 + r() * 0.3; }
    y += a * 1.22;
  }
  return ps;
}

/** Clarão de um poço de luz no chão, com o anel da borda e a poeira suspensa; `tamanho` é o diâmetro do poço. */
function pocoDeLuz(seed: number, D: number, anelSo: boolean): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], B: Partial<Parte> = { ...O, brilho: true };
  if (anelSo) { ps.push(tira(anel(0, 0, D * 0.46), D * 0.05, '#6a5a3a', 0.03, { ...B, alfa: 0.8, desfoque: 0.05 }), tira(anel(0, 0, D * 0.46), D * 0.02, '#8a7a54', 0.031, { ...B, detalhe: 2 })); return ps; }
  ps.push(elipse(0, 0, D * 1.3, D * 1.3, '#3a2c12', 0.02, { ...B, alfa: 0.25, desfoque: D * 0.12 }), elipse(0, 0, D, D, '#3c2e14', 0.025, { ...B, alfa: 0.25, desfoque: 0.12 }));
  for (let k = 0; k < 46; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * D * 0.75; ps.push(elipse(Math.cos(a) * d, Math.sin(a) * d, 0.03 + r() * 0.03, 0.03 + r() * 0.03, '#8a7648', 0.05, { ...B, alfa: 0.4 + r() * 0.5, desfoque: 0.012, detalhe: 3 })); }
  return ps;
}

/** Feixe de luz rasante cheio de poeira, de −x a +x: abre de leve e some nas bordas. */
function feixeDePoeira(seed: number, C: number, L: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], B: Partial<Parte> = { ...O, brilho: true, detalhe: 1 };
  for (const [k, a, fim] of [[0.85, 0.06, 0.98], [0.6, 0.07, 0.86], [0.4, 0.08, 0.72], [0.7, 0.05, 0.6]] as const) { const xf = -C / 2 + C * fim - 0.35; ps.push(poli([-C / 2 + 0.3, -L * 0.2 * k, xf, -L * 0.4 * k, xf, L * 0.4 * k, -C / 2 + 0.3, L * 0.2 * k], '#4a3a1a', 0.03, { ...B, alfa: a, desfoque: L * 0.08 })); }
  for (let k = 0; k < Math.min(160, C * 14); k++) { const u = r(), x = -C / 2 + 0.2 + u * (C - 0.5), y = (r() + r() - 1) * L * (0.2 + u * 0.18); ps.push(elipse(x, y, 0.03 + r() * 0.035, 0.03 + r() * 0.03, '#9a8452', 0.05, { ...B, alfa: 0.3 + r() * 0.6, desfoque: 0.012, detalhe: 3 })); }
  return ps;
}

/** Buraco redondo no chão (boca de duto ou túnel cavado): a borda de pedra ou de terra revirada e o escuro que desce. */
function bocaNoChao(seed: number, D: number, cavado: boolean): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], R = D / 2;
  if (cavado) {
    sombraNoChao(ps, bolha(0, 0, R * 1.5, R * 1.4, 18, 0.14, r), 0.02, '#1a120a', 0.5);
    for (let k = 0; k < 46; k++) { const a = r() * 6.28, d = R * (0.95 + r() * 0.5), s = 0.05 + r() * 0.13, x = Math.cos(a) * d, y = Math.sin(a) * d; ps.push(poli(bolha(x + 0.015, y + 0.02, s * 1.1, s, 7, 0.3, r), ARENITO.nanquim, 0.07, { ...O, detalhe: 2 }), poli(bolha(x, y, s, s * 0.85, 7, 0.3, r), tom(ARENITO.base, (r() - 0.5) * 0.3), 0.08, { ...O, detalhe: 2 }), poli(bolha(x - s * 0.2, y - s * 0.2, s * 0.5, s * 0.4, 6, 0.2, r), ARENITO.luz, 0.085, { ...O, alfa: 0.7, detalhe: 3 })); }
  } else { disco(ps, 0, 0, R * 1.35, ARENITO, 0.12); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.2; ps.push(tira([Math.cos(a) * R, Math.sin(a) * R, Math.cos(a) * R * 1.33, Math.sin(a) * R * 1.33], 0.02, ARENITO.nanquim, 0.14, { ...O, alfa: 0.7, detalhe: 2 })); } }
  const b = (k: number, d = 0) => (cavado ? bolha(d, d, R * k, R * k * 0.92, 16, 0.07, r) : anel(d, d, R * k));
  ps.push(poli(b(1), ARENITO.sombra, 0.15, { contorno: 'leve', semSombra: true, detalhe: 1 }), poli(b(0.88, R * 0.05), '#3a2a1a', 0.152, { ...O, detalhe: 1 }), poli(b(0.76, R * 0.08), '#1c130b', 0.153, { ...O, detalhe: 1 }), poli(b(0.6, R * 0.1), '#060403', 0.154, { ...O, detalhe: 1 }));
  return ps;
}

/** Areia que escorre de um duto do teto: o fio que cai (alongado para +y) e o cone que cresce no chão. */
function areiaEscorrendo(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = areiaSoprada(seed, 2.8, 2.8, 1);
  for (let k = 0; k < 6; k++) ps.push(poli(bolha(LUZ_X * k * 0.03, 0.25 + LUZ_Y * k * 0.03, 0.85 - k * 0.13, 0.7 - k * 0.11, 18, 0.07, r), tom(AREIA, -0.3 + k * 0.12), 0.05 + k * 0.06, { ...S, desfoque: 0.06, detalhe: 1 }));
  ps.push(poli([-0.1, -1.25, 0.1, -1.25, 0.2, 0.15, 0, 0.28, -0.2, 0.15], tom(AREIA, 0.1), 0.9, { ...S, alfa: 0.75, detalhe: 1 }), poli([-0.05, -1.25, 0.03, -1.25, 0.06, 0.15, -0.1, 0.15], tom(AREIA, 0.4), 0.91, { ...S, alfa: 0.7, detalhe: 1 }));
  for (let k = 0; k < 40; k++) ps.push(elipse((r() - 0.5) * 0.9, -1.1 + r() * 1.7, 0.03, 0.05, tom(AREIA, r() * 0.5), 0.92, { ...O, alfa: 0.7, detalhe: 3 }));
  return ps;
}

/** Castiçais de chão em grupo de três ou quatro, com a cera escorrida; apagados ou acesos. */
function velasDeChao(seed: number, acesa: boolean): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], n = 3 + Math.floor(r() * 2), giro = r() * 6.28;
  for (let k = 0; k < n; k++) {
    const a = giro + k / n * 6.28, d = 0.17 + r() * 0.06, x = Math.cos(a) * d, y = Math.sin(a) * d, s = 0.75 + r() * 0.4;
    sombraNoChao(ps, bolha(x, y, 0.16, 0.16, 10, 0.1, r), 0.02, '#0d0a08', 0.4);
    disco(ps, x, y, 0.12 * s, BRONZE, 0.2); ps.push(poli(bolha(x, y, 0.1 * s, 0.1 * s, 10, 0.25, r), '#c8b88e', 0.3, { contorno: 'leve', semSombra: true, detalhe: 1 })); disco(ps, x, y, 0.05 * s, { nanquim: '#4a3c24', sombra: '#a8946a', base: '#d2c294', meio: '#e0d2aa', luz: '#eee2c2', brilho: '#fff6dc' }, 0.4);
    ps.push(tira([x, y, x + 0.012, y + 0.03], 0.014, TINTA, 0.43, { ...O, detalhe: 2 }));
    if (acesa) ps.push(elipse(x, y, 0.13, 0.15, '#8a4a10', 0.45, { ...O, brilho: true, alfa: 0.8, desfoque: 0.03, detalhe: 1 }), lente(x, y + 0.03, -Math.PI / 2, 0.1, 0.05, '#c8882a', 0.46, { ...O, brilho: true, detalhe: 2 }));
  }
  return ps;
}

/** Pilar quadrado de arenito, com o capitel chanfrado e a faixa pintada em ocre e azul. */
function pilar(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, [-0.72, -0.72, 0.72, -0.72, 0.72, 0.72, -0.72, 0.72], 0.02, '#0d0a08', 0.55);
  bloco(ps, ID, 1.4, 1.4, ARENITO, 0.3, 0.1); desgaste(ps, r, ID, 1.4, 1.4, ARENITO, 0.3, 4);
  bloco(ps, ID, 1.1, 1.1, CALCARIO, 1.1, 0.14);
  for (const s of [-1, 1]) for (let k = -2; k <= 2; k++) { const c = k % 2 ? OCRE : AZUL; ps.push(ret(k * 0.18, s * 0.47, 0.11, 0.07, c, 1.12, { ...O, alfa: 0.85, detalhe: 2 }), ret(s * 0.47, k * 0.18, 0.07, 0.11, c, 1.12, { ...O, alfa: 0.85, detalhe: 2 })); }
  bloco(ps, ID, 0.66, 0.66, CALCARIO, 1.3, 0.05); desgaste(ps, r, ID, 0.66, 0.66, CALCARIO, 1.3, 2);
  return ps;
}

/** Rachadura comprida no chão ou na rocha, com o miolo escuro. */
function rachadura(seed: number, C: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], p: number[] = []; for (let k = 0; k <= 9; k++) p.push(-C / 2 + 0.05 + k / 9 * (C - 0.1), (r() - 0.5) * 0.28);
  ps.push(tira(p.map((v, i) => v + (i % 2 ? -0.02 : 0)), 0.17, ARENITO.luz, 0.008, { ...O, alfa: 0.6, detalhe: 2 }, 0.1), tira(p, 0.13, '#120c08', 0.01, { ...O, detalhe: 1 }, 0.1));
  for (let k = 1; k < 9; k += 2) { const x = p[k * 2]!, y = p[k * 2 + 1]!, s = r() < 0.5 ? -1 : 1; ps.push(tira([x, y, x + 0.12, y + s * 0.12, x + 0.2 + r() * 0.12, y + s * 0.28], 0.05, '#120c08', 0.01, { ...O, detalhe: 2 }, 0.1)); }
  return ps;
}

// ---------- Objetos de parede ----------
// A face é vista de dentro, achatada, e corre da direita para a esquerda: os desenhos são espelhados em x, altos e centrados a 1,2 m.

const espelhado = (cx: number, cy: number, sy: number): Quadro => (u, v) => [cx - u, cy - v * sy];

/** Painel pintado sem ouro: seis cenas em ocre e azul (0 nascer, 1 cortejo, 2 barca, 3 colheita, 4 pesagem, 5 eclipse). */
function painelPintado(seed: number, l: number, tema: number): { face: Parte[]; topo: Parte[] } {
  const r = mulberry32(seed), face: Parte[] = [], b = 0.3, a = 2.2, cy = (a + b) / 2, z = 0.03;
  const ceu = ['#d8a860', '#d8c49a', '#8aa0b8', '#d8bc80', '#ccb894', '#2c3658'][tema % 6]!;
  face.push(ret(0, cy, l, a - b, ARENITO.nanquim, z), ret(0, cy, l - 0.06, a - b - 0.06, OCRE_ESCURO, z + 0.001, { ...O, detalhe: 1 }), ret(0, cy, l - 0.18, a - b - 0.24, ceu, z + 0.002, { ...O, detalhe: 1 }), ret(0, b + 0.3, l - 0.18, 0.36, tom(OCRE, -0.1), z + 0.003, { ...O, detalhe: 1 }));
  for (let x = -l / 2 + 0.1; x < l / 2 - 0.05; x += 0.16) for (const y of [a - 0.08, b + 0.06]) face.push(ret(x, y, 0.08, 0.1, AZUL, z + 0.004, { ...O, detalhe: 2 }));
  const f = espelhado(0, cy, 1), g = (x: number, c: string, cab = TINTA) => { const p = (v: number[]) => em(f, v.map((q, i) => (i % 2 ? q : q + x))); face.push(poli(p([-0.2, 0.62, 0.2, 0.62, 0.15, -0.1, 0.25, -0.2, -0.25, -0.2, -0.15, -0.1]), c, z + 0.006, { contorno: 'leve', semSombra: true, detalhe: 1 })); const [hx, hy] = f(x, -0.42); face.push(elipse(hx, hy, 0.24, 0.42, '#8e5c38', z + 0.007, { contorno: 'leve', semSombra: true, detalhe: 1 }), elipse(hx, hy + 0.12, 0.27, 0.2, cab, z + 0.008, { ...O, detalhe: 2 })); face.push(tira(p([0.1, -0.08, 0.38, 0.06]), 0.08, '#8e5c38', z + 0.008, { ...O, detalhe: 2 })); };
  const sol = (x: number, y: number, R: number, c: string) => { const [sx, sy] = f(x, y); face.push(elipse(sx, sy, R * 2, R * 2.6, c, z + 0.005, { contorno: 'leve', semSombra: true, detalhe: 1 })); for (let k = 0; k < 14; k++) { const q = k * Math.PI / 7; face.push(tira([sx + Math.cos(q) * R * 1.15, sy + Math.sin(q) * R * 1.5, sx + Math.cos(q) * R * 1.5, sy + Math.sin(q) * R * 1.95], 0.05, c, z + 0.005, { ...O, detalhe: 2 })); } };
  const X = Math.min(1, l / 3.4);
  switch (tema % 6) {
    case 0: sol(0, 0.05, 0.36, '#a8481e'); g(-1 * X, AZUL); g(1 * X, AZUL); break;
    case 1: for (const x of [-1.15, -0.4, 0.35, 1.1]) g(x * X, x < 0 ? AZUL : '#a8481e'); break;
    case 2: face.push(poli(em(f, [-1.2 * X, 0.15, -1.0 * X, 0.55, 0.9 * X, 0.55, 1.25 * X, 0.05, 0.8 * X, 0.28, -0.8 * X, 0.28]), OCRE_ESCURO, z + 0.006, { contorno: 'leve', semSombra: true, detalhe: 1 })); g(0, AZUL); face.push(tira(em(f, [-1.4 * X, 0.68, -0.7 * X, 0.6, 0, 0.7, 0.7 * X, 0.6, 1.4 * X, 0.68]), 0.09, AZUL, z + 0.007, { ...O, detalhe: 1 })); break;
    case 3: for (let x = -1.4; x < 1.5; x += 0.28) face.push(tira(em(f, [x * X, 0.6, (x + 0.05) * X, -0.35]), 0.06, '#8a5a14', z + 0.005, { ...O, detalhe: 2 }), lente(...(f(x * X, -0.25) as [number, number]), Math.PI / 2, 0.36, 0.16, '#b07a20', z + 0.006, { ...O, detalhe: 2 })); g(0.2, AZUL); break;
    case 4: sigilo(face, espelhado(0, cy, 1), 1, 1.3, TINTA, z + 0.006); g(-1.15 * X, '#a8481e'); g(1.1 * X, AZUL); break;
    default: sol(0, -0.05, 0.36, '#e0c078'); face.push(elipse(0, cy + 0.05, 0.72, 0.94, PRETO, z + 0.007, { ...O, detalhe: 1 })); g(-1.1 * X, '#7a5a3a'); g(1.1 * X, '#7a5a3a');
  }
  for (let k = 0; k < 6; k++) face.push(poli(bolha((r() - 0.5) * l * 0.85, b + 0.2 + r() * 1.5, 0.05 + r() * 0.12, 0.06 + r() * 0.12, 9, 0.4, r), CALCARIO.base, z + 0.02, { ...O, alfa: 0.75, detalhe: 3 }));
  return { face, topo: [ret(0, 0.03, l, 0.06, ARENITO.sombra, 2.2, { contorno: 'leve' })] };
}

/** Parede tomada pela frase repetida, em muitas mãos. */
function inscricaoNaParede(seed: number, l: number, texto: string): { face: Parte[]; topo: Parte[] } {
  const r = mulberry32(seed), face: Parte[] = [], cores = [TINTA, TINTA, '#5a1c12', AZUL, '#f0e6cc'];
  for (let k = 0; k < 4; k++) { const y = 2.1 - k * 0.48, f: Quadro = (u, v) => [-u, y - v]; let x = -l / 2 + 0.04 + r() * 0.15; while (x < l / 2 - 0.3) x += escrever(face, f, texto, x, 0, 0.4, 0.07 + r() * 0.03, l / 2 - x, cores[Math.floor(r() * cores.length)]!, 0.02, 0.03 + r() * 0.015, r, 0.65 + r() * 0.35) + 0.12; }
  return { face, topo: [ret(0, 0.005, l, 0.01, CALCARIO.sombra, 0.1, { ...O })] };
}

/** Grande selo de parede com sigilos em ouro que brilham. */
function seloDeParede(l: number, n: number): { face: Parte[]; topo: Parte[] } {
  const face: Parte[] = [], cy = 1.25;
  face.push(ret(0, cy, l, 1.7, ARENITO.nanquim, 0.02), ret(0, cy, l - 0.08, 1.6, '#2c3658', 0.022, { ...O, detalhe: 1 }));
  for (const y of [cy + 0.7, cy - 0.7]) face.push(ret(0, y, l - 0.16, 0.06, OURO.meio, 0.024, { ...O, detalhe: 1 }));
  for (let k = 0; k < n; k++) sigilo(face, espelhado(-l / 2 + (k + 0.5) * l / n, cy, 1.9), k, Math.min(0.8, l / n * 0.75), OURO.luz, 0.03);
  return { face, topo: [ret(0, 0.03, l, 0.06, '#a27424', 1.9, { contorno: 'leve' })] };
}

/** Placa de decreto talhada por cima de uma inscrição raspada. */
function placaRaspada(seed: number, l: number, texto: string): { face: Parte[]; topo: Parte[] } {
  const r = mulberry32(seed), face: Parte[] = [];
  face.push(ret(0, 1.25, l, 1.8, ARENITO.nanquim, 0.02), ret(0, 1.25, l - 0.08, 1.7, ARENITO.sombra, 0.022, { ...O, detalhe: 1 }));
  for (let k = 0; k < 60; k++) { const x = (r() - 0.5) * l * 0.9, y = 0.5 + r() * 1.5; face.push(tira([x, y, x + 0.1 + r() * 0.2, y + 0.1 + r() * 0.16], 0.03, r() < 0.5 ? ARENITO.luz : ARENITO.nanquim, 0.024, { ...O, alfa: 0.5, detalhe: 2 }, 0.2)); }
  face.push(poli(bolha(0, 1.25, l * 0.4, 0.66, 18, 0.05, r), CALCARIO.luz, 0.026, { ...O, detalhe: 1 }));
  for (let k = 0; k < 3; k++) { const f: Quadro = (u, v) => [-u, 1.72 - k * 0.4 - v]; escrever(face, f, texto, -l * 0.32, 0, 0.3, 0.11, l * 0.64, TINTA, 0.03, 0.04, r); }
  return { face, topo: [ret(0, 0.04, l, 0.08, ARENITO.sombra, 2.1, { contorno: 'leve' })] };
}

const FOGOS = [['#2a6ad0', '#58a8f0', '#b8e4ff'], ['#c0500c', '#e88a1c', '#ffd27a']] as const;
/** Tocha de parede de ferro e junco; chama fria (azulada) ou quente. */
function tochaDaTumba(cor: number): { face: Parte[]; topo: Parte[] } {
  const [a, b, c] = FOGOS[cor % 2]!, B: Partial<Parte> = { ...O, detalhe: 1 };
  const topo: Parte[] = [ret(0, 0.1, 0.1, 0.24, '#14100c', 0.6, { contorno: 'leve' }), elipse(0, 0.26, 0.26, 0.26, '#2a2018', 1.2, { contorno: 'leve' }), elipse(0, 0.26, 0.2, 0.2, a, 1.21, B), elipse(0, 0.27, 0.15, 0.16, b, 1.22, B), elipse(0, 0.27, 0.07, 0.08, c, 1.23, B)];
  const face: Parte[] = [ret(0, 1.0, 0.14, 0.9, '#14100c', 0.05), elipse(0, 1.5, 0.34, 0.8, a, 0.06, B), elipse(0, 1.45, 0.22, 0.56, b, 0.07, B), elipse(0, 1.38, 0.1, 0.3, c, 0.08, B)];
  return { face, topo };
}

// ---------- Receitas ----------
const T = { generos: ['antiguidade', 'deserto', 'fantasia'], kit: 'tumba' }, FN = ['templo', 'cripta', 'porao'];
const campo = (id: string, rotulo: string, padrao: number, min: number, max: number, passo: number) => ({ id, rotulo, tipo: 'numero' as const, padrao, min, max, passo });
const i = (p: { seed: number; params: Record<string, unknown> }, id: string, padrao: number, max: number): number => inteiro(num(p, id, padrao, 0, max));

export const RECEITAS_DA_TUMBA: Receita[] = [
  { id: 'sarcofago-de-pe', nome: 'Sarcófago de pé', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['sarcofago', 'de-pe', 'mumia', 'tumba', 'pintado', 'arranhado', 'cripta', 'deserto'], pegada: [1.5, 2.3], altura: 2.2,
    campos: [campo('estado', 'Estado (0 pintado, 1 arranhado e sem rosto)', 0, 0, 1, 1), campo('oficio', 'Desenho da tampa (0 a 11)', 0, 0, 11, 1)], gerar: p => piso([1.5, 2.3], sarcofagoDePe(p.seed, i(p, 'estado', 0, 1), i(p, 'oficio', 0, 11))) },
  { id: 'ampulheta-em-pedestal', nome: 'Ampulheta em pedestal', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['ampulheta', 'areia', 'tempo', 'pedestal', 'tumba', 'ritual'], pegada: [2.1, 2.1], altura: 1.8, gerar: p => piso([2.1, 2.1], ampulheta(p.seed)) },
  { id: 'espelho-de-latao', nome: 'Espelho de latão giratório', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['espelho', 'latao', 'giratorio', 'luz', 'reflexo', 'tumba', 'enigma'], pegada: [1.7, 1.7], altura: 1.7, gerar: p => piso([1.7, 1.7], espelho(p.seed)) },
  { id: 'piso-de-balanca', nome: 'Piso de balança', categoria: 'tapetes', tipo: 'piso', funcoes: FN, ...T, tags: ['piso', 'lajes', 'eixo', 'balanca', 'armadilha', 'tumba', 'rasteira'], pegada: [12, 12], altura: 0.05,
    campos: [campo('comprimento', 'Ao longo do eixo (m)', 12, 4, 20, 0.5), campo('largura', 'Através do eixo (m)', 12, 4, 20, 0.5)], gerar: p => { const C = num(p, 'comprimento', 12, 4, 20), L = num(p, 'largura', 12, 4, 20); return piso([C, L], pisoDeBalanca(p.seed, C, L)); } },
  { id: 'monte-de-moedas', nome: 'Monte de ouro', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['ouro', 'moedas', 'tesouro', 'tacas', 'monte', 'tumba'], pegada: [2.4, 2.4], altura: 0.6,
    campos: [campo('tamanho', 'Diâmetro (m)', 2.4, 1, 4, 0.2)], gerar: p => { const D = num(p, 'tamanho', 2.4, 1, 4); return piso([D, D], monteDeMoedas(p.seed, D)); } },
  { id: 'porta-de-pedra', nome: 'Porta de pedra', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['porta', 'pedra', 'disco-solar', 'pastilhas', 'sigilos', 'laje', 'tumba'], pegada: [4, 0.9], altura: 1.4,
    campos: [campo('largura', 'Largura (m)', 4, 1.5, 6, 0.5), campo('tipo', 'Tipo (0 lisa, 1 disco solar, 2 doze sigilos)', 0, 0, 2, 1)], gerar: p => { const d = portaDePedra(p.seed, num(p, 'largura', 4, 1.5, 6), i(p, 'tipo', 0, 2)); return piso(d.pegada, d.partes); } },
  { id: 'verga-com-sigilo', nome: 'Verga com sigilo dourado', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['verga', 'sigilo', 'dourado', 'porta', 'runa', 'brilho', 'tumba', 'rasteira'], pegada: [4, 0.65], altura: 0.6,
    campos: [campo('largura', 'Largura (m)', 4, 1, 6, 0.5), campo('sigilo', 'Sigilo (0 a 7)', 0, 0, 7, 1)], gerar: p => { const l = num(p, 'largura', 4, 1, 6); return piso([l, 0.65], verga(p.seed, l, i(p, 'sigilo', 0, 7))); } },
  { id: 'estatua-de-boca-costurada', nome: 'Estátua de boca costurada', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['estatua', 'boca', 'costurada', 'ouro', 'guardiao', 'silencio', 'tumba'], pegada: [1.8, 2.1], altura: 3, gerar: p => piso([1.8, 2.1], iluminado(p.seed)) },
  { id: 'mumia-entrelacada', nome: 'Múmia entrelaçada', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['mumia', 'corpos', 'entrelacada', 'xipofaga', 'monstro', 'horror', 'tumba'], pegada: [2.4, 2.1], altura: 1.2, gerar: p => piso([2.4, 2.1], mumiaEntrelacada(p.seed)) },
  { id: 'corpo-seco', nome: 'Corpo seco com caderno', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['corpo', 'morto', 'cadaver', 'caderno', 'diario', 'explorador', 'tumba'], pegada: [1.1, 2.1], altura: 0.7, gerar: p => piso([1.1, 2.1], corpoSeco(p.seed)) },
  { id: 'desabamento', nome: 'Desabamento de arenito', categoria: 'exterior', tipo: 'piso', funcoes: FN, ...T, tags: ['desabamento', 'pedras', 'entulho', 'ruina', 'arenito', 'tumba'], pegada: [6, 4], altura: 1.2,
    campos: [campo('comprimento', 'Comprimento (m)', 6, 2, 12, 0.5), campo('largura', 'Largura (m)', 4, 1.5, 10, 0.5)], gerar: p => { const C = num(p, 'comprimento', 6, 2, 12), L = num(p, 'largura', 4, 1.5, 10); return piso([C, L], desabamento(p.seed, C, L)); } },
  { id: 'areia-soprada', nome: 'Areia soprada', categoria: 'tapetes', tipo: 'piso', funcoes: [...FN, 'corredor'], ...T, tags: ['areia', 'duna', 'poeira', 'deserto', 'tumba', 'rasteira'], pegada: [4, 2.5], altura: 0.03,
    campos: [campo('comprimento', 'Comprimento (m)', 4, 1, 16, 0.5), campo('largura', 'Largura (m)', 2.5, 0.6, 16, 0.5), campo('forca', 'Espessura (0 a 1)', 0.8, 0.1, 1, 0.1)], gerar: p => { const C = num(p, 'comprimento', 4, 1, 16), L = num(p, 'largura', 2.5, 0.6, 16); return piso([C, L], areiaSoprada(p.seed, C, L, num(p, 'forca', 0.8, 0.1, 1))); } },
  { id: 'sarcofago-vazio', nome: 'Sarcófago real aberto', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['sarcofago', 'aberto', 'vazio', 'rei', 'placa', 'ouro', 'tumba'], pegada: [3, 4.8], altura: 1.1,
    campos: [campo('placa', 'Placa de ouro (0 ou 1)', 1, 0, 1, 1)], gerar: p => piso([3, 4.8], sarcofagoVazio(p.seed, i(p, 'placa', 1, 1) === 1, entalheDe(p.params))) },
  { id: 'tampa-de-sarcofago', nome: 'Tampa de sarcófago virada', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['tampa', 'sarcofago', 'virada', 'inscricao', 'frase', 'tumba'], pegada: [1.8, 3.8], altura: 0.5, gerar: p => piso([1.8, 3.8], tampaVirada(p.seed, textoDe(p.params))) },
  { id: 'inscricao-no-chao', nome: 'Inscrições no chão', categoria: 'tapetes', tipo: 'piso', funcoes: [...FN, 'corredor'], ...T, tags: ['inscricao', 'frase', 'escrita', 'nomes', 'riscado', 'tumba', 'rasteira'], pegada: [4, 3], altura: 0.01,
    campos: [campo('comprimento', 'Comprimento (m)', 4, 1, 8, 0.5), campo('largura', 'Largura (m)', 3, 0.6, 6, 0.2)], gerar: p => { const C = num(p, 'comprimento', 4, 1, 8), L = num(p, 'largura', 3, 0.6, 6); return piso([C, L], inscricaoNoChao(p.seed, C, L, textoDe(p.params))); } },
  { id: 'poco-de-luz', nome: 'Poço de luz', categoria: 'lareira-e-luz', tipo: 'piso', funcoes: FN, ...T, tags: ['luz', 'poco', 'feixe', 'poeira', 'eclipse', 'brilho', 'tumba', 'rasteira'], pegada: [4, 4], altura: 0.02,
    campos: [campo('tamanho', 'Diâmetro do poço (m)', 2, 0.6, 5, 0.2), campo('anel', 'Só o anel do eclipse (0 ou 1)', 0, 0, 1, 1)], gerar: p => { const D = num(p, 'tamanho', 2, 0.6, 5); return piso([D * 2, D * 2], pocoDeLuz(p.seed, D, i(p, 'anel', 0, 1) === 1)); } },
  { id: 'feixe-de-poeira', nome: 'Feixe de luz com poeira', categoria: 'lareira-e-luz', tipo: 'piso', funcoes: FN, ...T, tags: ['luz', 'feixe', 'raio', 'poeira', 'brilho', 'tumba', 'rasteira'], pegada: [8, 1.6], altura: 0.02,
    campos: [campo('comprimento', 'Comprimento (m)', 8, 2, 20, 0.5), campo('largura', 'Largura (m)', 1.6, 0.4, 4, 0.2)], gerar: p => { const C = num(p, 'comprimento', 8, 2, 20), L = num(p, 'largura', 1.6, 0.4, 4); return piso([C, L], feixeDePoeira(p.seed, C, L)); } },
  { id: 'boca-de-duto', nome: 'Boca de duto ou túnel', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['buraco', 'duto', 'tunel', 'passagem', 'poco', 'tumba', 'rasteira'], pegada: [0.9, 0.9], altura: 0.12,
    campos: [campo('tamanho', 'Diâmetro (m)', 0.6, 0.4, 2.4, 0.1), campo('cavado', 'Cavado à mão (0 ou 1)', 0, 0, 1, 1)], gerar: p => { const D = num(p, 'tamanho', 0.6, 0.4, 2.4), c = i(p, 'cavado', 0, 1) === 1, P = D * (c ? 1.9 : 1.5); return piso([P, P], bocaNoChao(p.seed, D, c)); } },
  { id: 'areia-escorrendo', nome: 'Areia escorrendo do teto', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['areia', 'escorrendo', 'teto', 'duto', 'armadilha', 'tumba', 'rasteira'], pegada: [2.8, 2.8], altura: 0.6, gerar: p => piso([2.8, 2.8], areiaEscorrendo(p.seed)) },
  { id: 'velas-de-chao', nome: 'Velas em castiçais de chão', categoria: 'lareira-e-luz', tipo: 'piso', funcoes: FN, ...T, tags: ['velas', 'castical', 'chao', 'cera', 'luz', 'tumba'], pegada: [0.8, 0.8], altura: 0.5, campos: [campo('acesa', 'Acesas, com luz própria (0 ou 1)', 1, 0, 1, 1), campo('chama', 'Só a chama, para luz à parte (0 ou 1)', 0, 0, 1, 1)],
    luz: (p): LuzDeReceita | null => (p.acesa === 0 ? null : { preset: 'vela', raio: 3.5, cor: '#ffcf8a', intensidade: 0.7, power: 'fire', flicker: 0.25 }), gerar: p => piso([0.8, 0.8], velasDeChao(p.seed, i(p, 'acesa', 1, 1) === 1 || i(p, 'chama', 0, 1) === 1)) },
  { id: 'pilar-de-tumba', nome: 'Pilar de tumba', categoria: 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: ['pilar', 'coluna', 'arenito', 'pintado', 'tumba', 'egito'], pegada: [1.5, 1.5], altura: 3, gerar: p => piso([1.5, 1.5], pilar(p.seed)) },
  { id: 'entalhe-no-chao', nome: 'Entalhe no chão', categoria: 'tapetes', tipo: 'piso', funcoes: FN, ...T, tags: ['entalhe', 'simbolo', 'sulco', 'ritual', 'tumba', 'rasteira'], pegada: [4, 4], altura: 0.01,
    campos: [campo('tamanho', 'Diâmetro (m)', 4, 0.5, 12, 0.5), campo('gasto', 'Desgaste (0 a 1)', 0.5, 0, 1, 0.1)], gerar: p => { const D = num(p, 'tamanho', 4, 0.5, 12); return piso([D, D], entalheNoChao(p.seed, D, entalheDe(p.params) ?? CRUZ, num(p, 'gasto', 0.5, 0, 1))); } },
  { id: 'roda-solar', nome: 'Roda solar no piso', categoria: 'tapetes', tipo: 'piso', funcoes: FN, ...T, tags: ['sol', 'roda', 'horas', 'relogio', 'mosaico', 'piso', 'tumba', 'rasteira'], pegada: [6, 6], altura: 0.01,
    campos: [campo('tamanho', 'Diâmetro (m)', 6, 2, 12, 0.5)], gerar: p => { const D = num(p, 'tamanho', 6, 2, 12); return piso([D, D], rodaSolar(p.seed, D)); } },
  { id: 'rachadura-no-chao', nome: 'Rachadura', categoria: 'tapetes', tipo: 'piso', funcoes: [...FN, 'corredor'], ...T, tags: ['rachadura', 'fenda', 'ruina', 'tumba', 'rasteira'], pegada: [3, 0.9], altura: 0.01, campos: [campo('comprimento', 'Comprimento (m)', 3, 1, 8, 0.5)], gerar: p => { const C = num(p, 'comprimento', 3, 1, 8); return piso([C, 0.9], rachadura(p.seed, C)); } },
  { id: 'painel-pintado', nome: 'Painel pintado em ocre e azul', categoria: 'parede', tipo: 'parede', funcoes: [...FN, 'corredor'], ...T, tags: ['painel', 'pintura', 'mural', 'ocre', 'azul', 'tumba', 'cena'], pegada: [3, 0.06],
    campos: [campo('largura', 'Largura', 3, 2, 4, 0.2), campo('tema', 'Cena (0 nascer, 1 cortejo, 2 barca, 3 colheita, 4 pesagem, 5 eclipse)', 0, 0, 5, 1)], gerar: p => { const l = num(p, 'largura', 3, 2, 4), d = painelPintado(p.seed, l, i(p, 'tema', 0, 5)); return parede(l, d.face, d.topo); } },
  { id: 'inscricao-na-parede', nome: 'Inscrições na parede', categoria: 'parede', tipo: 'parede', funcoes: [...FN, 'corredor'], ...T, tags: ['inscricao', 'frase', 'escrita', 'nomes', 'tumba'], pegada: [4, 0.05],
    campos: [campo('largura', 'Largura', 4, 1, 4, 0.5)], gerar: p => { const l = num(p, 'largura', 4, 1, 4), d = inscricaoNaParede(p.seed, l, textoDe(p.params)); return parede(l, d.face, d.topo); } },
  { id: 'selo-dourado', nome: 'Selo de sigilos dourados', categoria: 'parede', tipo: 'parede', funcoes: FN, ...T, tags: ['selo', 'sigilo', 'ouro', 'brilho', 'runa', 'tumba'], pegada: [4, 0.06],
    campos: [campo('largura', 'Largura', 4, 1, 8, 0.5), campo('sigilos', 'Sigilos', 6, 1, 12, 1)], gerar: p => { const l = num(p, 'largura', 4, 1, 8), d = seloDeParede(l, Math.max(1, i(p, 'sigilos', 6, 12))); return parede(l, d.face, d.topo); } },
  { id: 'placa-raspada', nome: 'Placa de decreto raspada', categoria: 'parede', tipo: 'parede', funcoes: FN, ...T, tags: ['placa', 'decreto', 'raspada', 'inscricao', 'pedra', 'tumba'], pegada: [2.4, 0.06],
    campos: [campo('largura', 'Largura', 2.4, 1.2, 4, 0.2)], gerar: p => { const l = num(p, 'largura', 2.4, 1.2, 4), d = placaRaspada(p.seed, l, textoDe(p.params)); return parede(l, d.face, d.topo); } },
  { id: 'tocha-de-tumba', nome: 'Tocha de tumba', categoria: 'parede', tipo: 'parede', funcoes: [...FN, 'corredor'], ...T, tags: ['tocha', 'fogo', 'azul', 'fria', 'luz', 'parede', 'tumba', 'brilho'], pegada: [0.4, 0.3],
    campos: [campo('cor', 'Chama (0 fria, 1 quente)', 0, 0, 1, 1)], gerar: p => { const d = tochaDaTumba(i(p, 'cor', 0, 1)); return parede(0.4, d.face, d.topo); } },
];
