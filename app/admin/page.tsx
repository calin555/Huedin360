import { redirect } from 'next/navigation';

export default async function Admin({ searchParams }: { searchParams: Promise<{ oras?: string }> }) { const { oras } = await searchParams; redirect(`/admin/moderare${oras ? `?oras=${encodeURIComponent(oras)}` : ''}`); }
