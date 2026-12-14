import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';

export type Theme = 'auto' | 'clair' | 'sombre';
const CLE = 'agriguard.reglages';

/** Préférences gardées dans ce navigateur. */
@Injectable({ providedIn: 'root' })
export class Reglages {
  private readonly racine = inject(DOCUMENT).documentElement;
  private readonly systeme = matchMedia('(prefers-color-scheme: dark)');
  private readonly systemeSombre = signal(this.systeme.matches);

  readonly nom = signal('Pathé Fall');
  readonly theme = signal<Theme>('clair');
  readonly alertes = signal(true);
  readonly son = signal(false);

  readonly prenom = computed(() => this.nom().trim().split(/\s+/)[0]);
  readonly sombre = computed(
    () => this.theme() === 'sombre' || (this.theme() === 'auto' && this.systemeSombre()),
  );

  constructor() {
    try {
      const r = JSON.parse(localStorage.getItem(CLE) ?? '{}');
      if (typeof r.nom === 'string' && r.nom.trim()) this.nom.set(r.nom);
      if (['auto', 'clair', 'sombre'].includes(r.theme)) this.theme.set(r.theme);
      if (typeof r.alertes === 'boolean') this.alertes.set(r.alertes);
      if (typeof r.son === 'boolean') this.son.set(r.son);
    } catch {
      // réglages illisibles ou stockage bloqué : on garde les valeurs par défaut
    }
    this.systeme.addEventListener('change', (e) => this.systemeSombre.set(e.matches));
    effect(() => {
      this.racine.dataset['theme'] = this.sombre() ? 'dark' : 'light';
      const r = { nom: this.nom(), theme: this.theme(), alertes: this.alertes(), son: this.son() };
      try {
        localStorage.setItem(CLE, JSON.stringify(r));
      } catch {
        // stockage bloqué : les réglages durent le temps de la visite
      }
    });
  }
}
