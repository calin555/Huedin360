import { z } from 'zod';

const text = { subject: z.string().trim().min(5).max(200), body: z.string().trim().min(100).max(8000) };
export const Identity = { name: z.string().trim().min(5).max(100), address: z.string().trim().min(8).max(200), phone: z.union([z.literal(''), z.string().trim().regex(/^\+?[0-9 ().-]{6,20}$/)]).optional() };
export const PreviewInput = z.object({ report: z.string().regex(/^[a-z0-9]{8}$/), ...Identity, recipients: z.array(z.object({ institution: z.string().min(2).max(200), ...text })).min(1).max(5) });
export const CreateInput = z.object({ report: z.string().uuid(), ...Identity, key: z.string().uuid(), collective: z.boolean(), parent: z.string().uuid().nullable(), approved: z.literal(true), recipients: z.array(z.object({ institution_id: z.string().uuid(), ...text })).min(1).max(5) });
export const parseOr = <S extends z.ZodTypeAny>(s: S, v: unknown): z.infer<S> => { const r = s.safeParse(v); if (r.success) return r.data; if (r.error.issues.some((i) => i.path[0] === 'phone')) throw new Error('H360:PHONE'); throw new Error(r.error.issues.some((i) => i.path[0] === 'name' || i.path[0] === 'address') ? 'H360:PETITIONER' : 'H360:PETITION_TEXT'); };
