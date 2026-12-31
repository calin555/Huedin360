import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Pdf } from './pdf';

const font = (n: string) => readFile(path.join(process.cwd(), 'assets', n));
export const newPdf = async (title: string) => new Pdf(await font('FiraSans-Regular.ttf'), await font('FiraSans-SemiBold.ttf'), title);
