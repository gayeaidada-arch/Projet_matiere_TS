import { Passage } from './passages';

/**
 * Dessine le champ à une heure donnée. La scène est une illustration : le nombre
 * d'animaux dessinés ne correspond pas à un comptage, seuls leur espèce, leurs
 * heures de passage et les cris viennent de la base.
 */
type RVB = [number, number, number];

const rvb = (h: string): RVB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RVB;
const mix = (a: RVB, b: RVB, t: number): RVB => a.map((v, i) => v + (b[i] - v) * t) as RVB;
const css = (c: RVB, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
const lisse = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
/** Pseudo-hasard stable : la scène est identique à chaque image. */
const alea = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

// heure, haut du ciel, horizon, lumière ambiante
const CIEL: [number, RVB, RVB, number][] = [
  [0, rvb('#081426'), rvb('#16304a'), 0.3],
  [5.6, rvb('#0d1d36'), rvb('#2b4560'), 0.32],
  [6.8, rvb('#3d5a80'), rvb('#f0a070'), 0.6],
  [7.8, rvb('#6fa8cf'), rvb('#f8dca8'), 0.88],
  [10, rvb('#5ba4d6'), rvb('#d9ecf0'), 1],
  [15.5, rvb('#5a9fd0'), rvb('#e6ead8'), 1],
  [17.4, rvb('#5d87ae'), rvb('#f6cd85'), 0.9],
  [18.5, rvb('#4a4a78'), rvb('#f08a4b'), 0.66],
  [19.4, rvb('#1a2444'), rvb('#7d4a5c'), 0.42],
  [20.6, rvb('#081426'), rvb('#16304a'), 0.3],
  [24, rvb('#081426'), rvb('#16304a'), 0.3],
];

const ENTREE = 150; // secondes pour arriver ou repartir
const VAGUE = 100; // durée d'affichage d'un cri, en secondes de la journée

export class Champ {
  constructor(private readonly ctx: CanvasRenderingContext2D) {}

  /** t : secondes depuis minuit ; reel : secondes d'horloge, pour les battements d'ailes. */
  dessiner(L: number, H: number, t: number, passages: Passage[], reel: number, baobab = 0.16) {
    const c = this.ctx;
    const h = (t / 3600) % 24;
    let i = CIEL.findIndex((k) => k[0] > h) - 1;
    if (i < 0) i = CIEL.length - 2;
    const [a, b] = [CIEL[i], CIEL[i + 1]];
    const f = (h - a[0]) / (b[0] - a[0]);
    const haut = mix(a[1], b[1], f);
    const horizon = mix(a[2], b[2], f);
    const jour = a[3] + (b[3] - a[3]) * f;
    const nuit = rvb('#0a1a2c');
    const teinte = (hex: string, brume = 0) => css(mix(mix(nuit, rvb(hex), jour), horizon, brume));
    const sol = H * 0.66;
    const u = Math.min(H / 420, L / 560); // unité d'échelle

    const ciel = c.createLinearGradient(0, 0, 0, sol);
    ciel.addColorStop(0, css(haut));
    ciel.addColorStop(1, css(horizon));
    c.fillStyle = ciel;
    c.fillRect(0, 0, L, H);

    if (jour < 0.6) {
      c.fillStyle = css([255, 255, 255], (0.6 - jour) * 2.2);
      for (let n = 0; n < 90; n++) {
        const r = (0.5 + alea(n + 300)) * u;
        c.fillRect(alea(n) * L, alea(n + 99) * sol * 0.85, r, r);
      }
    }
    this.astre(L, sol, h, u);

    // Collines lointaines
    for (const [k, coul, brume] of [[0, '#6d8f6a', 0.55], [1, '#4f7a4f', 0.3]] as [number, string, number][]) {
      c.fillStyle = teinte(coul, brume);
      c.beginPath();
      c.moveTo(0, sol + 4);
      for (let x = 0; x <= L + 20; x += 20) {
        const v = x / L;
        c.lineTo(x, sol - (14 + k * -6 + 12 * Math.sin(v * 5 + k * 2) + 6 * Math.sin(v * 13 + k)) * u);
      }
      c.lineTo(L, sol + 4);
      c.fill();
    }
    this.baobab(L * baobab, sol + 6 * u, u, teinte('#4a3a2c', 0.12), teinte('#3f6b3c', 0.12));

    const terre = c.createLinearGradient(0, sol, 0, H);
    terre.addColorStop(0, teinte('#a9854f'));
    terre.addColorStop(1, teinte('#6e4f30'));
    c.fillStyle = terre;
    c.fillRect(0, sol, L, H - sol);

    // Le mil, du fond vers l'avant
    const rangs = 5;
    for (let r = 0; r < rangs; r++) {
      const p = r / (rangs - 1);
      this.mil(L, sol + 10 * u + p * p * (H - sol) * 0.68, (0.5 + p * 0.62) * u, r, reel, teinte);
    }
    this.capteur(L * 0.63, sol + (H - sol) * 0.48, u, t, passages, teinte);

    const presents = passages
      .map((p, n) => ({ p, n, k: this.presence(p, t) }))
      .filter((x) => x.k > 0);
    for (const { p, n, k } of presents) {
      const part = t > p.fin;
      if (p.espece === 'rat_roussard') this.rats(L, H, u, k, part, n, reel, teinte);
      else this.oiseaux(L, sol, u, k, part, n, reel, p.espece === 'quelea', teinte);
    }
  }

  private presence(p: Passage, t: number): number {
    if (t < p.debut - ENTREE || t > p.fin + ENTREE) return 0;
    return t < p.debut ? lisse((t - p.debut + ENTREE) / ENTREE) : t > p.fin ? lisse((p.fin + ENTREE - t) / ENTREE) : 1;
  }

  private astre(L: number, sol: number, h: number, u: number) {
    const c = this.ctx;
    const soleil = (h - 6.9) / (18.8 - 6.9);
    const deJour = soleil > -0.04 && soleil < 1.04;
    const v = deJour ? soleil : (h < 12 ? h + 5.2 : h - 18.8) / 12.1;
    const x = L * (0.08 + 0.84 * v);
    const y = sol - Math.sin(Math.PI * Math.min(1, Math.max(0, v))) * sol * 0.8 + (deJour ? 0 : 10 * u);
    if (deJour) {
      const R = 90 * u;
      const halo = c.createRadialGradient(x, y, 0, x, y, R);
      halo.addColorStop(0, 'rgba(255,236,180,.75)');
      halo.addColorStop(1, 'rgba(255,220,150,0)');
      c.fillStyle = halo;
      c.fillRect(x - R, y - R, 2 * R, 2 * R);
    }
    c.fillStyle = deJour ? '#fff3cf' : '#e4ebf2';
    c.beginPath();
    c.arc(x, y, (deJour ? 19 : 13) * u, 0, 7);
    c.fill();
  }

  private baobab(x: number, y: number, u: number, bois: string, feuille: string) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.scale(u, u);
    c.fillStyle = bois;
    c.beginPath();
    c.moveTo(-24, 0);
    c.bezierCurveTo(-13, -22, -19, -52, -14, -74);
    c.lineTo(14, -74);
    c.bezierCurveTo(19, -52, 13, -22, 24, 0);
    c.fill();
    c.strokeStyle = bois;
    c.lineCap = 'round';
    for (const [x1, y1, l] of [[-56, -104, 8], [-30, -122, 8], [2, -128, 8], [32, -120, 8], [58, -102, 8]]) {
      c.lineWidth = l;
      c.beginPath();
      c.moveTo(x1 * 0.16, -66);
      c.quadraticCurveTo(x1 * 0.3, -94, x1, y1);
      c.stroke();
    }
    c.fillStyle = feuille;
    for (const [fx, fy, r] of [[-58, -108, 17], [-34, -126, 19], [0, -134, 21], [34, -125, 19], [60, -106, 17]]) {
      c.beginPath();
      c.ellipse(fx, fy, r * 1.35, r * 0.72, 0, 0, 7);
      c.fill();
    }
    c.restore();
  }

  private mil(L: number, y: number, e: number, rang: number, reel: number, teinte: (h: string, b?: number) => string) {
    const c = this.ctx;
    const brume = (4 - rang) * 0.05;
    const tige = teinte(rang % 2 ? '#4d8746' : '#5a9650', brume);
    const epi = teinte('#d0a052', brume);
    const pas = 17 * e;
    c.lineCap = 'round';
    for (let n = -1; n * pas < L + pas; n++) {
      const g = n + rang * 1000;
      const x = n * pas + alea(g) * pas * 0.7;
      const haut = (44 + alea(g + 5) * 16) * e;
      const vent = Math.sin(reel * 1.3 + x * 0.012 + rang) * 4 * e;
      c.strokeStyle = tige;
      c.lineWidth = 2.1 * e;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x, y - haut * 0.6, x + vent, y - haut);
      for (const s of [-1, 1]) {
        const b = y - haut * (s < 0 ? 0.32 : 0.52);
        c.moveTo(x, b);
        c.quadraticCurveTo(x + s * 8 * e, b - 11 * e, x + s * 15 * e + vent, b - 2 * e);
      }
      c.stroke();
      c.fillStyle = epi;
      c.beginPath();
      c.ellipse(x + vent * 1.25, y - haut - 8 * e, 3.1 * e, 10 * e, vent * 0.03, 0, 7);
      c.fill();
    }
  }

  private capteur(x: number, y: number, u: number, t: number, ps: Passage[], teinte: (h: string) => string) {
    const c = this.ctx;
    const tete = y - 138 * u;
    for (const cri of ps.flatMap((p) => p.cris)) {
      const age = (t - cri) / VAGUE;
      if (age < 0 || age > 1) continue;
      for (let k = 0; k < 4; k++) {
        const a = age * 1.6 - k * 0.16;
        if (a <= 0 || a >= 1) continue;
        c.strokeStyle = `rgba(255,214,110,${0.9 * (1 - a)})`;
        c.lineWidth = 3 * u;
        c.beginPath();
        c.arc(x, tete, 14 * u + a * 250 * u, 0, 7);
        c.stroke();
      }
    }
    c.fillStyle = teinte('#59636b');
    c.fillRect(x - 2.5 * u, tete, 5 * u, y - tete);
    c.fillStyle = teinte('#e9e4d6');
    c.beginPath();
    c.roundRect(x - 13 * u, tete - 4 * u, 26 * u, 34 * u, 4 * u);
    c.fill();
    c.fillStyle = teinte('#2c363c');
    c.beginPath();
    c.arc(x, tete + 18 * u, 8 * u, 0, 7);
    c.fill();
    // Micro avec sa bonnette, et panneau solaire
    c.beginPath();
    c.ellipse(x, tete - 14 * u, 5.5 * u, 9 * u, 0, 0, 7);
    c.fill();
    c.fillStyle = teinte('#27507a');
    c.beginPath();
    c.moveTo(x + 4 * u, tete + 50 * u);
    c.lineTo(x + 34 * u, tete + 38 * u);
    c.lineTo(x + 38 * u, tete + 52 * u);
    c.lineTo(x + 8 * u, tete + 64 * u);
    c.fill();
    c.fillStyle = '#5fe08a';
    c.beginPath();
    c.arc(x + 8.5 * u, tete + 2 * u, 1.9 * u, 0, 7);
    c.fill();
  }

  private oiseaux(L: number, sol: number, u: number, k: number, part: boolean, n: number, reel: number,
                  quelea: boolean, teinte: (h: string) => string) {
    const c = this.ctx;
    const total = quelea ? 34 : 11;
    const cx = L * (quelea ? 0.46 : 0.76) + (1 - k) * L * (part ? 0.75 : -0.75);
    const cy = sol - (46 + (1 - k) * 120) * u;
    for (let i = 0; i < total; i++) {
      const g = i + n * 61;
      const w = 0.5 + alea(g) * 0.7;
      const x = cx + (Math.sin(reel * w + g) * 80 + (alea(g + 7) - 0.5) * 230) * u * (quelea ? 1 : 0.7);
      const y = cy + (Math.cos(reel * w * 1.3 + g * 2) * 22 + (alea(g + 13) - 0.5) * 90) * u;
      const sens = k < 1 ? (part ? 1 : 1) : Math.cos(reel * w + g) >= 0 ? 1 : -1;
      const e = u * (0.75 + alea(g + 3) * 0.45);
      const aile = Math.sin(reel * 17 + g * 3);
      c.save();
      c.translate(x, y);
      c.scale(sens * e, e);
      c.fillStyle = teinte(quelea ? '#8a6a48' : '#e2b02c');
      c.beginPath();
      c.ellipse(0, 0, 7.5, 3.6, -0.12, 0, 7);
      c.arc(7, -2, 3.1, 0, 7);
      c.fill();
      c.beginPath();
      c.moveTo(-6, -0.5);
      c.lineTo(-14, -2.5);
      c.lineTo(-13, 2);
      c.fill();
      c.fillStyle = teinte(quelea ? '#5b432d' : '#a8552f');
      c.beginPath();
      c.moveTo(3, -1);
      c.quadraticCurveTo(-2, -10 * aile - 2, -7, -12 * aile);
      c.quadraticCurveTo(-5, -3 * aile, -4, 0);
      c.fill();
      c.fillStyle = teinte(quelea ? '#d8392e' : '#4b4038');
      c.beginPath();
      c.moveTo(9.4, -3.4);
      c.lineTo(13.4, -1.6);
      c.lineTo(9.4, -0.4);
      c.fill();
      c.restore();
    }
  }

  private rats(L: number, H: number, u: number, k: number, part: boolean, n: number, reel: number,
               teinte: (h: string) => string) {
    const c = this.ctx;
    for (let i = 0; i < 4; i++) {
      const g = i + n * 17;
      const w = 0.35 + alea(g) * 0.3;
      const x = L * (0.2 + i * 0.17) + Math.sin(reel * w + g) * 55 * u + (1 - k) * L * (part ? 1 : -1);
      const y = H - (10 + alea(g + 4) * 16) * u + Math.abs(Math.sin(reel * 9 + g)) * -2 * u;
      const sens = k < 1 || Math.cos(reel * w + g) >= 0 ? 1 : -1;
      c.save();
      c.translate(x, y);
      c.scale(sens * u * 1.35, u * 1.35);
      c.strokeStyle = teinte('#b08a6a');
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-11, 0);
      c.quadraticCurveTo(-21, 4, -28, -3 + Math.sin(reel * 5 + g) * 2);
      c.stroke();
      c.fillStyle = teinte('#b5713c');
      c.beginPath();
      c.ellipse(0, -2, 12, 6.4, 0, 0, 7);
      c.fill();
      c.beginPath();
      c.ellipse(11, -3, 6.4, 4.3, 0.22, 0, 7);
      c.fill();
      c.fillStyle = teinte('#d99a72');
      c.beginPath();
      c.arc(8, -7, 2.7, 0, 7);
      c.fill();
      c.fillStyle = '#17110c';
      c.beginPath();
      c.arc(13, -4, 0.95, 0, 7);
      c.fill();
      c.restore();
    }
  }
}
