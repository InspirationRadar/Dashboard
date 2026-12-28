export type Innovation = {
  id: string;
  title: string;
  company: string;
  company_type: string;
  category: string;
  market: string;
  published_at: string;
  summary: string;
  description: string;
  tipsport_fit: string;
  score: number;
  verification_status: string;
  source_url: string;
  source_name: string;
  initials: string;
  color: string;
};

export type Company = { id: string; name: string; company_type: string; country: string | null; website: string | null; parent_name?: string | null };
export type Source = { id: string; name: string; url: string; source_type: string; company_name?: string | null; is_active: boolean; permitted?: boolean; priority?: number; frequency?: string; last_status?: string | null; last_checked_at?: string | null; last_error?: string | null };
