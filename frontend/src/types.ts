export interface Paragraph {
  id: string;
  text: string;
  type: string;
}

export interface ReviewItem {
  id: string;
  content: string;
  severity: 'high' | 'medium' | 'low';
  suggestion: string;
  quote?: string;
  category?: string;
}
