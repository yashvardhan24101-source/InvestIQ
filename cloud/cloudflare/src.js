import { neon } from '@neondatabase/serverless';

export default {
  async scheduled(_event, env) {
    if (!env.DATABASE_URL) throw new Error('Missing Neon worker credential');
    if (env.MARKET_DATA_PROVIDER && env.MARKET_DATA_PROVIDER !== 'synthetic') {
      throw new Error('This worker supports only InvestIQ fictional prices');
    }
    const sql = neon(env.DATABASE_URL);
    await sql`SELECT practice.check_orders()`;
  }
};
