import { Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { DataService } from '../../data/data.service';
import { Reglages } from '../../data/reglages';

@Component({
  selector: 'app-overview',
  imports: [DatePipe],
  templateUrl: './overview.html',
  styleUrl: './overview.css',
})
export class Overview {
  protected readonly data = inject(DataService);
  protected readonly reglages = inject(Reglages);
  protected readonly o = this.data.live(() => this.data.overview());

  protected readonly sp = computed(() => DataService.index(this.o()?.especes));
  protected readonly maxCount = computed(() =>
    Math.max(1, ...(this.o()?.parHeure ?? []).map((h) => h.nombre)),
  );
  protected readonly top = computed(() => {
    const r = this.o()?.repartition?.[0];
    return r && r.nombre > 0 ? { ...r, nom: this.sp()[r.espece]?.nomCourt } : null;
  });

  protected pad(h: number): string {
    return h.toString().padStart(2, '0');
  }
}
