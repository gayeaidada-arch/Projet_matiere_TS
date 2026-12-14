import { Component, computed, inject, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { DataService } from '../../data/data.service';

@Component({
  selector: 'app-previsions',
  templateUrl: './previsions.html',
  styleUrl: './previsions.css',
})
export class Previsions {
  protected readonly data = inject(DataService);
  protected readonly espece = signal('all');
  protected readonly res = this.data.live(() => this.data.previsions(this.espece()), toObservable(this.espece));

  protected readonly filtres = computed(() => [
    { id: 'all', label: 'Toutes les espèces' },
    ...(this.res()?.especes ?? []).map((e) => ({ id: e.code, label: e.nomCourt })),
  ]);
  protected readonly max = computed(() => Math.max(0.1, ...(this.res()?.heures ?? []).map((h) => h.attendu)));

  /** Les 3 heures les plus chargées, dans l'ordre où elles arrivent. */
  protected readonly risques = computed(() => {
    const hs = this.res()?.heures ?? [];
    const top = [...hs].filter((h) => h.attendu > 0).sort((a, b) => b.attendu - a.attendu).slice(0, 3);
    return hs.filter((h) => top.includes(h));
  });

  protected aRisque(h: { heure: number }): boolean {
    return this.risques().some((r) => r.heure === h.heure);
  }

  protected fmt(n: number): string {
    return n.toFixed(1).replace('.', ',');
  }
}
