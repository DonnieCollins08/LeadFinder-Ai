import type { SessionUser } from './services/auth';
export type AppEnv = { Variables: { user: (SessionUser & { session_id: string }) | null; ip: string; ipHash: string } };
