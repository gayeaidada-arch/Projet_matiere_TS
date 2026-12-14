import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Fenetre, mesurer, spectrogramme } from '../../signal/fft';

const FE = 48000;
const DUREE_MAX = 30;

interface Son {
  nom: string;
  x: Float32Array;
  tampon: AudioBuffer;
}

@Component({
  selector: 'app-labo',
  templateUrl: './labo.html',
  styleUrl: './labo.css',
})
export class Labo {
  protected readonly sources = [
    { id: 'shikra', label: 'Épervier shikra', url: 'sons/shikra.mp3' },
    { id: 'effraie', label: 'Chouette effraie', url: 'sons/effraie.wav' },
  ];
  protected readonly tailles = [256, 512, 1024, 2048, 4096];
  protected readonly fenetres: Fenetre[] = ['hann', 'hamming', 'blackman', 'rectangulaire'];
  protected readonly recouvrements = [0, 0.5, 0.75];
  protected readonly dureeMax = DUREE_MAX;

  protected readonly source = signal('shikra');
  protected readonly son = signal<Son | null>(null);
  protected readonly message = signal('Chargement du son…');
  protected readonly enregistre = signal(false);
  protected readonly joue = signal(false);
  protected readonly position = signal(0);

  protected readonly N = signal(1024);
  protected readonly type = signal<Fenetre>('hann');
  protected readonly recouvrement = signal(0.5);
  protected readonly fMin = signal(0);
  protected readonly fMax = signal(16000);

  protected readonly spectre = computed(() => {
    const s = this.son();
    return s && spectrogramme(s.x, FE, this.N(), this.type(), this.recouvrement());
  });
  protected readonly mesures = computed(() => {
    const s = this.spectre();
    return s && mesurer(s, this.fMin(), this.fMax());
  });
  protected readonly duree = computed(() => (this.son()?.x.length ?? 0) / FE);

  private readonly ondes = viewChild<ElementRef<HTMLCanvasElement>>('ondes');
  private readonly image = viewChild<ElementRef<HTMLCanvasElement>>('image');
  private readonly moyen = viewChild<ElementRef<HTMLCanvasElement>>('moyen');

  private ctx?: AudioContext;
  private lecteur?: AudioBufferSourceNode;
  private micro?: MediaRecorder;
  private flux?: MediaStream;
  private anim = 0;
  /** Numéro de la dernière demande : un chargement dépassé est ignoré. */
  private demande = 0;

  constructor() {
    void this.charger(this.sources[0]);
    effect(() => this.dessinerOndes());
    effect(() => this.dessinerSpectrogramme());
    effect(() => this.dessinerMoyen());
    inject(DestroyRef).onDestroy(() => {
      this.demande++;
      this.arreter();
      this.couperMicro();
      void this.ctx?.close();
    });
  }

  protected async charger(s: { id: string; label: string; url: string }): Promise<void> {
    const n = this.debuter(s.id);
    try {
      const r = await fetch(s.url);
      if (!r.ok) throw new Error(String(r.status));
      await this.decoder(await r.arrayBuffer(), s.label, n);
    } catch {
      if (n === this.demande) this.message.set('Ce son n’a pas pu être chargé.');
    }
  }

  protected async fichier(e: Event): Promise<void> {
    const champ = e.target as HTMLInputElement;
    const f = champ.files?.[0];
    if (!f) return;
    const n = this.debuter('fichier');
    try {
      const octets = await f.arrayBuffer();
      champ.value = '';
      await this.decoder(octets, f.name, n);
    } catch {
      if (n === this.demande) {
        this.message.set('Ce fichier n’est pas un son lisible par le navigateur. Essayez un WAV ou un MP3.');
      }
    }
  }

  /** Balayage 500 Hz → 10 kHz : on connaît la réponse, ce qui permet de vérifier l'analyse. */
  protected chirp(): void {
    this.debuter('chirp');
    const T = 4;
    const x = Float32Array.from({ length: T * FE }, (_, i) => {
      const t = i / FE;
      return 0.5 * Math.sin(2 * Math.PI * (500 * t + ((10000 - 500) / (2 * T)) * t * t));
    });
    this.installer(x, 'Balayage de 500 Hz à 10 kHz');
  }

