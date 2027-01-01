import { cn } from '@/lib/util';

export const Bone = ({ className }: { className?: string }) => <span aria-hidden="true" className={cn('bone block rounded', className)} />;
export const SkeletonCard = () => <div className="flex gap-3 rounded-lg border border-line bg-surface p-3"><Bone className="h-20 w-15 shrink-0 rounded-t-[1.9rem]" /><div className="flex-1 space-y-2.5 pt-1"><Bone className="h-5 w-1/2" /><Bone className="h-4 w-1/3" /><Bone className="h-4 w-4/5" /><Bone className="h-6 w-2/5" /></div></div>;
export const SkeletonList = ({ n = 4 }: { n?: number }) => <div aria-hidden="true" className="space-y-2">{Array.from({ length: n }, (_, i) => <SkeletonCard key={i} />)}</div>;
export const SkeletonRows = ({ n = 5 }: { n?: number }) => <div aria-hidden="true" className="divide-y divide-line border-y border-line">{Array.from({ length: n }, (_, i) => <div key={i} className="flex justify-between gap-4 py-4"><Bone className="h-5 w-1/2" /><Bone className="h-5 w-20" /></div>)}</div>;
const Form = ({ n = 3 }: { n?: number }) => <div className="space-y-6">{Array.from({ length: n }, (_, i) => <div key={i} className="space-y-2"><Bone className="h-4 w-1/3" /><Bone className="h-12 w-full rounded-lg" /></div>)}<Bone className="h-14 w-full rounded-lg" /></div>;

/** Structura paginii spre care se navighează, după adresă. */
export function PageSkeleton({ path }: { path: string }) {
  const [, a = '', b = '', c] = path.split('/'), kind = a === 'admin' ? 'rows' : a === 'profil' || a === 'autentificare' ? 'form' : a === 'petitii' ? (b ? 'detail' : 'list') : !b ? 'map' : b === 'raporteaza' || path.endsWith('/petitie') ? 'form' : c ? 'detail' : ['statistici', 'transparenta', 'institutii', 'raport-saptamanal'].includes(b) ? 'stats' : 'list';
  if (kind === 'map') return <div className="h-full bg-sunken p-3"><div className="max-w-2xl space-y-2"><Bone className="h-12 w-full rounded-lg bg-surface" /><div className="flex gap-2">{[24, 20, 28].map((w) => <Bone key={w} className="h-11 rounded-lg bg-surface" />)}</div></div></div>;
  return <div className={cn('mx-auto space-y-6 px-4 pt-6', kind === 'stats' || kind === 'rows' ? 'max-w-5xl' : 'max-w-2xl')}>
    {kind === 'detail' ? <><div className="flex gap-4"><Bone className="h-32 w-22 shrink-0 rounded-t-[2.75rem]" /><div className="flex-1 space-y-3 pt-2"><Bone className="h-8 w-3/4" /><Bone className="h-5 w-1/2" /><Bone className="h-7 w-1/3" /></div></div><Bone className="h-5 w-full" /><Bone className="h-14 w-full rounded-lg" /><Bone className="h-14 w-full rounded-lg" /><Bone className="h-44 w-full rounded-lg" /></>
      : <><Bone className="h-8 w-1/2" />{kind === 'form' ? <Form /> : kind === 'rows' ? <SkeletonRows n={7} /> : kind === 'stats' ? <><Bone className="h-44 w-full rounded-lg" /><div className="grid gap-6 md:grid-cols-2"><Bone className="h-56 rounded-lg" /><Bone className="h-56 rounded-lg" /></div></> : <SkeletonList />}</>}
  </div>;
}
