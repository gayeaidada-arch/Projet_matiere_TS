import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Reglages } from './data/reglages';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class App {
  /** Créé dès le départ pour appliquer le thème sur toutes les pages. */
  protected readonly reglages = inject(Reglages);
}
