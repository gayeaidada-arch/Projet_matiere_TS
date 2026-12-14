import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService } from '../../data/data.service';
import { Passage } from '../../scene/passages';
import { Scene } from '../../scene/scene';

@Component({
  selector: 'app-home',
  imports: [RouterLink, Scene],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  private readonly data = inject(DataService);
  private readonly res = this.data.live(() => this.data.heatmap('30d', 'all'));

  // Décor : un crépuscule en boucle de 12 s, avec un cri à chaque tour
  private readonly depart = performance.now();
  private readonly debut = 18.45 * 3600;
  protected readonly temps = () => this.debut + (((performance.now() - this.depart) / 1000) * 25) % 300;
  protected readonly passages: Passage[] = [
    { espece: 'quelea', debut: 0, fin: 86400, nombre: 0, cris: [this.debut + 60], confianceMax: 0 },
  ];

  /** Détections cumulées par heure sur 30 jours ; null tant que l'API n'a pas répondu. */
  protected readonly profil = computed(() => {
    const jours = this.res()?.jours;
    if (!jours) return null;
    const heures = Array.from({ length: 24 }, (_, h) => jours.reduce((s, j) => s + j.heures[h], 0));
    const max = Math.max(...heures);
    if (max === 0) return null;
    return { pic: heures.indexOf(max), barres: heures.map((n, heure) => ({ heure, n, pct: (n / max) * 100 })) };
  });

  protected readonly etapes = [
    { titre: 'Écouter', texte: 'Un micro placé dans le champ capte les sons en continu.' },
    { titre: 'Reconnaître', texte: 'Le signal est analysé pour identifier l’espèce, avec un niveau de confiance.' },
    { titre: 'Éloigner', texte: 'Si la détection est assez sûre, le cri d’un prédateur est diffusé.' },
  ];

  protected readonly especes = [
    { nom: 'Travailleur à bec rouge', latin: 'Quelea quelea', cri: 'Épervier shikra', couleur: 'var(--red)' },
    { nom: 'Moineau doré', latin: 'Passer luteus', cri: 'Épervier shikra', couleur: 'var(--amber)' },
    { nom: 'Rat roussard', latin: 'Arvicanthis niloticus', cri: 'Chouette effraie', couleur: 'var(--blue)' },
  ];
}
