import assert from 'assert';
import dotenv from 'dotenv';
import pg from 'pg';
import { encryptSecret, decryptSecret } from '../server/lib/crypto';
import { validateSafeUrl } from '../server/lib/ssrfGuard';
import { maskSensitiveText, TestingService } from '../server/services/testingService';
import { matchesCronExpression } from '../server/services/testingSchedulerService';

dotenv.config();

async function run() {
  console.log('🧪 Running Test Studio Security & Isolation Suite...\n');

  // 1. Secret masking
  const masked = maskSensitiveText('Login with {{secret.password}} and {{ secret.apiToken }}');
  assert.strictEqual(masked, 'Login with •••••••• and ••••••••', 'Should mask all {{secret.*}} tokens');
  console.log('  ✅ Secret token masking verified');

  // 2. AES-256-GCM encryption round-trip for TestAuthProfile
  const rawSecret = JSON.stringify({ bearer: 'sk_live_super_secret_token_999' });
  const { encryptedKey, keyHint } = encryptSecret(rawSecret);
  assert.ok(!encryptedKey.includes('sk_live_super_secret_token_999'), 'Ciphertext must not expose plaintext');
  assert.ok(!keyHint.includes('super_secret'), 'Key hint must not expose full secret');
  assert.strictEqual(decryptSecret(encryptedKey), rawSecret, 'Decryption round-trip must match');
  console.log('  ✅ Auth profile AES-256-GCM encryption round-trip verified');

  // 3. SSRF protection for EXTERNAL_URL targets
  const blockedUrls = [
    'http://localhost:3001/api/testing/suites',
    'http://127.0.0.1:5432',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/admin',
    'file:///etc/passwd',
  ];
  for (const bad of blockedUrls) {
    let threw = false;
    try {
      await validateSafeUrl(bad);
    } catch {
      threw = true;
    }
    assert.strictEqual(threw, true, `SSRF guard MUST reject ${bad}`);
  }
  console.log('  ✅ SSRF guard blocks localhost, cloud metadata, private IPs, and file://');

  // 4. Feature flag enforcement
  const prevFlag = process.env.TEST_EXTERNAL_URLS_ENABLED;
  process.env.TEST_EXTERNAL_URLS_ENABLED = 'false';
  let flagBlocked = false;
  try {
    await TestingService.validateTargetUrl('EXTERNAL_URL', 'https://example.com');
  } catch {
    flagBlocked = true;
  }
  process.env.TEST_EXTERNAL_URLS_ENABLED = prevFlag;
  assert.strictEqual(flagBlocked, true, 'External URLs must be rejected when TEST_EXTERNAL_URLS_ENABLED=false');
  console.log('  ✅ TEST_EXTERNAL_URLS_ENABLED feature flag verified');

  // 4b. Cron scheduler expression matching
  assert.strictEqual(matchesCronExpression('0 2 * * *', new Date(2026, 0, 15, 2, 0)), true, 'Daily 2:00 AM cron should match 02:00');
  assert.strictEqual(matchesCronExpression('0 2 * * *', new Date(2026, 0, 15, 2, 1)), false, 'Daily 2:00 AM cron should not match 02:01');
  assert.strictEqual(matchesCronExpression('*/15 * * * *', new Date(2026, 0, 15, 9, 30)), true, 'Every 15m cron should match :30');
  assert.strictEqual(matchesCronExpression('0 2 * * 1', new Date(2026, 0, 19, 2, 0)), true, 'Weekly Monday 2:00 AM cron should match Monday');
  console.log('  ✅ TestingSchedulerService cron matcher verified');

  // 5. Database RLS verification across all 6 tables
  if (process.env.DATABASE_URL) {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    const client = new pg.Client({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
    });
    await client.connect();
    try {
      const res = await client.query(
        `SELECT relname, relrowsecurity, relforcerowsecurity
         FROM pg_class
         WHERE relname IN ('test_auth_profiles','test_suites','test_cases','test_runs','test_step_results','test_recordings')
         ORDER BY relname`
      );
      assert.strictEqual(res.rows.length, 6, 'All 6 Test Studio tables must exist');
      for (const row of res.rows) {
        assert.strictEqual(row.relrowsecurity, true, `RLS must be enabled on ${row.relname}`);
        assert.strictEqual(row.relforcerowsecurity, true, `FORCE RLS must be enabled on ${row.relname}`);
      }
      console.log('  ✅ PostgreSQL FORCE ROW LEVEL SECURITY verified on all 6 tables');
    } finally {
      await client.end();
    }
  }

  console.log('\n🎉 All Test Studio security & isolation checks passed!');
}

run().catch((err) => {
  console.error('❌ Test Studio security suite failed:', err);
  process.exit(1);
});
