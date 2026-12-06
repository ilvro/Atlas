import { elipse, poli, ret, type Parte } from '../descricao.ts';
import { tom } from '../materiais.ts';
import { mulberry32 } from '../ruido.ts';
import { LUZ_X, LUZ_Y, bolha, lente, sombraNoChao, tira } from '../organico.ts';
import { num, parede, piso, type Receita } from './comum.ts';
import { BRONZE, ID, LATAO, MADEIRA, O, S, anel, arco, bloco, cilindro, cranio, desgaste, disco, em, osso, quadro, retR, type Quadro, type Tons } from './formas.ts';
import { ARENITO, CALCARIO, desenhoDoOficio, sigilo } from './tumba.ts';

// O que os vivos deixaram na tumba: passos, restos, ferramentas, oferendas, fogo. Tudo serve à mesa (pista, perigo ou cobertura).

const AZUL = '#27498c', OCRE = '#b0702a', OCRE_ESCURO = '#7c481c', TINTA = '#1e1612', CREME = '#e6d8b8', PRETO = '#0b0908', BARRO: Tons = { nanquim: '#20110a', sombra: '#66351c', base: '#8e5030', meio: '#a3623c', luz: '#bd7e54', brilho: '#d8a680' };
const N = { contorno: 'leve' as const, sombraLeve: true, detalhe: 1 as const };
const inteiro = Math.round;

/** Archote de ferro que sai da parede (a parede fica em −y): apagado, a ponta carbonizada; aceso, a chama fria ou quente. */
function archote(chama: boolean, cor: number): Parte[] {
  const ps: Parte[] = [], f = quadro(0, 0);
  ps.push(poli(retR(f, 0, -0.42, 0.3, 0.12, 0.03), '#0e0c0a', 0.5, N), poli(retR(f, 0, -0.42, 0.24, 0.07, 0.02), '#3a342c', 0.51, { ...O, detalhe: 2 }));
  cilindro(ps, 0, -0.38, 0, 0.0, 0.07, 0.06, { nanquim: '#0c0a08', sombra: '#1e1a16', base: '#302a24', meio: '#403830', luz: '#5a5046', brilho: '#7c7064' }, 0.9);
  cilindro(ps, 0, -0.14, 0, 0.2, 0.13, 0.2, MADEIRA, 1.2);
  disco(ps, 0, 0.2, 0.14, { nanquim: '#080605', sombra: '#16110d', base: '#241c16', meio: '#30261e', luz: '#42362c', brilho: '#5a4c40' }, 1.3);
  for (const [x, y] of [[-0.04, 0.17], [0.05, 0.22], [0.0, 0.26]] as const) ps.push(elipse(x, y, 0.06, 0.05, '#4a4038', 1.32, { ...O, detalhe: 3 }));
  if (chama) {
    const c = cor === 1 ? ['#a8420a', '#e07a18', '#ffc866', '#fff0c0'] : ['#1440a0', '#3a80e8', '#90ccff', '#e8f6ff'], B: Partial<Parte> = { ...O, brilho: true, detalhe: 1 };
    ps.push(elipse(0, 0.2, 0.56, 0.6, c[0]!, 1.4, { ...B, alfa: 0.55, desfoque: 0.1 }), poli([-0.14, 0.24, -0.11, 0.08, 0, -0.06, 0.12, 0.08, 0.14, 0.24, 0.07, 0.33, -0.07, 0.33], c[1]!, 1.42, { ...B, desfoque: 0.025 }), poli([-0.08, 0.24, -0.05, 0.13, 0.02, 0.04, 0.08, 0.16, 0.08, 0.25, 0, 0.3], c[2]!, 1.43, { ...B, desfoque: 0.015 }), elipse(0.01, 0.22, 0.07, 0.11, c[3]!, 1.44, B));
  }
  return ps;
}

/** Pegadas no pó, de −x para +x: um só caminhante, com o passo que hesita. */
function pegadas(seed: number, C: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], n = Math.max(2, inteiro(C / 0.62));
  for (let k = 0; k < n; k++) {
    const l = k % 2 ? 1 : -1, f = quadro(-C / 2 + 0.1 + (k + 0.5) * C / n + (r() - 0.5) * 0.08, l * 0.13 + (r() - 0.5) * 0.04, l * 0.12 + (r() - 0.5) * 0.14);
    const pe = [-0.15, -0.035, -0.1, -0.06, -0.02, -0.045, 0.05, -0.062, 0.13, -0.055, 0.17, 0, 0.13, 0.055, 0.05, 0.055, -0.02, 0.035, -0.1, 0.055, -0.15, 0.035];
    ps.push(poli(em(f, pe.map(v => v * 1.5)), '#e0c898', 0.008, { ...S, alfa: 0.45, detalhe: 1 }), poli(em(f, pe.map(v => v * 1.25)), '#3c2a18', 0.01, { ...S, alfa: 0.62, detalhe: 1 }), poli(em(f, pe.map(v => v * 0.9)), '#241708', 0.011, { ...S, alfa: 0.4, detalhe: 2 }));
  }
  return ps;
}

/** Sulcos de pedra arrastada ou arranhões fundos, ao longo de x. */
function sulcos(seed: number, C: number, L: number, n: number, esp: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  for (let k = 0; k < n; k++) {
    const y = (k + 0.5) * L / n - L / 2 + (r() - 0.5) * L / n * 0.6, a = -C / 2 + 0.06 + r() * C * 0.25, b = C / 2 - 0.06 - r() * C * 0.25, p: number[] = [];
    for (let j = 0; j <= 5; j++) p.push(a + (b - a) * j / 5, y + (r() - 0.5) * 0.05);
    const w = esp * (0.5 + r() * 0.8);
    ps.push(tira(p.map((v, i) => v + (i % 2 ? w * 0.5 : 0)), w, '#e2cda2', 0.008, { ...S, alfa: 0.55, detalhe: 2 }, 0.1), tira(p, w, '#1e140a', 0.01, { ...O, alfa: 0.8, detalhe: 1 }, 0.1));
  }
  return ps;
}

