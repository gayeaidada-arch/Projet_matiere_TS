import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DataService } from '../data/data.service';
import { Reglages } from '../data/reglages';

interface Alerte {
  nom: string;
  couleur: string;
  heure: string;
  confiance: number;
  cri: boolean;
}

@Component({
  selector: 'app-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './layout.html',
  styleUrl: './layout.css',
})
export class Layout {
  private readonly data = inject(DataService);
  protected readonly reglages = inject(Reglages);
  protected readonly alerte = signal<Alerte | null>(null);

  protected readonly nav = [
    { path: '/vue-ensemble', label: 'Vue d’ensemble' },
    { path: '/journee', label: 'Rejouer la journée' },
    { path: '/previsions', label: 'Prévisions' },
    { path: '/historique', label: 'Historique' },
    { path: '/heatmap', label: 'Heatmap' },
    { path: '/efficacite', label: 'Efficacité' },
    { path: '/laboratoire', label: 'Laboratoire' },
    { path: '/recommandations', label: 'Recommandations' },
  ];

  private readonly apercu = this.data.live(() => this.data.overview());
  private dernier: string | null = null;
  private minuteur?: ReturnType<typeof setTimeout>;
  private audio?: AudioContext;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.minuteur);
      void this.audio?.close();
    });
    effect(() => {
      const o = this.apercu();
      if (!o) return;
      const d = o.dernieres[0];
      const cle = d ? `${o.jour}/${d.id}` : '';
      const nouveau = this.dernier !== null && cle !== this.dernier && !!d;
      this.dernier = cle;
      if (!nouveau || !this.reglages.alertes()) return;
      const e = DataService.index(o.especes)[d.espece];
      this.alerte.set({ nom: e.nomCourt, couleur: e.couleur, heure: d.heure, confiance: d.confiance, cri: d.cri });
      clearTimeout(this.minuteur);
      this.minuteur = setTimeout(() => this.alerte.set(null), 6000);
      if (this.reglages.son()) this.bip();
    });
  }

  private bip(): void {
    const ctx = (this.audio ??= new AudioContext());
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    osc.frequency.value = 880;
    vol.gain.setValueAtTime(0.15, ctx.currentTime);
    vol.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(vol).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  }
}
