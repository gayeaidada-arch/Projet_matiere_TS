/** Analyse spectrale écrite pour le projet : FFT radix-2, fenêtres et spectrogramme. */
export type Fenetre = 'hann' | 'hamming' | 'blackman' | 'rectangulaire';

export function fenetre(type: Fenetre, N: number): Float64Array {
  const w = new Float64Array(N);
  for (let n = 0; n < N; n++) {
    const a = (2 * Math.PI * n) / N;
    w[n] =
      type === 'hann' ? 0.5 - 0.5 * Math.cos(a)
      : type === 'hamming' ? 0.54 - 0.46 * Math.cos(a)
      : type === 'blackman' ? 0.42 - 0.5 * Math.cos(a) + 0.08 * Math.cos(2 * a)
      : 1;
  }
  return w;
}

/** FFT de Cooley-Tukey en place ; la taille doit être une puissance de 2. */
export function fft(re: Float64Array, im: Float64Array): void {
  const N = re.length;
  if (N < 2 || N & (N - 1)) throw new Error('La taille de la FFT doit être une puissance de 2');
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let taille = 2; taille <= N; taille <<= 1) {
    const demi = taille >> 1;
    const pas = (-2 * Math.PI) / taille;
    for (let k = 0; k < demi; k++) {
      const c = Math.cos(pas * k);
      const s = Math.sin(pas * k);
      for (let i = k; i < N; i += taille) {
        const j = i + demi;
        const xr = re[j] * c - im[j] * s;
        const xi = re[j] * s + im[j] * c;
        re[j] = re[i] - xr;
        im[j] = im[i] - xi;
        re[i] += xr;
        im[i] += xi;
      }
    }
  }
}

export interface Spectrogramme {
  N: number;
  fe: number;
  pas: number; // échantillons entre deux trames
  trames: number;
  bandes: number; // N/2 + 1
  puissance: Float32Array; // trames × bandes
  moyenne: Float64Array; // puissance moyenne par bande
  max: number;
}

export function spectrogramme(x: Float32Array, fe: number, N: number, type: Fenetre, recouvrement: number): Spectrogramme {
  const pas = Math.max(1, Math.round(N * (1 - recouvrement)));
  const trames = Math.max(1, Math.floor((x.length - N) / pas) + 1);
  const bandes = N / 2 + 1;
  const w = fenetre(type, N);
  const gain = w.reduce((s, v) => s + v * v, 0);
  const puissance = new Float32Array(trames * bandes);
  const moyenne = new Float64Array(bandes);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  let max = 0;
  for (let t = 0; t < trames; t++) {
    for (let n = 0; n < N; n++) re[n] = (x[t * pas + n] ?? 0) * w[n];
    im.fill(0);
    fft(re, im);
    for (let k = 0; k < bandes; k++) {
      const p = (re[k] * re[k] + im[k] * im[k]) / gain;
      puissance[t * bandes + k] = p;
      moyenne[k] += p / trames;
      if (p > max) max = p;
    }
  }
  return { N, fe, pas, trames, bandes, puissance, moyenne, max };
}

export interface Mesures {
  pic: number; // fréquence la plus énergique (Hz)
  centroide: number; // barycentre du spectre (Hz)
  bas: number; // bornes contenant 90 % de l'énergie (Hz)
  haut: number;
}

/** Mesures sur le spectre moyen, limitées à la bande [fMin, fMax]. */
export function mesurer(s: Spectrogramme, fMin: number, fMax: number): Mesures | null {
  const df = s.fe / s.N;
  const k0 = Math.max(1, Math.ceil(fMin / df));
  const k1 = Math.min(s.bandes - 1, Math.floor(fMax / df));
  let total = 0;
  let pondere = 0;
  let pic = k0;
  for (let k = k0; k <= k1; k++) {
    total += s.moyenne[k];
    pondere += k * s.moyenne[k];
    if (s.moyenne[k] > s.moyenne[pic]) pic = k;
  }
  if (!total) return null;
  let cumul = 0;
  let bas = k0;
  let haut = k1;
  for (let k = k0; k <= k1; k++) {
    const avant = cumul;
    cumul += s.moyenne[k] / total;
    if (avant < 0.05 && cumul >= 0.05) bas = k;
    if (avant < 0.95 && cumul >= 0.95) haut = k;
  }
  return { pic: pic * df, centroide: (pondere / total) * df, bas: bas * df, haut: haut * df };
}