function jarro(ps: Parte[], x: number, y: number, s: number, t: Tons, z: number): void {
  disco(ps, x, y, 0.2 * s, t, z); ps.push(tira(anel(x, y, 0.15 * s), 0.025 * s, OCRE_ESCURO, z + 0.02, { ...O, detalhe: 2 })); disco(ps, x, y, 0.1 * s, t, z + 0.1);
  ps.push(elipse(x + 0.01, y + 0.01, 0.13 * s, 0.13 * s, PRETO, z + 0.13, { ...O, detalhe: 1 }));
}
/** Potes de oferenda em cacos, com a areia que guardavam e, se pedido, as flores que secaram. */
function potesQuebrados(seed: number, flores: boolean): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  ps.push(poli(bolha(0, 0.05, 0.7, 0.5, 20, 0.2, r), '#3a2413', 0.006, { ...S, alfa: 0.55, desfoque: 0.12, detalhe: 1 }));
  for (const [x, y] of [[-0.35, -0.12], [0.3, 0.16]] as const) {
    const a = r() * 6.28, g = bolha(x, y, 0.26, 0.22, 12, 0.12, r, a);
    ps.push(poli(g.map(v => v + 0.02), BARRO.nanquim, 0.2, N), poli(g, BARRO.base, 0.21, { ...O, detalhe: 1 }), poli(bolha(x - 0.06, y - 0.05, 0.16, 0.12, 10, 0.1, r), BARRO.luz, 0.215, { ...S, detalhe: 2 }));
    const b = quadro(x, y, a); ps.push(poli(em(b, [0.02, -0.1, 0.14, -0.17, 0.3, -0.09, 0.22, 0.02, 0.3, 0.12, 0.12, 0.14, 0.04, 0.06]), PRETO, 0.22, { ...O, detalhe: 1 }), tira(em(b, [-0.12, -0.18, -0.15, 0, -0.12, 0.18]), 0.03, OCRE_ESCURO, 0.222, { ...O, detalhe: 2 }));
  }
  for (let k = 0; k < 24; k++) { const x = (r() - 0.5) * 1.5, y = (r() - 0.5) * 1.1, s = 0.04 + r() * 0.09, f = quadro(x, y, r() * 6.28), p = [-s, -s * 0.5, s * 0.6, -s * 0.8, s, s * 0.4, -s * 0.3, s * 0.8]; ps.push(poli(em(f, p.map(v => v * 1.2)), BARRO.nanquim, 0.06, { ...O, detalhe: 2 }), poli(em(f, p), [BARRO.base, BARRO.luz, BARRO.sombra][k % 3]!, 0.065, { ...O, detalhe: 2 })); }
  if (flores) for (let k = 0; k < 9; k++) {
    const a = -0.5 + r() * 1.1, x = -0.5 + r() * 0.4, y = -0.1 + r() * 0.5, x1 = x + Math.cos(a) * 0.6, y1 = y + Math.sin(a) * 0.45;
    ps.push(tira([x, y, (x + x1) / 2, (y + y1) / 2 + 0.04, x1, y1], 0.022, '#4e4420', 0.3, { ...O, detalhe: 2 }));
    for (let j = 0; j < 5; j++) ps.push(lente(x1, y1, j * 1.256 + a, 0.11, 0.05, k % 3 ? '#8a6a3a' : '#7a3a34', 0.31, { contorno: 'leve', semSombra: true, detalhe: 2 }));
    ps.push(elipse(x1, y1, 0.05, 0.05, '#3a2a14', 0.32, { ...O, detalhe: 2 }));
  }
  return ps;
}

/** Trilho de bronze no chão, em volta do pé de um espelho, com as marcas de parada. */
function trilho(D: number): Parte[] {
  const ps: Parte[] = [], R = D / 2 - 0.1, sup: Partial<Parte> = { ...S, detalhe: 1 };
  ps.push(tira(anel(0, 0, R, R, 64), 0.16, '#2a1a0c', 0.005, { ...sup, alfa: 0.9 }), tira(anel(0, 0, R, R, 64), 0.1, BRONZE.base, 0.006, sup), tira(arco(0, 0, R, R, Math.PI, Math.PI * 1.6, 24), 0.035, BRONZE.brilho, 0.007, { ...sup, alfa: 0.8 }));
  for (let k = 0; k < 36; k++) { const a = k * Math.PI / 18, c = Math.cos(a), s = Math.sin(a), l = k % 3 ? 0.12 : 0.26; ps.push(tira([c * (R - 0.13), s * (R - 0.13), c * (R - 0.13 - l), s * (R - 0.13 - l)], k % 3 ? 0.02 : 0.035, OCRE_ESCURO, 0.006, { ...sup, alfa: 0.85 })); }
  return ps;
}

/** Espelho de latão tombado, rachado em estrela, com os cacos em volta. */
function espelhoCaido(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, bolha(0.1, 0, 0.95, 0.75, 18, 0.05, r), 0.02, '#0d0a08', 0.5);
  cilindro(ps, -1.15, 0.25, -0.5, 0.1, 0.1, 0.14, BRONZE, 0.12); for (const a of [2.2, 3.1, 4.0]) cilindro(ps, -1.1, 0.24, -1.1 + Math.cos(a) * 0.42, 0.24 + Math.sin(a) * 0.42, 0.11, 0.06, BRONZE, 0.1);
  ps.push(elipse(0.12, 0.03, 1.4, 1.3, LATAO.nanquim, 0.2, N), elipse(0.1, 0, 1.36, 1.26, LATAO.sombra, 0.21, { ...O, detalhe: 1 }), elipse(0.1, 0, 1.22, 1.12, LATAO.base, 0.22, { contorno: 'leve', semSombra: true, detalhe: 1 }), elipse(0.05, -0.06, 0.95, 0.84, LATAO.meio, 0.222, { ...S, detalhe: 1 }), poli([-0.3, 0.15, 0.1, -0.4, 0.3, -0.38, -0.15, 0.28], LATAO.brilho, 0.225, { ...S, alfa: 0.6, detalhe: 2 }));
  for (let k = 0; k < 9; k++) { const a = k * 0.7 + r() * 0.3, d = 0.35 + r() * 0.28, m = d * 0.5; ps.push(tira([0.24, 0.1, 0.24 + Math.cos(a) * m + (r() - 0.5) * 0.07, 0.1 + Math.sin(a) * m, 0.14 + Math.cos(a) * d, 0.04 + Math.sin(a) * d], 0.03, '#160e04', 0.23, { ...O, detalhe: 1 }, 0.2)); }
  ps.push(poli([0.24, 0.1, 0.62, 0.22, 0.46, 0.46, 0.3, 0.4], '#1c1206', 0.232, { ...O, detalhe: 1 }));
  for (let k = 0; k < 8; k++) { const f = quadro(0.6 + r() * 0.6, 0.25 + (r() - 0.4) * 0.7, r() * 6.28), s = 0.06 + r() * 0.1; ps.push(poli(em(f, [-s, 0, s * 0.4, -s * 0.6, s, s * 0.3]), k % 2 ? LATAO.brilho : LATAO.meio, 0.06, { contorno: 'leve', semSombra: true, detalhe: 2 })); }
  return ps;
}

/** Altar baixo com seis encaixes em fila: o lugar da ordem das tabuletas. */
function altarDeEncaixes(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, [-1.75, -0.8, 1.75, -0.8, 1.8, 0.85, -1.75, 0.85], 0.02, '#0d0a08', 0.5);
  bloco(ps, ID, 3.5, 1.7, ARENITO, 0.25, 0.1); bloco(ps, ID, 3.2, 1.4, CALCARIO, 0.6, 0.08); desgaste(ps, r, ID, 3.2, 1.4, CALCARIO, 0.6, 4);
  for (let k = 0; k < 6; k++) {
    const f = quadro((k - 2.5) * 0.49, 0); ps.push(poli(retR(f, 0, -0.06, 0.4, 0.66, 0.03), PRETO, 0.62, { contorno: 'leve', semSombra: true, detalhe: 1 }), poli(retR(f, 0.02, -0.02, 0.34, 0.56, 0.02), '#2e2216', 0.622, { ...O, detalhe: 1 }));
    for (let j = 0; j <= k; j++) ps.push(elipse((k - 2.5) * 0.49 + (j - k / 2) * 0.06, 0.45, 0.04, 0.04, OCRE_ESCURO, 0.63, { ...O, detalhe: 2 }));
  }
  ps.push(tira([-1.5, -0.56, 1.5, -0.56], 0.05, AZUL, 0.63, { ...O, alfa: 0.8, detalhe: 2 }), tira([-1.5, 0.58, 1.5, 0.58], 0.05, OCRE, 0.63, { ...O, alfa: 0.8, detalhe: 2 }));
  return ps;
}

