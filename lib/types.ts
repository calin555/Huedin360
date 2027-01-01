import type { StoredDoc } from './petitions/content';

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
export type PetitionStatus = 'collecting' | 'generated' | 'approved' | 'sending' | 'sent' | 'delivered' | 'registered' | 'redirected' | 'in_review' | 'answered' | 'in_repair' | 'resolved' | 'fix_confirmed' | 'unresolved' | 'reopened' | 'failed';
export interface PetitionRecipient {
  id: string; institution_id: string; institution: string; to_email: string | null; channel: 'email' | 'self'; method: 'email' | 'form' | 'pdf'; regime: 'authority' | 'consumer' | 'operator'; trader: string | null; filing_note: string | null; filing_note_hu: string | null; form: string | null; address: string | null; fix_due_on: string | null; resolved_on: string | null; role: string; reason: string; legal: string | null; subject: string; body: string; doc: StoredDoc | null; status: PetitionStatus; registration_no: string | null; registered_on: string | null; due_on: string | null;
  answered_on: string | null; department_id: string | null; days_left: number | null; overdue: boolean; sent_at: string | null; delivered_at: string | null; actual_to: string | null; message_id: string | null; extended: boolean; extension_days: number | null; has_followup: boolean;
}
export interface Petition {
  id: string; number: string; kind: 'individual' | 'collective' | 'followup'; mode: 'sandbox' | 'live'; collecting: boolean; created_at: string; signatures: number; report: Report; city_slug: string; recipients: PetitionRecipient[];
  who?: { name: string; address: string; email: string; phone?: string | null } | null; history?: { status: PetitionStatus; note: string | null; actor: 'citizen' | 'institution' | 'system'; at: string; recipient_id: string | null }[];
  responses?: { id: string; recipient_id: string | null; source: string; from_email: string | null; subject: string | null; body: string | null; suggested_no: string | null; suggested_date: string | null; suggested_fix_on: string | null; confirmed: boolean; received_at: string }[];
  documents?: { id: string; kind: 'petition' | 'response' | 'proof' | 'attachment'; name: string; recipient_id: string | null; response_id: string | null }[];
}
export interface InstitutionStat { name: string; sent: number; registered: number; answered: number; avg_days: number | null; overdue: number; resolved: number; unresolved: number; judged: number; index: number | null; monthly: { month: string; n: number }[] }
interface Bucket { total: number; resolved: number }
export interface Stats {
  total: number; active: number; resolved: number; rejected: number; over30: number; over60: number; over90: number;
  resolution_rate: number | null; avg_days: number | null;
  by_category: (Bucket & { key: string; name_ro: string; name_hu: string })[]; by_street: (Bucket & { street: string })[];
  by_institution: (Bucket & { name: string; submitted: number; avg_days: number | null })[];
  series: { at: string; reported: number; resolved: number }[];
}
export interface Transparency { reports: number; resolved: number; open: number; sent: number; registered: number; answered: number; unanswered: number; overdue: number; response: { avg: number | null; n: number }; fix: { avg: number | null; n: number }; monthly: { month: string; reports: number; resolved: number; sent: number; answered: number }[]; updated_at: string }
export interface PublicResponse { id: string; body: string; answered_on: string | null; institutions: { name: string } | null }
export interface Weekly { from: string; to: string; new: number; resolved: number; submitted: number; confirmations: number; open: number; top: Report[] }

export const ALERT_TYPES = ['dogs', 'road_blocked', 'accident', 'flood', 'water_outage', 'power_outage', 'roadworks', 'weather', 'other'] as const;
export const PROPOSAL_KINDS = ['park', 'playground', 'bike', 'parking', 'street', 'investment', 'event', 'other'] as const;
export const INSTITUTION_KINDS = ['city_hall', 'local_police', 'water', 'sanitation', 'roads', 'lighting', 'county', 'environment', 'veterinary', 'police', 'gendarmerie', 'emergency', 'waters', 'health', 'construction', 'consumer', 'social', 'other'] as const;
