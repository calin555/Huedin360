/** Cookie-urile sesiunii circulă numai prin HTTPS în producție și nu însoțesc cererile altor site-uri. */
export const cookieOptions = { path: '/', sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' };