/** O canto dos pintores: tigelas de pigmento seco, pincéis e respingos. */
function pigmentos(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], cores = [AZUL, OCRE, '#8a2e1c', CREME, '#1c1a18', '#4a7a6a'];
  for (let k = 0; k < 26; k++) ps.push(poli(bolha((r() - 0.5) * 1.8, (r() - 0.5) * 1.2, 0.03 + r() * 0.1, 0.03 + r() * 0.08, 9, 0.35, r), cores[k % 5]!, 0.006, { ...S, alfa: 0.65, detalhe: 2 }));
  cores.forEach((c, k) => { const x = -0.62 + (k % 3) * 0.48 + (r() - 0.5) * 0.12, y = -0.28 + Math.floor(k / 3) * 0.42 + (r() - 0.5) * 0.1; disco(ps, x, y, 0.15, BARRO, 0.12); ps.push(elipse(x, y, 0.22, 0.22, BARRO.sombra, 0.14, { ...O, detalhe: 1 }), poli(bolha(x, y, 0.09, 0.09, 10, 0.15, r), c, 0.142, { ...O, detalhe: 1 }), elipse(x - 0.03, y - 0.03, 0.06, 0.04, tom(c, 0.3), 0.144, { ...S, detalhe: 3 })); });
  for (let k = 0; k < 4; k++) { const f = quadro(0.5 + k * 0.1, 0.2 - k * 0.13, 0.7 + k * 0.45); ps.push(tira(em(f, [-0.3, 0, 0.22, 0]), 0.035, MADEIRA.luz, 0.16 + k * 0.01, N), tira(em(f, [0.22, 0, 0.33, 0]), 0.05, cores[k]!, 0.162 + k * 0.01, { contorno: 'leve', detalhe: 2 }, 0.3)); }
  return ps;
}

/** O que sobrou do escavador: picareta, cantil, lamparina seca e migalhas sobre um pano. */
function apetrechos(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  const pano = bolha(0, 0.1, 0.85, 0.55, 14, 0.1, r); ps.push(poli(pano.map(v => v + 0.015), '#20160c', 0.02, N), poli(pano, '#6c5638', 0.03, { ...O, detalhe: 1 })); for (let k = 0; k < 6; k++) ps.push(tira([-0.6 + k * 0.22, -0.2, -0.5 + k * 0.22, 0.1, -0.56 + k * 0.22, 0.42], 0.03, k % 2 ? '#7e6746' : '#54422a', 0.035, { ...S, alfa: 0.6, detalhe: 2 }, 0.2));
  cilindro(ps, -0.75, -0.42, 0.45, -0.2, 0.07, 0.06, MADEIRA, 0.1); const f = quadro(0.45, -0.2, 0.18); ps.push(tira(em(f, [-0.06, -0.42, 0.08, -0.2, 0.1, 0, 0.08, 0.2, -0.06, 0.42]), 0.1, '#14120f', 0.14, N, 0.2), tira(em(f, [-0.06, -0.4, 0.07, -0.2, 0.09, 0, 0.07, 0.2, -0.06, 0.4]), 0.06, '#6e665c', 0.145, { ...O, detalhe: 1 }, 0.2));
  ps.push(poli(bolha(-0.4, 0.2, 0.2, 0.26, 14, 0.06, r), '#1a0e06', 0.1, N), poli(bolha(-0.41, 0.19, 0.17, 0.23, 14, 0.06, r), '#6a4224', 0.11, { ...O, detalhe: 1 }), elipse(-0.46, 0.12, 0.12, 0.18, '#8a5c36', 0.115, { ...S, detalhe: 2 })); cilindro(ps, -0.34, -0.06, -0.3, -0.16, 0.08, 0.06, MADEIRA, 0.12);
  disco(ps, 0.28, 0.28, 0.12, BARRO, 0.1); ps.push(elipse(0.28, 0.28, 0.1, 0.1, PRETO, 0.13, { ...O, detalhe: 2 }), lente(0.4, 0.31, 0.2, 0.16, 0.1, BARRO.meio, 0.12, { contorno: 'leve', detalhe: 2 }), elipse(0.44, 0.32, 0.04, 0.04, '#0a0706', 0.13, { ...O, detalhe: 2 }));
  for (let k = 0; k < 12; k++) ps.push(elipse(0.02 + r() * 0.5, 0.0 + r() * 0.24, 0.04, 0.035, k % 2 ? '#b89258' : '#8a6a3a', 0.05, { contorno: 'leve', semSombra: true, detalhe: 3 })); osso(ps, -0.1, 0.36, 0.3, 0.22, 0.035, 0.06, '#c2b08e', r);
  return ps;
}

/** Doze riscos no chão e o 13º cortado com força, muitas vezes. */
function contagem(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], risco = (p: number[], w: number) => ps.push(tira(p.map((v, i) => v + (i % 2 ? 0.015 : 0.02)), w, '#ecd9b0', 0.008, { ...S, alfa: 0.6, detalhe: 2 }, 0.2), tira(p, w, '#150d06', 0.01, { ...O, alfa: 0.9, detalhe: 1 }, 0.2));
  for (let k = 0; k < 12; k++) { const x = -1.05 + k * 0.13 + Math.floor(k / 4) * 0.06; risco([x + (r() - 0.5) * 0.03, -0.3, x, 0, x + (r() - 0.5) * 0.05, 0.3], 0.04); }
  for (let k = 0; k < 5; k++) risco([0.92 + (r() - 0.5) * 0.08, -0.36, 0.94 + (r() - 0.5) * 0.06, 0.36], 0.05);
  for (let k = 0; k < 7; k++) risco([0.66 + r() * 0.06, 0.28 - k * 0.04 + (r() - 0.5) * 0.12, 1.2, -0.24 + k * 0.04 + (r() - 0.5) * 0.16], 0.05);
  return ps;
}

