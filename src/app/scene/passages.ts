import { DetectionJour } from '../data/models';

/** Un passage : détections d'une même espèce séparées de moins de 12 minutes. */
export interface Passage {
  espece: string;
  debut: number; // secondes depuis minuit
  fin: number;
  nombre: number;
  cris: number[];
  confianceMax: number;
}

export function grouper(detections: DetectionJour[], ecart = 12 * 60): Passage[] {
  const ouverts = new Map<string, Passage>();
  const tous: Passage[] = [];
  for (const d of detections) {
    let p = ouverts.get(d.espece);
    if (!p || d.t - p.fin > ecart) {
      p = { espece: d.espece, debut: d.t, fin: d.t, nombre: 0, cris: [], confianceMax: 0 };
      ouverts.set(d.espece, p);
      tous.push(p);
    }
    p.fin = d.t;
    p.nombre++;
    p.confianceMax = Math.max(p.confianceMax, d.confiance);
    if (d.cri) p.cris.push(d.t);
  }
  return tous;
}

export function hhmm(t: number): string {
  const m = Math.floor(t / 60);
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
