import { z } from 'zod';

const line = (min: number, max: number) => z.string().trim().min(min).max(max);
export const Content = z.object({ object: line(5, 180), department: line(3, 160), situation: line(60, 6000), risks: z.array(line(3, 400)).max(8), legal: z.array(z.string().regex(/^[a-z0-9_]{2,40}$/)).max(12), requests: z.array(line(5, 600)).min(1).max(12), ai: z.boolean().optional() });
export const Identity = { name: z.string().trim().min(5).max(100), address: z.string().trim().min(8).max(200), phone: z.union([z.literal(''), z.string().trim().regex(/^\+?[0-9 ().-]{6,20}$/)]).optional() };
const recipients = z.array(z.object({ institution_id: z.string().uuid(), content: Content, method: z.enum(['email', 'form', 'pdf']).optional(), trader: z.string().trim().max(160).optional() })).min(1).max(5);
export const DraftInput = z.object({ report: z.string().uuid(), institutions: z.array(z.string().uuid()).min(1).max(5), details: z.string().trim().max(1500).default(''), traders: z.record(z.string().uuid(), z.string().trim().min(3).max(160)).default({}) });
export const PreviewInput = z.object({ report: z.string().uuid(), ...Identity, recipients });
export const CreateInput = z.object({ report: z.string().uuid(), ...Identity, key: z.string().uuid(), collective: z.boolean(), approved: z.literal(true), recipients });
export const FollowupInput = z.object({ recipient: z.string().uuid(), key: z.string().uuid(), approved: z.boolean(), situation: line(60, 6000), requests: z.array(line(5, 600)).min(1).max(12) });
export const parseOr = <S extends z.ZodTypeAny>(s: S, v: unknown): z.infer<S> => { const r = s.safeParse(v); if (r.success) return r.data; if (r.error.issues.some((i) => i.path[0] === 'phone')) throw new Error('H360:PHONE'); throw new Error(r.error.issues.some((i) => i.path[0] === 'name' || i.path[0] === 'address') ? 'H360:PETITIONER' : 'H360:PETITION_TEXT'); };
