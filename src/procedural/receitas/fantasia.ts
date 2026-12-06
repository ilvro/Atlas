import { elipse, poli, ret } from '../descricao.ts';
import { mulberry32 } from '../ruido.ts';
import { mat, num, parede, piso, type Receita } from './comum.ts';

const G = { generos: ['fantasia'], kit: 'fantasia' }, PEDRA = '#6e7078', PEDRA_ESC = '#3a3c42', PALHA = '#c9ae5a';

/** O kit fantasia: taverna, quarto de estalagem, armazém, forja e capela. */
export const RECEITAS_DE_FANTASIA: Receita[] = [
  { id: 'barril.em-pe', nome: 'Barril em pé', categoria: 'decoracao', tipo: 'piso', funcoes: ['taverna', 'porao', 'forja', 'cozinha'], tags: ['barril', 'madeira', 'armazem'], pegada: [0.75, 0.75], ...G,
    gerar: () => piso([0.75, 0.75], [elipse(0, 0, 0.75, 0.75, 'madeira.escura', 0.9, { contorno: 'leve' }), elipse(0, 0, 0.6, 0.6, 'madeira.media', 0.95, { contorno: 'leve', detalhe: 2 }), elipse(0, 0, 0.66, 0.66, 'ferro', 0.92, { contorno: false, semSombra: true, detalhe: 2 }), elipse(0, 0, 0.52, 0.52, 'madeira.clara', 0.97, { contorno: false, semSombra: true, detalhe: 2 }), ...[0.2, 0.2, 0.2, 0.2].map((_, i) => ret(0, 0, 0.5, 0.018, 'madeira.escura', 0.98 + i * 0.001, { dir: (i * Math.PI) / 4, contorno: false, semSombra: true, detalhe: 3 })), elipse(0.12, -0.1, 0.07, 0.07, '#2a1a10', 1.0, { contorno: false, semSombra: true, detalhe: 3 })]) },
  { id: 'barril.deitado', nome: 'Barril deitado', categoria: 'decoracao', tipo: 'piso', funcoes: ['taverna', 'porao', 'cozinha'], tags: ['barril', 'madeira', 'armazem'], pegada: [0.9, 0.65], ...G,
    gerar: () => piso([0.9, 0.65], [ret(0, 0, 0.9, 0.65, 'madeira.media', 0.85, { raio: 0.22, contorno: 'leve' }), ...[-0.3, 0, 0.3].map(x => ret(x, 0, 0.06, 0.65, 'ferro', 0.9, { raio: 0.02, contorno: false, semSombra: true, detalhe: 2 })), ...[-0.2, -0.1, 0, 0.1, 0.2].map(y => ret(0, y, 0.84, 0.012, 'madeira.escura', 0.88, { contorno: false, semSombra: true, detalhe: 3 })), elipse(0.42, 0, 0.1, 0.4, 'madeira.clara', 0.95, { contorno: 'leve', detalhe: 3 }), elipse(0, -0.05, 0.06, 0.06, '#2a1a10', 0.92, { contorno: false, semSombra: true, detalhe: 3 })]) },
  { id: 'mesa.taverna', nome: 'Mesa de taverna rústica', categoria: 'mesas', tipo: 'piso', funcoes: ['taverna', 'cozinha'], tags: ['mesa', 'rustica', 'taverna'], pegada: [1.9, 0.9], ...G,
    campos: [{ id: 'largura', rotulo: 'Largura', tipo: 'numero', padrao: 1.9, min: 1.2, max: 3.5, passo: 0.1 }],
    gerar: p => { const w = num(p, 'largura', 1.9, 1.2, 3.5), r = mulberry32(p.seed); return piso([w, 0.9], [ret(0, 0, w, 0.9, 'madeira.escura', 0.8, { raio: 0.02 }), ...[-0.32, -0.1, 0.12, 0.34].map(y => ret(0, y, w - 0.04, 0.2, r() < 0.5 ? 'madeira.media' : 'madeira.escura', 0.82, { contorno: 'leve', detalhe: 2, dir: 0 })), ret(0, 0, 0.03, 0.9, 'ferro', 0.84, { contorno: false, semSombra: true, detalhe: 3 }), elipse(-w * 0.3, 0.1, 0.16, 0.16, 'ferro', 0.9, { contorno: 'leve', detalhe: 3 }), elipse(w * 0.2, -0.15, 0.1, 0.1, '#c49a4a', 0.9, { contorno: 'leve', detalhe: 3 })]); } },
  { id: 'banco.longo', nome: 'Banco longo', categoria: 'assentos', tipo: 'piso', funcoes: ['taverna', 'cozinha', 'capela'], tags: ['assento', 'banco', 'madeira', 'rustico'], pegada: [1.9, 0.38], ...G,
    campos: [{ id: 'largura', rotulo: 'Largura', tipo: 'numero', padrao: 1.9, min: 0.8, max: 4, passo: 0.1 }],
    gerar: p => { const w = num(p, 'largura', 1.9, 0.8, 4); return piso([w, 0.38], [ret(0, 0, w, 0.38, 'madeira.escura', 0.45, { raio: 0.02 }), ret(0, 0, w - 0.06, 0.3, 'madeira.media', 0.48, { contorno: 'leve', detalhe: 2 }), ...[-1, 1].map(s => ret(s * (w / 2 - 0.12), 0, 0.06, 0.34, 'madeira.escura', 0.3, { contorno: false, semSombra: true, detalhe: 3 }))]); } },
  { id: 'lareira.pedra', nome: 'Lareira de pedra com caldeirão', categoria: 'lareira-e-luz', tipo: 'piso', funcoes: ['taverna', 'cozinha', 'sala', 'forja'], tags: ['lareira', 'pedra', 'caldeirao', 'fogo'], pegada: [2.0, 0.8], ...G,
    gerar: p => { const r = mulberry32(p.seed); return piso([2.0, 0.8], [ret(0, 0, 2.0, 0.8, PEDRA, 1.1, { raio: 0.03 }), ...Array.from({ length: 12 }, (_, i) => ret(-0.92 + i * 0.167, -0.3 + (i % 2) * 0.03, 0.15, 0.18, r() < 0.5 ? PEDRA_ESC : '#80828a', 1.12, { raio: 0.03, contorno: 'leve', detalhe: 3 })), ret(0, 0.02, 1.4, 0.5, '#0e0a09', 0.8, { contorno: 'leve' }), elipse(-0.2, 0.06, 0.3, 0.12, '#5a3a22', 0.85, { contorno: 'leve', detalhe: 2 }), elipse(0.2, 0.08, 0.3, 0.12, '#6a4428', 0.86, { contorno: 'leve', detalhe: 2 }), ...Array.from({ length: 7 }, (_, i) => elipse(-0.3 + i * 0.1 + r() * 0.03, 0.05 + r() * 0.06, 0.08, 0.05, i % 2 ? '#ff7a2a' : '#ffc24a', 0.9, { contorno: false, semSombra: true, detalhe: 3 })), elipse(0, 0.02, 0.42, 0.42, 'ferro', 1.0, { contorno: 'leve' }), elipse(0, 0.02, 0.32, 0.32, '#4a2a14', 1.02, { contorno: false, semSombra: true, detalhe: 3 }), ret(0, -0.18, 0.5, 0.03, 'ferro', 1.05, { contorno: false, semSombra: true, detalhe: 3 }), ret(0.62, 0.0, 0.14, 0.44, '#8a5a30', 0.9, { contorno: 'leve', detalhe: 3 })]); } },
  { id: 'catre', nome: 'Catre de palha', categoria: 'camas', tipo: 'piso', funcoes: ['quarto', 'taverna', 'hospital'], tags: ['cama', 'catre', 'palha', 'dormir'], pegada: [0.9, 1.9], ...G,
    campos: [{ id: 'cobertor', rotulo: 'Coberta', tipo: 'material', padrao: 'tecido.verde', uso: 'objeto' }],
    gerar: p => { const r = mulberry32(p.seed); return piso([0.9, 1.9], [ret(0, 0, 0.9, 1.9, 'madeira.escura', 0.3, { raio: 0.03 }), ret(0, 0, 0.78, 1.78, PALHA, 0.4, { contorno: 'leve', detalhe: 2 }), ...Array.from({ length: 14 }, () => ret((r() - 0.5) * 0.7, (r() - 0.5) * 1.7, 0.22, 0.012, '#e0c878', 0.42, { dir: r() * Math.PI, contorno: false, semSombra: true, detalhe: 3 })), ret(0, 0.4, 0.74, 1.0, mat(p, 'cobertor', 'tecido.verde'), 0.55, { raio: 0.05, contorno: 'leve', detalhe: 2 }), ret(0, -0.72, 0.5, 0.3, '#d8c9a4', 0.6, { raio: 0.1, contorno: 'leve' })]); } },
  { id: 'bau', nome: 'Baú', categoria: 'armazenamento', tipo: 'piso', funcoes: ['quarto', 'taverna', 'porao', 'capela'], tags: ['bau', 'tesouro', 'madeira'], pegada: [0.9, 0.55], ...G,
    campos: [{ id: 'aberto', rotulo: 'Aberto (0 não, 1 sim)', tipo: 'numero', padrao: 0, min: 0, max: 1, passo: 1 }],
    gerar: p => {
      const aberto = Math.round(num(p, 'aberto', 0, 0, 1)) === 1;
      if (!aberto) {
        return piso([0.9, 0.55], [ret(0, 0, 0.9, 0.55, 'madeira.escura', 0.6, { raio: 0.05 }), ret(0, 0, 0.82, 0.47, 'madeira.media', 0.65, { contorno: 'leve', detalhe: 2 }), ...[-0.3, 0.3].map(x => ret(x, 0, 0.07, 0.55, 'ferro', 0.7, { contorno: false, semSombra: true, detalhe: 2 })), ret(0, 0, 0.1, 0.14, 'latao', 0.75, { raio: 0.02, contorno: 'leve', detalhe: 3 })]);
      }
      return piso([0.9, 0.95], [
        // Tampa tombada para trás (−y) com forro escuro e cintas de ferro
        ret(0, -0.44, 0.88, 0.34, 'madeira.escura', 0.9, { raio: 0.04, detalhe: 1 }),
        ret(0, -0.44, 0.78, 0.26, '#23160d', 0.92, { contorno: 'leve', detalhe: 1 }),
        ...[-0.3, 0.3].map(x => ret(x, -0.44, 0.06, 0.32, 'ferro', 0.94, { contorno: false, semSombra: true, detalhe: 2 })),
        // Caixa aberta com interior escuro e bordas de madeira
        ret(0, 0, 0.9, 0.55, 'madeira.escura', 0.6, { raio: 0.05 }),
        ret(0, 0, 0.82, 0.47, 'madeira.media', 0.64, { contorno: 'leve', detalhe: 2 }),
        ret(0, 0, 0.72, 0.37, '#1a1009', 0.68, { contorno: 'leve', detalhe: 1 }),
        ret(0, 0.02, 0.66, 0.3, '#2b1b10', 0.69, { contorno: false, semSombra: true, detalhe: 2 }),
        ...[-0.3, 0.3].flatMap(x => [
          ret(x, -0.23, 0.07, 0.09, 'ferro', 0.72, { contorno: false, semSombra: true, detalhe: 2 }),
          ret(x, 0.23, 0.07, 0.09, 'ferro', 0.72, { contorno: false, semSombra: true, detalhe: 2 }),
        ]),
        ret(0, 0.24, 0.1, 0.08, 'latao', 0.75, { raio: 0.02, contorno: 'leve', detalhe: 3 }),
      ]);
    } },
  { id: 'prateleira.pocoes', nome: 'Prateleira de poções', categoria: 'armazenamento', tipo: 'piso', funcoes: ['forja', 'cozinha', 'biblioteca', 'quarto'], tags: ['pocoes', 'frascos', 'prateleira', 'alquimia'], pegada: [1.5, 0.4], ...G,
    campos: [{ id: 'largura', rotulo: 'Largura', tipo: 'numero', padrao: 1.5, min: 0.8, max: 3, passo: 0.1 }],
    gerar: p => { const w = num(p, 'largura', 1.5, 0.8, 3), r = mulberry32(p.seed), cores = ['#c0392b', '#2e86c1', '#27ae60', '#8e44ad', '#f1c40f', '#16a085']; return piso([w, 0.4], [ret(0, 0, w, 0.4, 'madeira.escura', 1.8, { raio: 0.02 }), ret(0, 0.02, w - 0.06, 0.32, 'madeira.media', 1.82, { contorno: 'leve', detalhe: 2 }), ...Array.from({ length: Math.round(w / 0.16) }, (_, i) => elipse(-w / 2 + 0.12 + i * 0.16, (r() - 0.5) * 0.12, 0.11 + r() * 0.04, 0.11 + r() * 0.04, cores[Math.floor(r() * cores.length)]!, 1.9 + r() * 0.05, { contorno: 'leve', detalhe: 3 }))]); } },
  { id: 'bigorna', nome: 'Bigorna', categoria: 'decoracao', tipo: 'piso', funcoes: ['forja'], tags: ['bigorna', 'ferreiro', 'ferro'], pegada: [0.9, 0.5], ...G,
    gerar: () => piso([0.9, 0.5], [ret(0, 0, 0.5, 0.5, 'madeira.escura', 0.4, { raio: 0.04 }), poli([-0.42, -0.1, 0.2, -0.13, 0.28, -0.02, 0.2, 0.1, -0.42, 0.13], 'ferro', 0.9, { contorno: 'leve' }), poli([0.2, -0.13, 0.44, -0.04, 0.2, 0.1], '#4a4d56', 0.92, { contorno: 'leve', detalhe: 2 }), ret(-0.1, 0, 0.4, 0.05, '#6a6d77', 0.95, { contorno: false, semSombra: true, detalhe: 3 })]) },
  { id: 'altar', nome: 'Altar', categoria: 'mesas', tipo: 'piso', funcoes: ['capela'], tags: ['altar', 'igreja', 'pedra', 'sagrado'], pegada: [1.8, 0.8], ...G,
    gerar: () => piso([1.8, 0.8], [ret(0, 0, 1.8, 0.8, PEDRA, 0.9, { raio: 0.02 }), ret(0, 0, 1.64, 0.64, '#e8e2d2', 0.95, { contorno: 'leve', detalhe: 2 }), ret(0, 0, 0.5, 0.64, '#7a1f24', 0.97, { contorno: 'leve', detalhe: 3 }), ...[-0.62, 0.62].map(x => elipse(x, -0.1, 0.12, 0.12, 'latao', 1.3, { contorno: 'leve', detalhe: 2 })), ...[-0.62, 0.62].map(x => elipse(x, -0.1, 0.05, 0.05, '#ffe9a8', 1.35, { contorno: false, semSombra: true, detalhe: 3 })), ret(0, -0.12, 0.05, 0.28, 'latao', 1.2, { contorno: 'leve', detalhe: 3 }), ret(0, -0.12, 0.2, 0.05, 'latao', 1.21, { contorno: 'leve', detalhe: 3 })]) },
  { id: 'banco.igreja', nome: 'Banco de igreja', categoria: 'assentos', tipo: 'piso', funcoes: ['capela'], tags: ['assento', 'igreja', 'banco', 'madeira'], pegada: [2.0, 0.7], ...G,
    campos: [{ id: 'largura', rotulo: 'Largura', tipo: 'numero', padrao: 2, min: 1, max: 4, passo: 0.1 }],
    gerar: p => { const w = num(p, 'largura', 2, 1, 4); return piso([w, 0.7], [ret(0, 0, w, 0.7, 'madeira.escura', 0.5, { raio: 0.02 }), ret(0, 0.12, w - 0.06, 0.34, 'madeira.media', 0.55, { contorno: 'leve', detalhe: 2 }), ret(0, -0.26, w, 0.14, 'madeira.escura', 0.95, { raio: 0.02 }), ret(0, -0.26, w - 0.1, 0.06, 'madeira.media', 0.97, { contorno: false, semSombra: true, detalhe: 3 }), ...[-1, 1].map(s => ret(s * (w / 2 - 0.05), 0, 0.1, 0.7, 'madeira.escura', 0.9, { raio: 0.02, contorno: 'leve', detalhe: 2 }))]); } },
  { id: 'tapecaria', nome: 'Tapeçaria', categoria: 'parede', tipo: 'parede', funcoes: ['taverna', 'sala', 'quarto', 'capela', 'corredor'], tags: ['tapecaria', 'parede', 'brasao'], pegada: [1.4, 0.05], ...G,
    campos: [{ id: 'largura', rotulo: 'Largura', tipo: 'numero', padrao: 1.4, min: 0.6, max: 3, passo: 0.1 }],
    gerar: p => { const l = num(p, 'largura', 1.4, 0.6, 3); return parede(l, [ret(0, 1.62, l, 1.2, '#7a1f24', 0.03, { raio: 0.02 }), ret(0, 1.62, l - 0.14, 1.06, '#a8322e', 0.04, { contorno: 'leve', detalhe: 2 }), ret(0, 1.62, 0.3, 0.7, '#d9a75e', 0.05, { contorno: 'leve', detalhe: 3 }), ret(0, 1.62, 0.12, 0.45, '#7a1f24', 0.06, { contorno: false, semSombra: true, detalhe: 3 }), ret(0, 2.26, l, 0.05, 'madeira.escura', 0.05, { contorno: false, semSombra: true })], [ret(0, 0.03, l, 0.05, 'madeira.escura', 1.6)]); } },
];
