import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap, tap } from 'rxjs';
import { DataService } from '../../data/data.service';
import { Passage, grouper, hhmm } from '../../scene/passages';
import { Scene } from '../../scene/scene';

const JOUR = 86400;

@Component({
  selector: 'app-journee',
  imports: [Scene],
  templateUrl: './journee.html',
  styleUrl: './journee.css',
})
export class Journee {
  private readonly data = inject(DataService);

  protected readonly vitesses = [
    { v: 120, label: 'Lent' },
    { v: 400, label: 'Normal' },
    { v: 1500, label: 'Rapide' },
  ];
  protected readonly hhmm = hhmm;
  protected readonly erreur = signal(false);
  protected readonly choix = signal<string | undefined>(undefined);
  protected readonly res = toSignal(
    toObservable(this.choix).pipe(
      switchMap((j) =>
        this.data.journee(j).pipe(
          tap(() => this.erreur.set(false)),
          catchError(() => {
            this.erreur.set(true);
            return of(null);
          }),
        ),
      ),
    ),
    { initialValue: null },
  );

  protected readonly sp = computed(() => DataService.index(this.res()?.especes));
  protected readonly passages = computed(() => grouper(this.res()?.detections ?? []));

  protected readonly t = signal(6.5 * 3600);
  protected readonly lecture = signal(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  protected readonly vitesse = signal(400);
  protected readonly son = signal(false);
  /** Valeur exacte, lue par la scène à chaque image ; `t` suit 10 fois par seconde pour l'affichage. */
  private temps = 6.5 * 3600;
  protected readonly lireTemps = () => this.temps;

  protected readonly presents = computed(() =>
    this.passages().filter((p) => this.t() >= p.debut && this.t() <= p.fin),
  );
  protected readonly cri = computed(() =>
    this.passages().some((p) => p.cris.some((c) => this.t() >= c && this.t() - c < 100)),
  );
  protected readonly compte = computed(() => {
    const vues = (this.res()?.detections ?? []).filter((d) => d.t <= this.t());
    return { detections: vues.length, cris: vues.filter((d) => d.cri).length };
  });

  private audio: HTMLAudioElement | null = null;

  constructor() {
    effect(() => {
      const premier = this.passages()[0];
      this.aller(premier ? Math.max(0, premier.debut - 240) : 6.5 * 3600);
    });

    let id = 0;
    let avant = 0;
    let affiche = 0;
    const image = (ms: number) => {
      id = requestAnimationFrame(image);
      const dt = Math.min(0.1, (ms - avant) / 1000);
      avant = ms;
      if (!this.lecture()) return;
      const debut = this.temps;
      this.temps = Math.min(JOUR - 1, debut + dt * this.vitesse());
      for (const p of this.passages()) {
        if (p.cris.some((c) => c > debut && c <= this.temps)) this.jouer(p.espece);
      }
      if (this.temps >= JOUR - 1) this.lecture.set(false);
      if (ms - affiche > 100 || !this.lecture()) {
        affiche = ms;
        this.t.set(this.temps);
      }
    };
    id = requestAnimationFrame(image);
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(id);
      this.audio?.pause();
    });
  }

  protected aller(t: number): void {
    this.temps = t;
    this.t.set(t);
  }

  protected basculer(): void {
    if (!this.lecture() && this.temps >= JOUR - 1) this.aller(0);
    this.lecture.update((l) => !l);
    if (!this.lecture()) this.audio?.pause();
  }

  protected voir(p: Passage): void {
    this.aller(Math.max(0, p.debut - 120));
    this.lecture.set(true);
  }

  protected suivant(): void {
    const p = this.passages().find((x) => x.debut - 120 > this.temps + 1);
    if (p) this.voir(p);
  }

  protected basculerSon(): void {
    this.son.update((s) => !s);
    if (!this.son()) this.audio?.pause();
  }

  protected choisir(e: Event): void {
    this.choix.set((e.target as HTMLSelectElement).value);
  }

  protected valeur(e: Event): number {
    return Number((e.target as HTMLInputElement).value);
  }

  protected libelle(jour: string): string {
    return new Date(jour + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  private jouer(espece: string): void {
    if (!this.son() || (this.audio && !this.audio.paused)) return;
    const a = new Audio(espece === 'rat_roussard' ? 'sons/effraie.wav' : 'sons/shikra.mp3');
    this.audio = a;
    a.play()
      .then(() => setTimeout(() => a.pause(), 3000))
      .catch(() => undefined);
  }
}