/** O objeto do ofício sobre a mesa: remo, cântaro, foice, pão, cálamo, harpa, tear, cinzel e malho, leque, lança, chave e estrela. */
function objetoDoOficio(ps: Parte[], tipo: number, r: () => number): void {
  const z = 0.9, haste = (a: number, b: number, c: number, d: number, w: number, t = MADEIRA) => cilindro(ps, a, b, c, d, w, w, t, z), forma = (p: number[], t: Tons) => ps.push(poli(p.map(v => v + 0.012), t.nanquim, z + 0.02, N), poli(p, t.base, z + 0.022, { ...O, detalhe: 1 }), poli(p.map((v, i) => v * 0.75 + (i % 2 ? LUZ_Y : LUZ_X) * 0.03), t.luz, z + 0.024, { ...S, alfa: 0.7, detalhe: 2 }));
  const ferro: Tons = { nanquim: '#100e0c', sombra: '#3c3832', base: '#5c564e', meio: '#706a60', luz: '#948c80', brilho: '#bab2a4' };
  switch (tipo % 12) {
    case 0: haste(-0.4, 0.14, 0.14, -0.06, 0.06); forma([0.1, -0.1, 0.4, -0.26, 0.46, -0.12, 0.18, 0.04], MADEIRA); break;
    case 1: jarro(ps, 0, 0, 1.05, BARRO, z); ps.push(tira(arco(0.2, 0, 0.1, 0.1, -1.4, 1.4), 0.045, BARRO.base, z + 0.05, N)); break;
    case 2: ps.push(tira(arco(0.05, 0.04, 0.26, 0.24, -2.9, 0.3, 14), 0.1, ferro.nanquim, z, N, 0.2), tira(arco(0.05, 0.03, 0.26, 0.24, -2.9, 0.3, 14), 0.065, ferro.luz, z + 0.01, { ...O, detalhe: 1 }, 0.2)); haste(-0.2, 0.0, -0.36, 0.24, 0.07); break;
    case 3: for (const x of [-0.17, 0.17]) { forma(bolha(x, 0.02, 0.16, 0.12, 14, 0.05, r), { ...BARRO, base: '#9a6a34', luz: '#c89a5c' }); for (const u of [-0.06, 0.03]) ps.push(tira([x + u, -0.04, x + u + 0.04, 0.07], 0.02, '#5c3a18', z + 0.03, { ...O, detalhe: 2 })); } break;
    case 4: forma(retR(quadro(-0.06, 0, -0.1), 0, 0, 0.44, 0.34, 0.02), { ...CALCARIO, base: '#cdb888', luz: '#e8dab2' }); for (let k = 0; k < 4; k++) ps.push(tira([-0.2, -0.08 + k * 0.06, 0.1, -0.1 + k * 0.06], 0.016, TINTA, z + 0.03, { ...O, detalhe: 2 })); haste(0.12, 0.2, 0.36, -0.2, 0.03); break;
    case 5: ps.push(tira([-0.28, 0.24, -0.3, -0.16, -0.06, -0.26, 0.28, -0.16], 0.09, MADEIRA.nanquim, z, N), tira([-0.28, 0.24, -0.3, -0.16, -0.06, -0.26, 0.28, -0.16], 0.055, MADEIRA.luz, z + 0.01, { ...O, detalhe: 1 })); for (let k = 0; k < 5; k++) ps.push(tira([-0.28, 0.2 - k * 0.06, 0.24 - k * 0.1, -0.16], 0.012, CREME, z + 0.005, { ...O, detalhe: 2 })); break;
    case 6: for (const y of [-0.2, 0.2]) haste(-0.34, y, 0.34, y, 0.06); for (let k = 0; k < 9; k++) ps.push(tira([-0.28 + k * 0.07, -0.18, -0.28 + k * 0.07, 0.18], 0.02, k % 2 ? CREME : '#b89a6a', z - 0.01, { ...O, detalhe: 2 })); ps.push(ret(0, 0.08, 0.6, 0.16, AZUL, z + 0.005, { contorno: 'leve', semSombra: true, detalhe: 1 })); break;
    case 7: haste(-0.3, 0.2, 0.02, -0.1, 0.06); forma(retR(quadro(0.06, -0.14, -0.75), 0, 0, 0.16, 0.3, 0.03), MADEIRA); haste(0.06, 0.24, 0.36, 0.06, 0.06, ferro); break;
    case 8: for (let k = -3; k <= 3; k++) ps.push(lente(0.02, 0.12, -Math.PI / 2 + k * 0.3, 0.42, 0.12, k % 2 ? AZUL : CREME, z + 0.01 + k * 0.001, { contorno: 'leve', semSombra: true, detalhe: 1 })); haste(0.02, 0.1, 0.02, 0.34, 0.05); break;
    case 9: haste(-0.42, 0.24, 0.16, -0.06, 0.05); forma([0.12, -0.12, 0.44, -0.24, 0.22, 0.02], ferro); break;
    case 10: ps.push(tira(anel(-0.22, 0, 0.11), 0.07, BRONZE.nanquim, z, N), tira(anel(-0.22, 0, 0.11), 0.04, BRONZE.luz, z + 0.01, { ...O, detalhe: 1 })); haste(-0.1, 0, 0.36, 0, 0.06, BRONZE); for (const x of [0.22, 0.33]) haste(x, 0, x, 0.15, 0.05, BRONZE); break;
    default: forma(Array.from({ length: 16 }, (_, k) => { const a = -Math.PI / 2 + k * Math.PI / 8, d = k % 2 ? 0.11 : 0.28; return [Math.cos(a) * d, Math.sin(a) * d]; }).flat(), LATAO); ps.push(elipse(0, 0, 0.1, 0.1, AZUL, z + 0.03, { contorno: 'leve', semSombra: true, detalhe: 2 }));
  }
}
/** Mesinha de oferendas: o tampo de pedra, o desenho do ofício na borda e o objeto de quem está no sarcófago. */
function mesaDeOferenda(seed: number, oficio: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, [-0.62, -0.42, 0.62, -0.42, 0.66, 0.5, -0.6, 0.5], 0.02, '#0d0a08', 0.5);
  bloco(ps, ID, 0.9, 0.6, ARENITO, 0.3, 0.05); bloco(ps, ID, 1.2, 0.85, CALCARIO, 0.7, 0.06); desgaste(ps, r, ID, 1.2, 0.85, CALCARIO, 0.7, 2);
  ps.push(poli(retR(ID, 0, -0.02, 1.02, 0.66, 0.03), CALCARIO.sombra, 0.72, { ...O, alfa: 0.5, detalhe: 2 }), elipse(0, 0.33, 0.19, 0.12, '#4a2a10', 0.725, { ...O, detalhe: 2 }));
  desenhoDoOficio(ps, oficio, 0, 0.335, 0.11, 0.73); objetoDoOficio(ps, oficio, r);
  for (let k = 0; k < 5; k++) ps.push(poli(bolha((r() - 0.5), (r() - 0.5) * 0.6, 0.05, 0.03, 8, 0.3, r), '#c8b184', 0.735, { ...S, alfa: 0.6, detalhe: 3 }));
  return ps;
}

