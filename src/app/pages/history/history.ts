import { Component, computed, inject, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { combineLatest } from 'rxjs';
import { DataService } from '../../data/data.service';

type Periode = 'today' | '7d' | '30d';

@Component({
  selector: 'app-history',
  templateUrl: './history.html',
  styleUrl: './history.css',
})
export class History {
  protected readonly data = inject(DataService);

  protected readonly periodes: { id: Periode; label: string }[] = [
    { id: 'today', label: 'Aujourd’hui' },
    { id: '7d', label: '7 jours' },
    { id: '30d', label: '30 jours' },
  ];

  protected readonly periode = signal<Periode>('today');
  protected readonly espece = signal<string>('all');

  // Relancée toutes les 5 s, et tout de suite quand un filtre change.
  protected readonly res = this.data.live(
    () => this.data.detections(this.periode(), this.espece()),
    combineLatest([toObservable(this.periode), toObservable(this.espece)]),
  );

  protected readonly sp = computed(() => DataService.index(this.res()?.especes));
  protected readonly lignes = computed(() => this.res()?.lignes ?? []);

  protected readonly filtresEspece = computed(() => [
    { id: 'all', label: 'Toutes les espèces' },
    ...(this.res()?.especes ?? []).map((e) => ({ id: e.code, label: e.nomCourt })),
  ]);

  /** Fichier CSV lisible par Excel en français (point-virgule, virgule décimale, BOM). */
  protected exporter(): void {
    const lignes = this.lignes().map((d) => [
      d.date, d.heure, this.sp()[d.espece]?.nom ?? d.espece, d.confiance,
      d.duree?.toFixed(1).replace('.', ',') ?? '', d.cri ? 'Oui' : 'Non',
    ]);
    const csv = [['Date', 'Heure', 'Espèce', 'Confiance (%)', 'Durée (s)', 'Cri émis'], ...lignes]
      .map((l) => l.join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `agriguard-${this.periode()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  protected fmtDuree(s: number | null): string {
    return s == null ? '—' : s.toFixed(1).replace('.', ',') + ' s';
  }
}
