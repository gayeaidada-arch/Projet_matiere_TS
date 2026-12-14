import { Component, inject } from '@angular/core';
import { DataService } from '../../data/data.service';
import { Priorite } from '../../data/models';

@Component({
  selector: 'app-recommendations',
  templateUrl: './recommendations.html',
  styleUrl: './recommendations.css',
})
export class Recommendations {
  protected readonly data = inject(DataService);
  protected readonly res = this.data.live(() => this.data.recommandations());

  protected readonly libelle: Record<Priorite, string> = {
    haute: 'Priorité haute',
    moyenne: 'Priorité moyenne',
    surveiller: 'À surveiller',
  };
}
