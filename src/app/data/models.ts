export type Priorite = 'haute' | 'moyenne' | 'surveiller';

export interface Espece {
  code: string;
  nom: string;
  nomCourt: string;
  couleur: string;
}

export interface Detection {
  id: number;
  date: string;   // JJ/MM/AAAA
  heure: string;  // HH:MM
  espece: string; // code
  confiance: number; // %
  duree: number | null; // secondes
  cri: boolean;
}

export interface Recommandation {
  priorite: Priorite;
  titre: string;
  detail: string;
  action: string;
}

export interface Overview {
  jour: string;
  estAujourdhui: boolean;
  especes: Espece[];
  total: number;
  depuis: string | null;
  cris: number;
  pic: { heure: number; nombre: number };
  parHeure: { heure: number; nombre: number }[];
  repartition: { espece: string; nombre: number; pct: number }[];
  dernieres: Detection[];
  conseil: Recommandation;
}

export interface DetectionsReponse {
  especes: Espece[];
  lignes: Detection[];
}

export interface HeatmapReponse {
  especes: Espece[];
  /** Du plus récent au plus ancien ; `heures` contient 24 valeurs (0 h à 23 h). */
  jours: { jour: string; heures: number[] }[];
}

export interface DetectionJour {
  t: number; // secondes depuis minuit
  espece: string;
  confiance: number;
  cri: boolean;
}

export interface JourneeReponse {
  especes: Espece[];
  jour: string | null;
  jours: string[];
  detections: DetectionJour[];
}

export interface PrevisionsReponse {
  especes: Espece[];
  heures: { heure: number; demain: boolean; attendu: number; presence: number }[];
  joursUtilises: number;
  controle: { jours: number; creneaux: number; hasard: number; captees: number | null };
}

export interface EfficaciteReponse {
  especes: Espece[];
  fenetre: number;
  resultats: {
    espece: string;
    avant: number;
    apres: number;
    variation: number;
    label: string;
    nbCris: number;
  }[];
}
