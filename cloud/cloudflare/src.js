import { neon } from '@neondatabase/serverless';

// Health only. Never executes trades or uses unlicensed market data.
export default {
  async scheduled(_event, env) {
    if (!env.DATABASE_URL || (env.MARKET_DATA_PROVIDER && env.MARKET_DATA_PROVIDER !== 'disabled')) {
      throw new Error('Database required and market data provider must remain disabled');
    }
    const sql = neon(env.DATABASE_URL);
    await sql`INSERT INTO worker_health(worker,heartbeat,status)
      VALUES ('paper',now(),'disabled: no licensed feed')
      ON CONFLICT(worker) DO UPDATE SET heartbeat=excluded.heartbeat,status=excluded.status`;
  }
};