  protected async microphone(): Promise<void> {
    if (this.enregistre()) {
      this.micro?.stop();
      return;
    }
    const n = this.debuter('micro');
    this.message.set('Autorisez le micro dans votre navigateur…');
    try {
      const flux = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      if (n !== this.demande) {
        flux.getTracks().forEach((p) => p.stop());
        return;
      }
      this.flux = flux;
      const morceaux: Blob[] = [];
      const m = new MediaRecorder(flux);
      this.micro = m;
      m.ondataavailable = (ev) => morceaux.push(ev.data);
      m.onstop = async () => {
        if (n !== this.demande) return;
        this.couperMicro();
        this.message.set('Analyse en cours…');
        try {
          await this.decoder(await new Blob(morceaux).arrayBuffer(), 'Enregistrement au micro', n);
        } catch {
          if (n === this.demande) this.message.set('L’enregistrement est vide ou illisible. Réessayez.');
        }
      };
      m.start();
      this.enregistre.set(true);
      this.message.set('Enregistrement en cours, 10 secondes au maximum…');
      setTimeout(() => m.state === 'recording' && m.stop(), 10000);
    } catch {
      if (n === this.demande) {
        this.couperMicro();
        this.message.set('Le micro n’est pas accessible. Vérifiez l’autorisation du navigateur.');
      }
    }
  }

  protected async lire(): Promise<void> {
    if (this.joue()) return this.arreter();
    const s = this.son();
    if (!s) return;
    const n = this.demande;
    const ctx = this.contexte();
    await ctx.resume();
    if (n !== this.demande || this.lecteur) return;
    const src = ctx.createBufferSource();
    src.buffer = s.tampon;
    // Deux filtres en cascade de chaque côté : pente de 24 dB par octave
    let noeud: AudioNode = src;
    const ajouter = (type: BiquadFilterType, f: number) => {
      for (let i = 0; i < 2; i++) {
        const b = ctx.createBiquadFilter();
        b.type = type;
        b.frequency.value = f;
        noeud = noeud.connect(b);
      }
    };
    if (this.fMin() > 0) ajouter('highpass', this.fMin());
    if (this.fMax() < 16000) ajouter('lowpass', this.fMax());
    noeud.connect(ctx.destination);
    const debut = ctx.currentTime;
    src.onended = () => {
      if (this.lecteur === src) this.arreter();
    };
    src.start();
    this.lecteur = src;
    this.joue.set(true);
    const suivre = () => {
      this.position.set(Math.min(1, (ctx.currentTime - debut) / this.duree()));
      this.anim = requestAnimationFrame(suivre);
    };
    suivre();
  }

  /** Dans cet enregistrement, un bruit de fond continu vers 10 kHz domine le cri. */
  protected isolerChouette(): void {
    this.arreter();
    this.fMin.set(1200);
    this.fMax.set(3000);
  }

  protected toutEntendre(): void {
    this.arreter();
    this.fMin.set(0);
    this.fMax.set(16000);
  }

  protected reglerBande(e: Event, borne: 'min' | 'max'): void {
    const champ = e.target as HTMLInputElement;
    const v = Number(champ.value);
    if (borne === 'min') this.fMin.set(Math.min(v, this.fMax() - 500));
    else this.fMax.set(Math.max(v, this.fMin() + 500));
    champ.value = String(borne === 'min' ? this.fMin() : this.fMax());
    this.arreter();
  }

  protected hz(f: number): string {
    return f >= 1000 ? this.nombre(f / 1000, 2) + ' kHz' : Math.round(f) + ' Hz';
  }

  protected nombre(v: number, d = 1): string {
    return v.toFixed(d).replace('.', ',');
  }

  private contexte(): AudioContext {
    return (this.ctx ??= new AudioContext({ sampleRate: FE }));
  }

  private debuter(id: string): number {
    this.arreter();
    this.couperMicro();
    this.source.set(id);
    this.son.set(null);
    this.message.set('Chargement du son…');
    return ++this.demande;
  }

  private couperMicro(): void {
    this.enregistre.set(false);
    this.flux?.getTracks().forEach((p) => p.stop());
    this.flux = undefined;
  }

