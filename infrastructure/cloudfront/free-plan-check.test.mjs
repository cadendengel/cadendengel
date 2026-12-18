// Tests free-plan-check.mjs on hand-written configs shaped like get-distribution-config output.
// Run from anywhere: node infrastructure/cloudfront/free-plan-check.test.mjs
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFreePlanEligibility } from './free-plan-check.mjs';

const scriptPath = fileURLToPath(new URL('./free-plan-check.mjs', import.meta.url));

// The distribution as we expect it to be live: an OAC S3 origin, the counter API origin,
// the www-redirect function on the default behavior and one /api/counter/* behavior.
const liveShape = () => ({
  Origins: {
    Quantity: 2,
    Items: [
      {
        Id: 's3-site',
        DomainName: 'site-bucket.s3.us-east-1.amazonaws.com',
        OriginAccessControlId: 'E2OACEXAMPLE',
        S3OriginConfig: { OriginAccessIdentity: '' },
      },
      {
        Id: 'api-counter',
        DomainName: 'abc123.execute-api.us-east-1.amazonaws.com',
        CustomOriginConfig: { HTTPPort: 80, HTTPSPort: 443, OriginProtocolPolicy: 'https-only' },
      },
    ],
  },
  DefaultCacheBehavior: {
    TargetOriginId: 's3-site',
    CachePolicyId: '658327ea-f89d-4fab-a63d-7e88639e58f6',
    ResponseHeadersPolicyId: 'rhp-security-headers',
    FunctionAssociations: {
      Quantity: 1,
      Items: [{ EventType: 'viewer-request', FunctionARN: 'arn:aws:cloudfront::123456789012:function/cadendengel-www-redirect' }],
    },
    LambdaFunctionAssociations: { Quantity: 0 },
  },
  CacheBehaviors: {
    Quantity: 1,
    Items: [{ PathPattern: '/api/counter/*', TargetOriginId: 'api-counter', CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad' }],
  },
  Aliases: { Quantity: 2, Items: ['cadendengel.com', 'www.cadendengel.com'] },
  PriceClass: 'PriceClass_All',
  WebACLId: '',
  ViewerCertificate: { SSLSupportMethod: 'sni-only', ACMCertificateArn: 'arn:aws:acm:us-east-1:123456789012:certificate/x' },
});

const fails = (results) => results.filter((r) => r.level === 'FAIL');

const withOai = () => {
  const dc = liveShape();
  dc.Origins.Items[0].S3OriginConfig.OriginAccessIdentity = 'origin-access-identity/cloudfront/E1OAI';
  return dc;
};

const cases = [
  ['the live shape has no FAIL', () => {
    const results = checkFreePlanEligibility(liveShape());
    assert.deepStrictEqual(fails(results), []);
    assert.ok(results.some((r) => r.level === 'INFO' && r.detail.includes('PriceClass_All')));
    assert.ok(results.some((r) => r.level === 'INFO' && r.detail.includes('s3-site') && r.detail.includes('OAC')));
    assert.strictEqual(results.filter((r) => r.level === 'PASS').length, 10);
  }],
  ['the ETag wrapper gives the same results', () => {
    assert.deepStrictEqual(
      checkFreePlanEligibility({ ETag: 'E1EXAMPLE', DistributionConfig: liveShape() }),
      checkFreePlanEligibility(liveShape()),
    );
  }],
  ['an Origin Access Identity fails naming the origin', () => {
    const failed = fails(checkFreePlanEligibility(withOai()));
    assert.strictEqual(failed.length, 1);
    assert.strictEqual(failed[0].check, 'origin access identity');
    assert.ok(failed[0].detail.includes('s3-site'));
  }],
  ['ForwardedValues on /api/counter/* fails once naming the path', () => {
    const dc = liveShape();
    dc.CacheBehaviors.Items[0] = { PathPattern: '/api/counter/*', ForwardedValues: { QueryString: false } };
    const failed = fails(checkFreePlanEligibility(dc));
    assert.strictEqual(failed.length, 1);
    assert.strictEqual(failed[0].check, 'legacy cache settings');
    assert.ok(failed[0].detail.includes('/api/counter/*'));
  }],
  ['a dedicated-IP (vip) certificate fails', () => {
    const dc = liveShape();
    dc.ViewerCertificate.SSLSupportMethod = 'vip';
    const failed = fails(checkFreePlanEligibility(dc));
    assert.strictEqual(failed.length, 1);
    assert.ok(failed[0].detail.includes('certificate'));
  }],
  ['two apex domains in Aliases fail', () => {
    const dc = liveShape();
    dc.Aliases = { Quantity: 3, Items: ['a.com', 'www.a.com', 'b.com'] };
    const failed = fails(checkFreePlanEligibility(dc));
    assert.strictEqual(failed.length, 1);
    assert.strictEqual(failed[0].check, 'alternate domain names');
  }],
  ['the other blocking settings each fail', () => {
    const dc = liveShape();
    dc.DefaultCacheBehavior.FieldLevelEncryptionId = 'fle1';
    dc.DefaultCacheBehavior.RealtimeLogConfigArn = 'arn:rtl';
    dc.Staging = true;
    dc.AnycastIpListId = 'aip1';
    dc.ConnectionMode = 'tenant-only';
    dc.CacheBehaviors = {
      Quantity: 5,
      Items: ['/a/*', '/b/*', '/c/*', '/d/*', '/e/*'].map((PathPattern) => ({ PathPattern, CachePolicyId: 'cp' })),
    };
    assert.deepStrictEqual(
      fails(checkFreePlanEligibility(dc)).map((r) => r.check),
      ['field-level encryption', 'real-time logs', 'continuous deployment', 'anycast IP list', 'connection mode', 'cache behavior count'],
    );
  }],
  ['a minimal bare config does not throw and has no FAIL', () => {
    const results = checkFreePlanEligibility({
      Origins: { Quantity: 1, Items: [{ Id: 's3-site', S3OriginConfig: { OriginAccessIdentity: '' } }] },
      DefaultCacheBehavior: { CachePolicyId: 'cp' },
      CacheBehaviors: { Quantity: 0 },
    });
    assert.deepStrictEqual(fails(results), []);
  }],
  ['the CLI exits 0, 1 and 2', () => {
    const dir = mkdtempSync(join(tmpdir(), 'free-plan-'));
    try {
      const run = (name, text) => {
        const file = join(dir, name);
        writeFileSync(file, text);
        return spawnSync(process.execPath, [scriptPath, file], { encoding: 'utf8' });
      };
      const live = run('live.json', JSON.stringify({ ETag: 'E1EXAMPLE', DistributionConfig: liveShape() }));
      assert.strictEqual(live.status, 0, live.stderr);
      assert.match(live.stdout, /ELIGIBLE: no blocking setting found\s*$/);
      const oai = run('oai.json', JSON.stringify(withOai()));
      assert.strictEqual(oai.status, 1, oai.stderr);
      assert.match(oai.stdout, /NOT ELIGIBLE: 1 blocking setting\(s\)\s*$/);
      const bad = run('bad.json', '{not json');
      assert.strictEqual(bad.status, 2);
      assert.strictEqual(bad.stdout, '');
      assert.strictEqual(bad.stderr.trim().split('\n').length, 1);
      assert.doesNotMatch(bad.stderr, /\n\s+at /);
      const usage = spawnSync(process.execPath, [scriptPath], { encoding: 'utf8' });
      assert.strictEqual(usage.status, 2);
      assert.match(usage.stderr, /^usage: /);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }],
];

let failed = 0;
for (const [name, run] of cases) {
  try {
    run();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}\n${error.message}`);
  }
}
if (failed) {
  console.error(`${failed} of ${cases.length} cases failed`);
  process.exit(1);
}
console.log(`${cases.length} cases passed`);