/** O Registro: estela larga inclinada num plinto, com doze linhas (o desenho do ofício e o nome riscado em sinais). */
function registro(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, [-1.5, -0.95, 1.5, -0.95, 1.55, 1.05, -1.5, 1.05], 0.02, '#0d0a08', 0.55);
  bloco(ps, ID, 3, 1.9, ARENITO, 0.3, 0.1); desgaste(ps, r, ID, 3, 1.9, ARENITO, 0.3, 4);
  const topo = [-1.3, 0.75, -1.3, -0.45, ...arco(0, -0.45, 1.3, 0.35, Math.PI, Math.PI * 2, 14), 1.3, 0.75];
  ps.push(poli(topo.map((v, i) => v * 1.03 + (i % 2 ? 0.05 : 0.03)), CALCARIO.nanquim, 0.8, N), poli(topo, CALCARIO.base, 0.81, { ...O, detalhe: 1 }), poli(topo.map(v => v * 0.94), CALCARIO.luz, 0.815, { ...S, detalhe: 1 }));
  sigilo(ps, quadro(0, -0.56), 7, 0.32, '#8a5c18', 0.83);
  for (let k = 0; k < 12; k++) { const c = Math.floor(k / 4), y = -0.28 + (k % 4) * 0.27, x = -0.82 + c * 0.83; desenhoDoOficio(ps, k, x - 0.22, y, 0.18, 0.83); for (let q = 0; q < 4; q++) sigilo(ps, quadro(x - 0.02 + q * 0.14, y), k * 3 + q + inteiro(r() * 2), 0.11, TINTA, 0.83); }
  return ps;
}

/** Faixa pintada no chão, ao longo de x: as duas bordas, as figuras que se repetem e o gasto dos passos no meio. */
function procissao(seed: number, C: number, L: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], sup: Partial<Parte> = { ...S, detalhe: 1 }, w = L / 2, n = Math.max(1, inteiro(C / 1.1));
  ps.push(ret(0, 0, C, L, '#6a3414', 0.003, { ...sup, alfa: 0.34 }));
  for (const s of [-1, 1]) { ps.push(ret(0, s * (w - 0.07), C, 0.12, AZUL, 0.004, { ...sup, alfa: 0.75 }), ret(0, s * (w - 0.2), C, 0.06, OCRE, 0.004, { ...sup, alfa: 0.8 }), ret(0, s * (w - 0.62), C, 0.05, OCRE, 0.004, { ...sup, alfa: 0.7 })); for (let k = 0; k < n * 3; k++) { const x = -C / 2 + (k + 0.5) * C / (n * 3); ps.push(poli([x - 0.11, s * (w - 0.56), x, s * (w - 0.28), x + 0.11, s * (w - 0.56)], k % 2 ? AZUL : '#7e2c14', 0.005, { ...sup, alfa: 0.75 })); } }
  for (let k = 0; k < n; k++) sigilo(ps, quadro(-C / 2 + (k + 0.5) * C / n, 0, Math.PI / 2), k, Math.min(0.8, L * 0.26), '#5e2810', 0.006, { alfa: 0.7, suave: true });
  for (let k = 0; k < C * L * 1.4; k++) { const s = 0.06 + r() * 0.2; ps.push(poli(bolha((r() - 0.5) * (C - 0.5), (r() - 0.5) * (L - 0.4), s, s * 0.6, 9, 0.4, r), '#b8986a', 0.008, { ...sup, alfa: 0.3 + r() * 0.35, desfoque: s * 0.15 })); }
  return ps;
}

/** Quatro vasos de vísceras, com as tampas em forma de cabeça. */
function vasosCanopos(seed: number, caido: boolean): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, bolha(0, 0.03, 0.85, 0.3, 16, 0.05, r), 0.02, '#0d0a08', 0.45);
  for (let k = 0; k < 4; k++) {
    const x = -0.6 + k * 0.4, y = (r() - 0.5) * 0.05;
    if (caido && k === 3) { const g = quadro(x + 0.12, 0.16, 0.6); ps.push(poli(retR(g, 0, 0, 0.44, 0.28, 0.12), CALCARIO.nanquim, 0.2, N), poli(retR(g, -0.01, -0.01, 0.4, 0.24, 0.1), CALCARIO.meio, 0.21, { ...O, detalhe: 1 })); const [hx, hy] = g(0.22, 0); ps.push(elipse(hx, hy, 0.15, 0.22, PRETO, 0.22, { ...O, detalhe: 1 }), poli(bolha(hx + 0.12, hy + 0.1, 0.16, 0.09, 10, 0.25, r), '#2c130c', 0.01, { ...S, alfa: 0.85, detalhe: 1 })); continue; }
    disco(ps, x, y, 0.18, CALCARIO, 0.4); ps.push(tira(anel(x, y, 0.145), 0.028, k % 2 ? AZUL : OCRE_ESCURO, 0.42, { ...O, detalhe: 2 }));
    const t = [ARENITO, BARRO, CALCARIO, ARENITO][k]!; disco(ps, x, y, 0.105, t, 0.6);
    if (k === 0) ps.push(poli([x - 0.05, y + 0.06, x, y + 0.16, x + 0.05, y + 0.06], OCRE, 0.63, { contorno: 'leve', detalhe: 2 }));
    if (k === 1) for (const s of [-1, 1]) ps.push(poli([x + s * 0.04, y - 0.06, x + s * 0.1, y - 0.18, x + s * 0.11, y - 0.02], t.sombra, 0.63, { contorno: 'leve', detalhe: 2 }));
    if (k === 2) ps.push(tira(arco(x, y + 0.01, 0.1, 0.1, Math.PI, Math.PI * 2), 0.05, AZUL, 0.63, { ...O, detalhe: 2 }));
    if (k === 3) ps.push(elipse(x, y + 0.07, 0.1, 0.1, t.luz, 0.63, { contorno: 'leve', detalhe: 2 }));
    for (const s of [-1, 1]) ps.push(elipse(x + s * 0.035, y + 0.02, 0.026, 0.02, TINTA, 0.64, { ...O, detalhe: 2 }));
  }
  return ps;
}

/** Incensário de bronze tombado, com a cinza que se espalhou. */
function incensario(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  for (let k = 0; k < 6; k++) ps.push(poli(bolha(0.3 + k * 0.07, 0.04 + (r() - 0.5) * 0.15, 0.36 - k * 0.04, 0.22 - k * 0.02, 14, 0.2, r), k % 2 ? '#8c8478' : '#4e463e', 0.006 + k * 0.001, { ...S, alfa: 0.4, desfoque: 0.05, detalhe: 1 }));
  cilindro(ps, -0.6, -0.06, -0.12, 0, 0.16, 0.3, BRONZE, 0.18); disco(ps, -0.6, -0.06, 0.15, BRONZE, 0.16, 0.2); disco(ps, 0.02, 0.01, 0.2, BRONZE, 0.24, 0.24); ps.push(elipse(0.05, 0.02, 0.26, 0.36, '#0e0a06', 0.27, { ...O, detalhe: 1 }), elipse(0.09, 0.05, 0.14, 0.24, '#5c544a', 0.272, { ...S, detalhe: 2 }));
  return ps;
}

/** Bicho sacrificado: o crânio de chifres, as costelas e as pernas amarradas, sobre a mancha antiga. */
function sacrificio(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], cor = '#bfae8c';
  ps.push(poli(bolha(0, 0, 0.8, 0.5, 18, 0.2, r), '#3a140c', 0.006, { ...S, alfa: 0.55, desfoque: 0.06, detalhe: 1 }));
  ps.push(tira([-0.55, 0.02, -0.1, -0.05, 0.4, 0.02], 0.07, cor, 0.1, N)); for (let k = 0; k < 6; k++) for (const l of [-1, 1]) ps.push(tira([-0.4 + k * 0.12, -0.03, -0.42 + k * 0.12, l * 0.2, -0.32 + k * 0.12, l * 0.33], 0.035, k % 2 ? cor : tom(cor, -0.15), 0.11, { contorno: 'leve', sombraLeve: true, detalhe: 1 }, 0.3));
  for (const [x, y, a] of [[0.4, 0.1, 0.6], [0.36, 0.2, 0.35], [0.4, -0.12, 0.2]] as const) osso(ps, x, y, a, 0.4, 0.055, 0.12, cor, r);
  cranio(ps, -0.68, 0.05, Math.PI + 0.4, 0.42, 0.14, true, cor);
  return ps;
}

