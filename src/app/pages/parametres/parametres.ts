import { Component, inject } from '@angular/core';
import { Reglages, Theme } from '../../data/reglages';

@Component({
  selector: 'app-parametres',
  template: `
    <h1 class="page-title">Paramètres</h1>
    <p class="page-sub">Enregistrés automatiquement dans ce navigateur</p>
    <div class="card">
      <div class="ligne">
        <label for="nom">Nom du propriétaire</label>
        <input id="nom" class="champ-saisie" maxlength="40" [value]="r.nom()" (change)="nom($event)" />
      </div>
      <div class="ligne">
        <span id="lib-theme">Apparence</span>
        <div class="choix" role="group" aria-labelledby="lib-theme">
          @for (t of themes; track t.id) {
            <button type="button" class="chip" [class.on]="r.theme() === t.id" [attr.aria-pressed]="r.theme() === t.id"
                    (click)="r.theme.set(t.id)">{{ t.label }}</button>
          }
        </div>
      </div>
      <div class="ligne">
        <label for="alertes">Afficher une alerte à chaque nouvelle détection</label>
        <input id="alertes" type="checkbox" [checked]="r.alertes()" (change)="r.alertes.set(!r.alertes())" />
      </div>
      <div class="ligne">
        <label for="son">Ajouter un signal sonore à l’alerte</label>
        <input id="son" type="checkbox" [checked]="r.son()" [disabled]="!r.alertes()" (change)="r.son.set(!r.son())" />
      </div>
    </div>`,
  styles: `
    :host { display: block; max-width: 760px; }
    .card { margin-top: 20px; padding-block: 6px; }
    .ligne { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px 24px; padding: 16px 0; font-size: 14px; }
    .ligne + .ligne { border-top: 1px solid var(--line); }
    .choix { display: flex; gap: 6px; }
    .chip:not(.on) { background: var(--track); }
    input[type='checkbox'] { width: 22px; height: 22px; }`,
})
export class Parametres {
  protected readonly r = inject(Reglages);
  protected readonly themes: { id: Theme; label: string }[] = [
    { id: 'clair', label: 'Clair' },
    { id: 'sombre', label: 'Sombre' },
    { id: 'auto', label: 'Comme l’appareil' },
  ];

  protected nom(e: Event): void {
    const champ = e.target as HTMLInputElement;
    if (champ.value.trim()) this.r.nom.set(champ.value.trim());
    champ.value = this.r.nom();
  }
}
