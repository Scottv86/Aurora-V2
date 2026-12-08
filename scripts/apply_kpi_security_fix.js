import pkg from 'pg';
const { Client } = pkg;
import fs from 'fs';
import dotenv from 'dotenv';
dotenv.config();

async function run() {
  const connStr = (process.env.DIRECT_URL || process.env.DATABASE_URL || '').replace(/[?&]sslmode=[^&]+/g, '');
  const client = new Client({
    connectionString: connStr,
    ssl: { rejectUnauthorized: false }
  });
  await client.connect();
  const sql = fs.readFileSync('prisma/fix_supabase_kpi_security.sql', 'utf8');
  console.log('Applying prisma/fix_supabase_kpi_security.sql...');
  await client.query(sql);
  const { rows } = await client.query(
    `SELECT policyname, cmd, qual, with_check FROM pg_policies WHERE schemaname = 'public' AND tablename = 'kpi_definitions' ORDER BY policyname;`
  );
  console.log('Verified active RLS policies on public.kpi_definitions:');
  console.table(rows);
  await client.end();
}

run().catch((err) => {
  console.error('Error:', err);
  process.exit(1);
});
