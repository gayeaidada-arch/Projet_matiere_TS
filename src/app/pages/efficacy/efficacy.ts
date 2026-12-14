import { Component, computed, inject } from '@angular/core';
import { DataService } from '../../data/data.service';

@Component({
  selector: 'app-efficacy',
  templateUrl: './efficacy.html',
  styleUrl: './efficacy.css',
})
export class EfficacyPage {
  protected readonly data = inject(DataService);
  protected readonly res = this.data.live(() => this.data.efficacite());
  protected readonly sp = computed(() => DataService.index(this.res()?.especes));

  /** Hauteur max des barres en px ; l'échelle s'adapte à la plus grande valeur. */
  private readonly hauteurMax = 170;
  protected readonly echelle = computed(() => {
    const max = Math.max(0.1, ...(this.res()?.resultats ?? []).flatMap((r) => [r.avant, r.apres]));
    return this.hauteurMax / max;
  });

  protected fmt(n: number): string {
    return n.toFixed(1).replace('.', ',');
  }

  protected fmtVariation(v: number): string {
    return (v < 0 ? '−' : v > 0 ? '+' : '') + Math.abs(v) + ' %';
  }
}