  private async decoder(octets: ArrayBuffer, nom: string, n: number): Promise<void> {
    const b = await this.contexte().decodeAudioData(octets);
    if (n !== this.demande) return;
    const long = Math.min(b.length, DUREE_MAX * FE);
    const x = new Float32Array(long);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const canal = b.getChannelData(c);
      for (let i = 0; i < long; i++) x[i] += canal[i] / b.numberOfChannels;
    }
    this.installer(x, nom);
  }

  private installer(x: Float32Array, nom: string): void {
    const tampon = this.contexte().createBuffer(1, x.length, FE);
    tampon.getChannelData(0).set(x);
    this.position.set(0);
    this.son.set({ nom, x, tampon });
  }

  private arreter(): void {
    cancelAnimationFrame(this.anim);
    this.lecteur?.stop();
    this.lecteur = undefined;
    this.joue.set(false);
    this.position.set(0);
  }

  private dessinerOndes(): void {
    const el = this.ondes()?.nativeElement;
    const x = this.son()?.x;
    if (!el || !x) return;
    const L = (el.width = 1200);
    const H = (el.height = 120);
    const c = el.getContext('2d')!;
    let max = 1e-6;
    for (const v of x) max = Math.max(max, Math.abs(v));
    c.fillStyle = '#7cc596';
    for (let i = 0; i < L; i++) {
      let bas = 0;
      let haut = 0;
      for (let k = Math.floor((i * x.length) / L); k < ((i + 1) * x.length) / L; k++) {
        bas = Math.min(bas, x[k]);
        haut = Math.max(haut, x[k]);
      }
      c.fillRect(i, H / 2 - (haut / max) * 56, 1, Math.max(1, ((haut - bas) / max) * 56));
    }
  }

  /** Échelle : de 70 dB sous le maximum (sombre) jusqu'au maximum (jaune clair). */
  private dessinerSpectrogramme(): void {
    const el = this.image()?.nativeElement;
    const s = this.spectre();
    if (!el || !s) return;
    const haut = Math.min(s.bandes, Math.round((16000 / s.fe) * s.N) + 1);
    const L = Math.min(s.trames, 2400);
    el.width = L;
    el.height = haut;
    const c = el.getContext('2d')!;
    const img = c.createImageData(L, haut);
    const etapes = [[7, 24, 17], [18, 74, 52], [52, 140, 84], [224, 178, 60], [255, 247, 205]];
    for (let x = 0; x < L; x++) {
      const t0 = Math.floor((x * s.trames) / L);
      const t1 = Math.max(t0 + 1, Math.floor(((x + 1) * s.trames) / L));
      for (let k = 0; k < haut; k++) {
        let p = 0;
        for (let t = t0; t < t1; t++) p = Math.max(p, s.puissance[t * s.bandes + k]);
        const v = p > 0 && s.max > 0 ? Math.max(0, 1 + (10 * Math.log10(p / s.max)) / 70) : 0;
        const i = Math.min(3, Math.floor(v * 4));
        const f = v * 4 - i;
        const o = ((haut - 1 - k) * L + x) * 4;
        for (let j = 0; j < 3; j++) img.data[o + j] = etapes[i][j] + (etapes[i + 1][j] - etapes[i][j]) * f;
        img.data[o + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
  }

  /** Spectre moyen en dB, tourné pour partager l'axe des fréquences du spectrogramme. */
  private dessinerMoyen(): void {
    const el = this.moyen()?.nativeElement;
    const s = this.spectre();
    if (!el || !s) return;
    const L = (el.width = 200);
    const H = (el.height = 640);
    const c = el.getContext('2d')!;
    let max = 0;
    for (const p of s.moyenne.subarray(1)) max = Math.max(max, p);
    if (!max) return;
    c.fillStyle = '#2f8a57';
    c.beginPath();
    c.moveTo(0, H);
    const fin = Math.min(s.bandes - 1, (16000 / s.fe) * s.N);
    for (let k = 1; k <= fin; k++) {
      const v = Math.max(0, 1 + (10 * Math.log10(s.moyenne[k] / max + 1e-12)) / 60);
      c.lineTo(v * L, H - (k / fin) * H);
    }
    c.lineTo(0, 0);
    c.fill();
  }
}
