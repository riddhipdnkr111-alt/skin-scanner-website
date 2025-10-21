
export interface AnalysisMetric {
  score: number;
  description: string;
}

export interface RecommendedProduct {
  name: string;
  type: string;
  reason: string;
}

export interface RoutineStep {
  step: number;
  action: string;
  time: 'Morning' | 'Evening';
}

export interface SkinAnalysis {
  skinTone: AnalysisMetric;
  pores: AnalysisMetric;
  acne: AnalysisMetric;
  wrinkles: AnalysisMetric;
}
export interface Recommendations {
    products: RecommendedProduct[];
    routine: RoutineStep[];
}

export interface SkinAnalysisResponse {
  analysis: SkinAnalysis;
  recommendations: Recommendations;
}

export interface ScanHistoryItem {
  id: string;
  date: string;
  image: string; // base64 encoded image
  analysis: SkinAnalysis;
}
