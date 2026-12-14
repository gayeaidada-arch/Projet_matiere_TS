import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { toObservable } from '@angular/core/rxjs-interop';
import { combineLatest } from 'rxjs';
import { DataService } from '../../data/data.service';

type Periode = '7d' | '30d';

@Component({
  selector: 'app-heatmap',
  imports: [DatePipe],
  templateUrl: './heatmap.html',
  styleUrl: './heatmap.css',
})
export class Heatmap {
  protected readonly data = inject(DataService);

  protected readonly heures = Array.from({ length: 24 }, (_, h) => h);
  protected readonly periodes: { id: Periode; label: string }[] = [
    { id: '7d', label: '7 jours' },
    { id: '30d', label: '30 jours' },
  ];
  private readonly noms = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

  protected readonly periode = signal<Periode>('7d');
  protected readonly espece = signal<string>('all');

  protected readonly res = this.data.live(
    () => this.data.heatmap(this.periode(), this.espece()),
    combineLatest([toObservable(this.periode), toObservable(this.espece)]),
  );

  protected readonly filtresEspece = computed(() => [
    { id: 'all', label: 'Toutes les espèces' },
    ...(this.res()?.especes ?? []).map((e) => ({ id: e.code, label: e.nomCourt })),
  ]);

  protected readonly max = computed(() =>
    Math.max(1, ...(this.res()?.jours ?? []).flatMap((j) => j.heures)),
  );

  /** Une seule teinte, du clair au foncé ; 0 reste neutre. */
  protected couleur(n: number): string {
    if (n === 0) return 'var(--vide)';
    const t = Math.round((n / this.max()) * 100);
    return `color-mix(in srgb, var(--heat-1) ${t}%, var(--heat-0))`;
  }

  protected texteClair(n: number): boolean {
    return n / this.max() > 0.45;
  }

  protected nomJour(iso: string): string {
    return this.noms[new Date(iso + 'T00:00:00').getDay()];
  }
}
