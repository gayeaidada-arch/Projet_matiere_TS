import { Component, DestroyRef, ElementRef, afterNextRender, inject, input, viewChild } from '@angular/core';
import { Champ } from './champ';
import { Passage } from './passages';

/** Le champ animé. `temps` est lu à chaque image : secondes depuis minuit. */
@Component({
  selector: 'app-scene',
  template: '<canvas #toile role="img" [attr.aria-label]="description()"></canvas>',
  styles: ':host { display: block; } canvas { display: block; width: 100%; height: 100%; }',
})
export class Scene {
  readonly temps = input.required<() => number>();
  readonly passages = input<Passage[]>([]);
  /** Position horizontale du baobab, de 0 à 1. */
  readonly baobab = input(0.16);
  readonly description = input('Champ de mil surveillé par un capteur sonore');
  private readonly toile = viewChild.required<ElementRef<HTMLCanvasElement>>('toile');

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.toile().nativeElement;
      const ctx = el.getContext('2d');
      if (!ctx) return;
      const champ = new Champ(ctx);
      const calme = matchMedia('(prefers-reduced-motion: reduce)');
      let id = 0;
      const image = (ms: number) => {
        id = requestAnimationFrame(image);
        const { clientWidth: l, clientHeight: h } = el;
        if (!l || !h) return;
        const d = Math.min(2, devicePixelRatio || 1);
        const [w, v] = [Math.round(l * d), Math.round(h * d)];
        if (el.width !== w || el.height !== v) [el.width, el.height] = [w, v];
        ctx.setTransform(d, 0, 0, d, 0, 0);
        champ.dessiner(l, h, this.temps()(), this.passages(), calme.matches ? 1 : ms / 1000, this.baobab());
      };
      id = requestAnimationFrame(image);
      destroy.onDestroy(() => cancelAnimationFrame(id));
    });
  }
}