/** Coluna redonda de papiro; quebrada, só o toco com os tambores caídos ao lado. */
function coluna(seed: number, quebrada: boolean): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  sombraNoChao(ps, bolha(0, 0, 0.95, 0.95, 24, 0.02, r), 0.02, '#0d0a08', 0.6);
  disco(ps, 0, 0, 0.9, ARENITO, 0.2); desgaste(ps, r, ID, 1.1, 1.1, ARENITO, 0.2, 3);
  if (quebrada) {
    ps.push(poli(bolha(0.02, 0.02, 0.7, 0.68, 20, 0.07, r), ARENITO.nanquim, 0.6, N)); const g = mulberry32(seed + 9); ps.push(poli(bolha(0, 0, 0.66, 0.64, 20, 0.07, g), ARENITO.base, 0.61, { ...O, detalhe: 1 }), poli(bolha(-0.08, -0.08, 0.46, 0.42, 14, 0.16, g), ARENITO.luz, 0.62, { ...S, detalhe: 1 }), poli(bolha(0.16, 0.18, 0.28, 0.22, 10, 0.25, g), ARENITO.sombra, 0.625, { ...S, detalhe: 2 }));
    for (let k = 0; k < 5; k++) { const a = g() * 6.28; ps.push(tira([0, 0, Math.cos(a) * 0.3, Math.sin(a) * 0.26, Math.cos(a + 0.3) * 0.58, Math.sin(a + 0.3) * 0.56], 0.03, ARENITO.nanquim, 0.63, { ...O, alfa: 0.7, detalhe: 2 }, 0.2)); }
    return ps;
  }
  disco(ps, 0, 0, 0.72, ARENITO, 0.8); disco(ps, 0, 0, 0.82, CALCARIO, 1.4);
  for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12; ps.push(lente(Math.cos(a) * 0.5, Math.sin(a) * 0.5, a, 0.28, 0.12, k % 2 ? OCRE : '#4a6a5a', 1.42, { ...O, alfa: 0.6, detalhe: 2 })); }
  disco(ps, 0, 0, 0.46, CALCARIO, 1.5); bloco(ps, ID, 0.62, 0.62, ARENITO, 1.6, 0.05); desgaste(ps, r, ID, 0.62, 0.62, ARENITO, 1.6, 2);
  return ps;
}
/** Tambores de coluna tombados em fila, ao longo de x. */
function tambores(seed: number, C: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], n = Math.max(2, inteiro(C / 1.1));
  sombraNoChao(ps, bolha(0, 0.05, C / 2 - 0.1, 0.7, 24, 0.05, r), 0.02, '#0d0a08', 0.55);
  for (let k = 0; k < 40; k++) { const x = (r() - 0.5) * C * 0.95, y = (r() - 0.5) * 1.7, s = 0.04 + r() * 0.1; ps.push(poli(bolha(x, y, s, s * 0.8, 7, 0.3, r), tom(ARENITO.base, (r() - 0.6) * 0.4), 0.08, { contorno: 'leve', semSombra: true, detalhe: 2 })); }
  for (let k = 0; k < n; k++) { const x = -C / 2 + 0.2 + (k + 0.5) * (C - 0.4) / n, a = (r() - 0.5) * 0.34 * (k + 0.5), l = (C - 0.4) / n * 0.44, y = (r() - 0.5) * 0.2, c = Math.cos(a), s = Math.sin(a); cilindro(ps, x - c * l, y - s * l, x + c * l, y + s * l, 1.15, 1.15, ARENITO, 0.3 + k * 0.02); const p = quadro(x, y, a); for (const u of [-0.5, 0.5]) ps.push(tira(em(p, [u * l, -0.5, u * l + 0.03, 0, u * l, 0.5]), 0.05, k % 2 ? OCRE : AZUL, 0.315 + k * 0.02, { ...S, alfa: 0.45, detalhe: 2 })); }
  return ps;
}

/** Chão que cedeu e se gastou: lascas, pó e lajes afundadas. Quebra a repetição de um piso grande. */
function chaoGasto(seed: number, C: number, L: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], p = () => { const a = r() * 6.28, d = Math.sqrt(r()) * 0.86; return [Math.cos(a) * d * C / 2, Math.sin(a) * d * L / 2, d] as const; };
  for (let k = 0; k < 4; k++) ps.push(poli(bolha((r() - 0.5) * C * 0.1, (r() - 0.5) * L * 0.1, C * (0.4 - k * 0.06), L * (0.4 - k * 0.06), 28, 0.12, r), k % 2 ? '#2e1e10' : '#c0a274', 0.004 + k * 0.001, { ...S, alfa: 0.22, desfoque: Math.min(0.5, L * 0.08), detalhe: 1 }));
  for (let k = 0; k < Math.max(2, C * L * 0.14); k++) { const [x, y] = p(), w = 0.4 + r() * 0.4, f = quadro(x * 0.85, y * 0.8, (r() - 0.5) * 0.12); ps.push(poli(retR(f, 0, 0, w, 0.36, 0.03), '#1a1008', 0.009, { ...O, alfa: 0.8, detalhe: 1 }), poli(retR(f, 0.03, 0.04, w - 0.08, 0.28, 0.03), '#5a4630', 0.0092, { ...S, alfa: 0.9, detalhe: 1 })); for (let j = 0; j < 4; j++) { const [a, b] = f((r() - 0.5) * w * 0.8, (r() - 0.5) * 0.24), s = 0.05 + r() * 0.08; ps.push(poli(bolha(a, b, s, s * 0.7, 6, 0.3, r), ARENITO.meio, 0.0096, { contorno: 'leve', semSombra: true, detalhe: 2 })); } }
  for (let k = 0; k < Math.min(120, C * L * 2.4); k++) { const [x, y, d] = p(), s = (0.025 + r() * r() * 0.16) * (1.15 - d * 0.5), g = bolha(0, 0, s, s * 0.75, 6, 0.3, r); ps.push(poli(g.map((v, i) => v * 1.12 + (i % 2 ? y + 0.018 : x + 0.015)), ARENITO.nanquim, 0.012, { ...O, alfa: 0.8, detalhe: 2 }), poli(g.map((v, i) => v + (i % 2 ? y : x)), tom(ARENITO.base, (r() - 0.6) * 0.4), 0.013, { ...O, detalhe: 2 }), poli(g.map((v, i) => v * 0.55 + (i % 2 ? y - s * 0.2 : x - s * 0.2)), ARENITO.luz, 0.014, { ...O, alfa: 0.8, detalhe: 3 })); }
  return ps;
}

