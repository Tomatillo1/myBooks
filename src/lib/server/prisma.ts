import { PrismaClient } from '../../../generated/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '$env/dynamic/private';

/**
 * Vercel lance plusieurs petites instances : chacune garde peu de connexions et les rend vite,
 * pour ne jamais saturer le pooler Supabase (mode « transaction », port 6543).
 */
const adapter = new PrismaPg({
	connectionString: env.DATABASE_URL,
	max: 4,
	idleTimeoutMillis: 10_000,
	connectionTimeoutMillis: 10_000
});
export const prisma = new PrismaClient({ adapter });
