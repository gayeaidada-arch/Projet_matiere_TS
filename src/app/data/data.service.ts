import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, Signal, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, of, switchMap, tap, timer } from 'rxjs';
import { DetectionsReponse, EfficaciteReponse, Espece, HeatmapReponse, JourneeReponse, Overview, PrevisionsReponse, Recommandation } from './models';

/** Intervalle de rafraîchissement automatique (ms). */
export const RAFRAICHISSEMENT_MS = 5000;

/**
 * Accès à l'API Python (api/server.py), qui lit agriguard.db.
 * Chaque page appelle `live(...)` : la requête est relancée toutes les 5 s
 * tant que la page est affichée.
 */
@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly http = inject(HttpClient);

  /** true si la dernière requête a échoué (API arrêtée). */
  readonly horsLigne = signal(false);
  readonly derniereMaj = signal<Date | null>(null);

  overview() {
    return this.http.get<Overview>('/api/overview');
  }

  detections(periode: string, espece: string) {
    return this.http.get<DetectionsReponse>('/api/detections', { params: { periode, espece } });
  }

  heatmap(periode: string, espece: string) {
    return this.http.get<HeatmapReponse>('/api/heatmap', { params: { periode, espece } });
  }

  journee(jour?: string) {
    return this.http.get<JourneeReponse>('/api/journee', { params: jour ? { jour } : {} });
  }

  previsions(espece: string) {
    return this.http.get<PrevisionsReponse>('/api/previsions', { params: { espece } });
  }

  efficacite() {
    return this.http.get<EfficaciteReponse>('/api/efficacite');
  }

  recommandations() {
    return this.http.get<{ recommandations: Recommandation[] }>('/api/recommandations');
  }

  /**
   * Interroge `requete` tout de suite puis toutes les 5 s, et expose le
   * dernier résultat dans un signal. À appeler à la création d'un composant.
   * `declencheur$` (optionnel) : chaque émission relance la requête aussitôt
   * (ex. changement de filtre) et repart pour un cycle de 5 s.
   */
  live<T>(
    requete: () => Observable<T>,
    declencheur$: Observable<unknown> = of(0),
    destroyRef = inject(DestroyRef),
  ): Signal<T | null> {
    const valeur = signal<T | null>(null);
    declencheur$
      .pipe(
        switchMap(() => timer(0, RAFRAICHISSEMENT_MS)),
        switchMap(() =>
          requete().pipe(
            tap(() => {
              this.horsLigne.set(false);
              this.derniereMaj.set(new Date());
            }),
            catchError(() => {
              this.horsLigne.set(true);
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((v) => {
        if (v !== null) valeur.set(v);
      });
    return valeur.asReadonly();
  }

  /** Dictionnaire code -> espèce, pour les couleurs et les noms. */
  static index(especes: Espece[] | undefined): Record<string, Espece> {
    return Object.fromEntries((especes ?? []).map((e) => [e.code, e]));
  }
}