/** Friso de pedra escura embutido no piso, ao longo de x: emoldura uma sala, um lado por vez. */
function friso(seed: number, C: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], sup: Partial<Parte> = { ...S, detalhe: 1 };
  ps.push(ret(0, 0, C, 0.8, '#4a2c16', 0.002, { ...sup, alfa: 0.55 })); for (const s of [-1, 1]) ps.push(ret(0, s * 0.33, C, 0.07, OCRE, 0.003, { ...sup, alfa: 0.6 }));
  const n = Math.max(1, inteiro(C / 0.6)); for (let k = 0; k < n; k++) if (r() > 0.12) { const x = -C / 2 + (k + 0.5) * C / n; ps.push(poli([x - 0.17, 0, x, -0.17, x + 0.17, 0, x, 0.17], k % 2 ? '#24365c' : '#8a5a2a', 0.003, { ...sup, alfa: 0.35 + r() * 0.4 })); }
  for (let q = 0; q < C * 1.4; q++) { const t = 0.12 + r() * 0.26; ps.push(poli(bolha((r() - 0.5) * (C - 0.6), (r() - 0.5) * 0.7, t, t * 0.6, 10, 0.35, r), '#b4946a', 0.004, { ...sup, alfa: 0.35, desfoque: 0.04 })); }
  return ps;
}

/** Banco baixo de pedra encostado na parede (em −y), com uma ou outra oferenda esquecida. */
function banco(seed: number, C: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [], n = Math.max(1, inteiro(C / 1.4));
  for (let k = 0; k < n; k++) { const f = quadro(-C / 2 + (k + 0.5) * C / n, 0), t = r() < 0.5 ? ARENITO : CALCARIO; bloco(ps, f, C / n - 0.03, 0.62, t, 0.42, 0.05); desgaste(ps, r, f, C / n - 0.1, 0.55, t, 0.42, 2); const q = r(); if (q < 0.4) jarro(ps, f(0, 0)[0] + (r() - 0.5) * 0.3, 0, 0.7 + r() * 0.25, BARRO, 0.5); else if (q < 0.55) { disco(ps, f(0, 0)[0], 0.02, 0.19, BARRO, 0.46); ps.push(poli(bolha(f(0, 0)[0], 0.02, 0.12, 0.1, 10, 0.2, r), '#3c3022', 0.49, { ...O, detalhe: 2 })); } }
  return ps;
}

/** Relevo que alguém raspou da parede, de propósito, até só restarem sombras das figuras. */
function raspada(seed: number, l: number): { face: Parte[]; topo: Parte[] } {
  const r = mulberry32(seed), face: Parte[] = [];
  face.push(ret(0, 1.2, l, 1.8, tom(ARENITO.sombra, -0.15), 0.02, { ...O, alfa: 0.7, detalhe: 1 }));
  for (let x = -l / 2 + 0.5; x < l / 2 - 0.3; x += 0.75) face.push(poli([x - 0.16, 0.5, x + 0.16, 0.5, x + 0.12, 1.3, x + 0.2, 1.4, x - 0.2, 1.4, x - 0.12, 1.3], ARENITO.base, 0.022, { ...S, alfa: 0.5, detalhe: 1 }), elipse(x, 1.65, 0.24, 0.4, ARENITO.base, 0.022, { ...S, alfa: 0.5, detalhe: 1 }));
  for (let k = 0; k < l * 34; k++) { const x = (r() - 0.5) * (l - 0.3), y = 0.4 + r() * 1.5; face.push(tira([x, y, x + 0.1 + r() * 0.22, y + 0.12 + r() * 0.2], 0.03, r() < 0.5 ? ARENITO.luz : ARENITO.nanquim, 0.024, { ...O, alfa: 0.4, detalhe: 2 }, 0.2)); }
  return { face, topo: [ret(0, 0.02, l, 0.04, ARENITO.sombra, 2.1, { contorno: 'leve' })] };
}

/** Loculus: nicho fundo com urnas, visto de cima como um vão escuro que entra na alvenaria (a parede fica em −y). */
function nicho(seed: number): Parte[] {
  const r = mulberry32(seed), ps: Parte[] = [];
  bloco(ps, ID, 1.8, 0.8, ARENITO, 0.5, 0.06); ps.push(poli(retR(ID, 0, 0.02, 1.5, 0.56, 0.03), PRETO, 0.52, { contorno: 'leve', semSombra: true, detalhe: 1 }), poli(retR(ID, 0, 0.1, 1.44, 0.36, 0.03), '#2a1e12', 0.522, { ...S, detalhe: 1 }));
  for (let k = 0; k < 3; k++) jarro(ps, -0.48 + k * 0.48, 0.03 + (r() - 0.5) * 0.06, 0.85 + r() * 0.25, k === 1 ? { ...CALCARIO } : BARRO, 0.56);
  return ps;
}

const T = { generos: ['antiguidade', 'deserto', 'fantasia'], kit: 'tumba' }, FN = ['templo', 'cripta', 'porao'];
const c = (id: string, rotulo: string, padrao: number, min: number, max: number, passo: number) => ({ id, rotulo, tipo: 'numero' as const, padrao, min, max, passo });
const sim = (p: { seed: number; params: Record<string, unknown> }, id: string, padrao = 0): boolean => num(p, id, padrao, 0, 1) >= 0.5;
type Extra = Partial<Omit<Receita, 'id' | 'nome' | 'gerar' | 'pegada'>>;
const chao = (id: string, nome: string, tags: string[], pegada: [number, number], altura: number, gerar: Receita['gerar'], extra: Extra = {}): Receita => ({ id, nome, categoria: altura < 0.06 ? 'tapetes' : 'decoracao', tipo: 'piso', funcoes: FN, ...T, tags: [...tags, 'tumba', ...(altura < 0.06 ? ['rasteira'] : [])], pegada, altura, gerar, ...extra });
const CL = (C: number, L: number, maxC = 20, maxL = 10) => [c('comprimento', 'Comprimento (m)', C, 1, maxC, 0.5), c('largura', 'Largura (m)', L, 0.6, maxL, 0.2)];

