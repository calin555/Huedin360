export const STATUSES = ['reported', 'confirmed', 'submitted', 'in_review', 'in_progress', 'resolved', 'reopened', 'duplicate', 'rejected'] as const;
export type Status = (typeof STATUSES)[number];
export const OPEN_STATUSES: Status[] = ['reported', 'confirmed', 'submitted', 'in_review', 'in_progress', 'reopened'];

/** `on` = culoarea textului pe fondul statusului, aleasă pentru contrast ≥ 4,5:1. */
export const STATUS_STYLE: Record<Status, { bg: string; on: string }> = {
  reported: { bg: '#c9302c', on: '#ffffff' },
  confirmed: { bg: '#e8791a', on: '#1b1205' },
  submitted: { bg: '#2463c9', on: '#ffffff' },
  in_review: { bg: '#7a47c2', on: '#ffffff' },
  in_progress: { bg: '#f0c419', on: '#241c00' },
  resolved: { bg: '#1c7d44', on: '#ffffff' },
  reopened: { bg: '#b0266b', on: '#ffffff' },
  duplicate: { bg: '#66737a', on: '#ffffff' },
  rejected: { bg: '#3b464c', on: '#ffffff' },
};

export type VoteKind = 'confirm' | 'affected' | 'verified_fixed';
export type GeoJson = { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown };

export interface City {
  id: string; slug: string; name: string; name_hu: string | null; county: string; center_lat: number; center_lng: number;
  default_zoom: number; boundary: GeoJson | null; boundary_source: string | null; logo_url: string | null; color_primary: string;
  slogan_ro: string | null; slogan_hu: string | null; official_partnership: boolean; is_active: boolean; confirm_threshold: number;
}
export interface Category {
  id: string; key: string; slug: string; name_ro: string; name_hu: string; icon: string; sort: number;
  is_danger: boolean; is_proposal: boolean; is_active: boolean;
}
export interface Report {
  id: string; public_id: string; city_id: string; category: string; category_slug: string; category_ro: string; category_hu: string; icon: string;
  description: string; severity: 1 | 2 | 3; status: Status; lat: number; lng: number; street: string | null;
  institution: string | null; institution_id: string | null; created_at: string; submitted_at: string | null; resolved_at: string | null;
  registration_no: string | null; confirm_count: number; affected_count: number; comment_count: number; cover_path: string | null;
  is_hidden: boolean; distance_m?: number;
}
export interface Comment { id: string; parent_id: string | null; body: string; created_at: string; author: string | null; official: boolean; mine: boolean | null }
export interface ReportDetail extends Report {
  rejection_reason: string | null; institution_response: string | null; institution_response_at: string | null; verified_fixed_count: number;
  institution_has_email: boolean | null; author: string | null; is_anonymous: boolean; duplicate_of: string | null;
  media: { path: string; kind: 'image' | 'video'; phase: 'before' | 'after' | 'extra'; created_at: string }[];
  history: { from: Status | null; to: Status; note: string | null; actor: 'citizen' | 'staff' | 'institution' | 'system'; at: string }[];
  comments: Comment[]; mine: boolean; following: boolean; my_votes: VoteKind[]; can_manage: boolean; can_respond: boolean; contested: boolean;
}
export interface Proposal {
  id: string; public_id: string; kind: string; title: string; description: string; lat: number | null; lng: number | null; estimated_cost: number | null;
  image_paths: string[]; status: 'open' | 'under_review' | 'planned' | 'done' | 'declined'; status_note: string | null; vote_count: number;
  comment_count: number; created_at: string; author: string | null; voted: boolean; comments?: Comment[];
}
export interface Poll {
  id: string; question_ro: string; question_hu: string | null; description: string | null; ends_at: string; open: boolean; my_option: string | null;
  options: { id: string; label_ro: string; label_hu: string | null; votes: number }[];
}
export interface Alert {
  id: string; type: string; title: string; body: string | null; lat: number | null; lng: number | null; radius_m: number; is_official: boolean;
  source_url: string | null; starts_at: string; ends_at: string; created_at: string;
}
export interface Investment {
  id: string; title: string; description: string | null; lat: number | null; lng: number | null; contract_value: number | null; currency: string;
  funding_source: string | null; contractor: string | null; starts_on: string | null; due_on: string | null; progress: number | null;
  delay_note: string | null; source_url: string; document_urls: string[]; is_published: boolean; updated_at: string;
}
interface Bucket { total: number; resolved: number }
export interface Stats {
  total: number; active: number; resolved: number; rejected: number; over30: number; over60: number; over90: number;
  resolution_rate: number | null; avg_days: number | null;
  by_category: (Bucket & { key: string; name_ro: string; name_hu: string })[]; by_street: (Bucket & { street: string })[];
  by_institution: (Bucket & { name: string; submitted: number; avg_days: number | null })[];
  series: { at: string; reported: number; resolved: number }[];
}
export interface Weekly { from: string; to: string; new: number; resolved: number; submitted: number; confirmations: number; open: number; top: Report[] }

export const ALERT_TYPES = ['dogs', 'road_blocked', 'accident', 'flood', 'water_outage', 'power_outage', 'roadworks', 'weather', 'other'] as const;
export const PROPOSAL_KINDS = ['park', 'playground', 'bike', 'parking', 'street', 'investment', 'event', 'other'] as const;
export const INSTITUTION_KINDS = ['city_hall', 'local_police', 'water', 'sanitation', 'roads', 'lighting', 'other'] as const;
