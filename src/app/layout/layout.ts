import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DataService } from '../data/data.service';

@Component({
  selector: 'app-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './layout.html',
  styleUrl: './layout.css',
})
export class Layout {
  protected readonly data = inject(DataService);

  protected readonly nav = [
    { path: '/vue-ensemble', label: 'Vue d’ensemble' },
    { path: '/historique', label: 'Historique' },
    { path: '/heatmap', label: 'Heatmap' },
    { path: '/efficacite', label: 'Efficacité' },
    { path: '/recommandations', label: 'Recommandations' },
  ];
}