export const RECEITAS_DOS_RASTROS: Receita[] = [
  chao('archote', 'Archote de parede', ['tocha', 'archote', 'fogo', 'apagada', 'luz', 'parede'], [0.7, 1], 1.4, p => piso([0.7, 1], archote(sim(p, 'chama'), num(p, 'cor', 1, 0, 1) >= 0.5 ? 1 : 0)), { categoria: 'lareira-e-luz', funcoes: [...FN, 'corredor'], campos: [c('chama', 'Acesa (0 ou 1)', 0, 0, 1, 1), c('cor', 'Chama (0 fria, 1 quente)', 1, 0, 1, 1)] }),
  chao('pegadas-no-po', 'Pegadas no pó', ['pegadas', 'passos', 'po', 'pista'], [4, 0.6], 0.01, p => { const C = num(p, 'comprimento', 4, 1, 16); return piso([C, 0.6], pegadas(p.seed, C)); }, { campos: [c('comprimento', 'Comprimento (m)', 4, 1, 16, 0.5)] }),
  chao('marcas-de-arrasto', 'Marcas de arrasto', ['arrasto', 'sulcos', 'pedra', 'pista'], [2, 2], 0.01, p => { const C = num(p, 'comprimento', 2, 1, 8), L = num(p, 'largura', 2, 0.6, 6); return piso([C, L], sulcos(p.seed, C, L, inteiro(L * 5), 0.05)); }, { campos: CL(2, 2, 8, 6) }),
  chao('arranhoes', 'Arranhões no chão', ['arranhoes', 'garras', 'unhas', 'pista'], [1.4, 0.6], 0.01, p => piso([1.4, 0.6], sulcos(p.seed, 1.4, 0.5, 5, 0.04))),
  chao('riscos-de-contagem', 'Riscos de contagem', ['riscos', 'contagem', 'dias', 'treze', 'pista'], [2.6, 1], 0.01, p => piso([2.6, 1], contagem(p.seed))),
  chao('potes-quebrados', 'Potes de oferenda quebrados', ['potes', 'cacos', 'oferenda', 'flores', 'ceramica'], [1.7, 1.3], 0.3, p => piso([1.7, 1.3], potesQuebrados(p.seed, sim(p, 'flores', 1))), { campos: [c('flores', 'Flores secas (0 ou 1)', 1, 0, 1, 1)] }),
  chao('trilho-circular', 'Trilho circular no chão', ['trilho', 'bronze', 'giro', 'mecanismo'], [3, 3], 0.01, p => { const D = num(p, 'tamanho', 3, 1.5, 8); return piso([D, D], trilho(D)); }, { campos: [c('tamanho', 'Diâmetro (m)', 3, 1.5, 8, 0.5)] }),
  chao('espelho-caido', 'Espelho de latão caído', ['espelho', 'latao', 'quebrado', 'rachado', 'caido'], [2.8, 1.6], 0.3, p => piso([2.8, 1.6], espelhoCaido(p.seed))),
  chao('altar-de-encaixes', 'Altar de seis encaixes', ['altar', 'encaixes', 'enigma', 'tabuletas'], [3.6, 1.8], 0.8, p => piso([3.6, 1.8], altarDeEncaixes(p.seed))),
  chao('potes-de-pigmento', 'Potes de pigmento', ['pigmento', 'tinta', 'pinceis', 'pintor'], [2, 1.4], 0.2, p => piso([2, 1.4], pigmentos(p.seed))),
  chao('apetrechos-de-escavador', 'Apetrechos de escavador', ['picareta', 'cantil', 'lamparina', 'acampamento', 'escavador'], [1.9, 1.4], 0.2, p => piso([1.9, 1.4], apetrechos(p.seed))),
  chao('mesa-de-oferenda', 'Mesa de oferenda', ['mesa', 'oferenda', 'oficio', 'pista'], [1.3, 1], 0.8, p => piso([1.3, 1], mesaDeOferenda(p.seed, inteiro(num(p, 'oficio', 0, 0, 11)))), { categoria: 'mesas', campos: [c('oficio', 'Ofício (0 a 11, como na tampa do sarcófago)', 0, 0, 11, 1)] }),
  chao('registro-de-nomes', 'Registro dos doze nomes', ['estela', 'registro', 'nomes', 'pista'], [3.1, 2.1], 1.2, p => piso([3.1, 2.1], registro(p.seed))),
  chao('faixa-de-procissao', 'Caminho de procissão', ['procissao', 'caminho', 'faixa', 'pintura', 'piso'], [8, 3], 0.01, p => { const C = num(p, 'comprimento', 8, 1, 20), L = num(p, 'largura', 3, 1.6, 6); return piso([C, L], procissao(p.seed, C, L)); }, { campos: CL(8, 3, 20, 6) }),
  chao('vasos-canopos', 'Vasos de vísceras', ['vasos', 'canopos', 'visceras', 'urnas', 'embalsamar'], [1.9, 0.9], 0.6, p => piso([1.9, 0.9], vasosCanopos(p.seed, sim(p, 'caido'))), { campos: [c('caido', 'Um tombado (0 ou 1)', 0, 0, 1, 1)] }),
  chao('nicho-com-urnas', 'Nicho com urnas', ['nicho', 'urnas', 'loculo', 'parede'], [1.9, 0.9], 0.8, p => piso([1.9, 0.9], nicho(p.seed))),
  chao('incensario-tombado', 'Incensário tombado', ['incenso', 'incensario', 'cinza', 'tombado'], [1.7, 0.9], 0.3, p => piso([1.7, 0.9], incensario(p.seed))),
  chao('animal-sacrificado', 'Ossos de animal sacrificado', ['ossos', 'sacrificio', 'animal', 'cranio'], [2, 1.2], 0.2, p => piso([2, 1.2], sacrificio(p.seed))),
  chao('coluna-de-papiro', 'Coluna de papiro', ['coluna', 'papiro', 'cobertura', 'quebrada', 'egito'], [1.9, 1.9], 3, p => piso([1.9, 1.9], coluna(p.seed, sim(p, 'quebrada'))), { campos: [c('quebrada', 'Quebrada (0 ou 1)', 0, 0, 1, 1)] }),
  chao('tambores-de-coluna', 'Coluna tombada', ['coluna', 'tombada', 'tambores', 'ruina', 'cobertura'], [4, 1.9], 0.9, p => { const C = num(p, 'comprimento', 4, 2, 8); return piso([C, 1.9], tambores(p.seed, C)); }, { campos: [c('comprimento', 'Comprimento (m)', 4, 2, 8, 0.5)] }),
  chao('chao-gasto', 'Chão gasto e lascado', ['chao', 'gasto', 'lascas', 'entulho', 'ruina'], [5, 4], 0.02, p => { const C = num(p, 'comprimento', 5, 1, 12), L = num(p, 'largura', 4, 1, 10); return piso([C, L], chaoGasto(p.seed, C, L)); }, { funcoes: [...FN, 'corredor'], campos: CL(5, 4, 12, 10) }),
  chao('friso-de-piso', 'Friso embutido no piso', ['friso', 'moldura', 'borda', 'piso', 'mosaico'], [8, 0.8], 0.01, p => { const C = num(p, 'comprimento', 8, 1, 20); return piso([C, 0.8], friso(p.seed, C)); }, { campos: [c('comprimento', 'Comprimento (m)', 8, 1, 20, 0.5)] }),
  chao('banco-de-tumba', 'Banco de pedra com oferendas', ['banco', 'pedra', 'oferendas', 'jarros'], [4, 0.7], 0.6, p => { const C = num(p, 'comprimento', 4, 1.4, 12); return piso([C, 0.7], banco(p.seed, C)); }, { categoria: 'assentos', campos: [c('comprimento', 'Comprimento (m)', 4, 1.4, 12, 0.2)] }),
  { id: 'relevo-raspado', nome: 'Relevo raspado', categoria: 'parede', tipo: 'parede', funcoes: [...FN, 'corredor'], ...T, tags: ['relevo', 'raspado', 'gasto', 'parede', 'tumba'], pegada: [3, 0.06], campos: [c('largura', 'Largura', 3, 1, 4, 0.2)], gerar: p => { const l = num(p, 'largura', 3, 1, 4), d = raspada(p.seed, l); return parede(l, d.face, d.topo); } },
];
