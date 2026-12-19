// Lists what blocks distribution EEFOQLPBESWP from the CloudFront flat-rate Free plan, offline.
// Save the config first (a person with AWS access):
//   aws cloudfront get-distribution-config --id EEFOQLPBESWP > config.json
// then run: node infrastructure/cloudfront/free-plan-check.mjs config.json
// Exit code 0: no blocking setting found; 1: at least one; 2: usage or parse error. It never calls AWS.
// The rules are the 'Unsupported features' and 'Unsupported associations' sections of the
// CloudFront Developer Guide page flat-rate-pricing-plan (read 2026-12-18). Account-level
// requirements the config cannot show are not checked here.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MAX_CACHE_BEHAVIORS = 5;

// AWS lists are {Quantity, Items}, and Items is left out when Quantity is 0.
const items = (list) => (Array.isArray(list?.Items) ? list.Items : []);
const isSet = (value) => typeof value === 'string' && value.trim() !== '';

export function checkFreePlanEligibility(config) {
  const dc =
    config?.DistributionConfig && typeof config.DistributionConfig === 'object'
      ? config.DistributionConfig
      : config ?? {};

  const origins = items(dc.Origins);
  const behaviors = [
    ...(dc.DefaultCacheBehavior ? [{ label: 'Default (*)', b: dc.DefaultCacheBehavior }] : []),
    ...items(dc.CacheBehaviors).map((b) => ({ label: b?.PathPattern ?? '(no PathPattern)', b: b ?? {} })),
  ];

  const results = [];
  const check = (name, failures, passDetail) => {
    if (failures.length === 0) results.push({ level: 'PASS', check: name, detail: passDetail });
    for (const detail of failures) results.push({ level: 'FAIL', check: name, detail });
  };

  check(
    'origin access identity',
    origins
      .filter((o) => isSet(o?.S3OriginConfig?.OriginAccessIdentity))
      .map(
        (o) =>
          `origin ${o.Id} uses ${o.S3OriginConfig.OriginAccessIdentity}; Origin Access Identity is unsupported, move to OAC first`,
      ),
    'no origin uses an Origin Access Identity',
  );

  check(
    'legacy cache settings',
    behaviors
      .filter(({ b }) => b.ForwardedValues !== undefined || !isSet(b.CachePolicyId))
      .map(({ label, b }) => {
        const reasons = [];
        if (b.ForwardedValues !== undefined) reasons.push('has ForwardedValues');
        if (!isSet(b.CachePolicyId)) reasons.push('has no CachePolicyId');
        return `cache behavior ${label} ${reasons.join(' and ')}; legacy cache settings are unsupported, use a cache policy`;
      }),
    'every cache behavior uses a cache policy',
  );

  check(
    'field-level encryption',
    behaviors
      .filter(({ b }) => isSet(b.FieldLevelEncryptionId))
      .map(({ label, b }) => `cache behavior ${label} uses field-level encryption ${b.FieldLevelEncryptionId}`),
    'no cache behavior uses field-level encryption',
  );

  check(
    'real-time logs',
    behaviors
      .filter(({ b }) => isSet(b.RealtimeLogConfigArn))
      .map(({ label, b }) => `cache behavior ${label} sends real-time logs to ${b.RealtimeLogConfigArn}`),
    'no cache behavior sends real-time logs',
  );

  const deployment = [];
  if (isSet(dc.ContinuousDeploymentPolicyId)) deployment.push(`ContinuousDeploymentPolicyId ${dc.ContinuousDeploymentPolicyId}`);
  if (dc.Staging === true) deployment.push('Staging is true');
  check(
    'continuous deployment',
    deployment.length ? [`${deployment.join(' and ')}; continuous deployment is unsupported`] : [],
    'no continuous deployment policy and not a staging distribution',
  );

  const cert = dc.ViewerCertificate ?? {};
  const certReasons = [];
  if (cert.SSLSupportMethod === 'vip') certReasons.push('SSLSupportMethod is vip (dedicated-IP certificate)');
  if (isSet(cert.IAMCertificateId)) certReasons.push(`IAMCertificateId ${cert.IAMCertificateId} (IAM certificate)`);
  check(
    'certificate',
    certReasons.length ? [`viewer certificate: ${certReasons.join(' and ')}; unsupported, use an SNI ACM certificate`] : [],
    'the viewer certificate is neither dedicated-IP nor from IAM',
  );

  check(
    'anycast IP list',
    isSet(dc.AnycastIpListId) ? [`AnycastIpListId ${dc.AnycastIpListId}; Anycast static IP lists are unsupported`] : [],
    'no Anycast IP list',
  );

  check(
    'connection mode',
    dc.ConnectionMode === 'tenant-only' ? ['ConnectionMode is tenant-only; multi-tenant distributions are unsupported'] : [],
    `not multi-tenant (ConnectionMode ${dc.ConnectionMode ?? 'not set'})`,
  );

  check(
    'cache behavior count',
    behaviors.length > MAX_CACHE_BEHAVIORS
      ? [`${behaviors.length} cache behaviors; the plan allows ${MAX_CACHE_BEHAVIORS} including the default`]
      : [],
    `${behaviors.length} cache behavior(s), at most ${MAX_CACHE_BEHAVIORS} including the default`,
  );

  const aliases = items(dc.Aliases).filter((a) => typeof a === 'string');
  const domains = [...new Set(aliases.map((a) => a.toLowerCase().replace(/^www\./, '')))];
  check(
    'alternate domain names',
    domains.length > 1 ? [`aliases cover ${domains.length} domains (${domains.join(', ')}); a plan covers one apex domain`] : [],
    domains.length ? `one domain (${domains[0]})` : 'no aliases',
  );

  const info = (name, detail) => results.push({ level: 'INFO', check: name, detail });
  info('price class', dc.PriceClass ?? 'not set');
  info('aliases', aliases.length ? aliases.join(', ') : 'none');
  for (const o of origins) {
    if (isSet(o?.OriginAccessControlId)) info('origin access control', `origin ${o.Id} uses ${o.OriginAccessControlId} (OAC, supported)`);
  }
  info(
    'web ACL',
    isSet(dc.WebACLId)
      ? `${dc.WebACLId}; must not be shared with another distribution`
      : 'none; the plan needs a web ACL; the console creates or asks for one',
  );
  for (const { label, b } of behaviors) {
    for (const f of items(b.FunctionAssociations)) {
      info(
        'function association',
        `${label} ${f?.EventType} ${f?.FunctionARN}; must be used only by this distribution and use no key value store on Free`,
      );
    }
    for (const l of items(b.LambdaFunctionAssociations)) {
      info('Lambda@Edge association', `${label} ${l?.EventType} ${l?.LambdaFunctionARN}; allowed, billed pay-as-you-go`);
    }
  }

  return results;
}

function main(file) {
  if (!file) {
    console.error('usage: node infrastructure/cloudfront/free-plan-check.mjs FILE');
    return 2;
  }
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    console.error(`cannot read ${file}: ${error.code ?? error.message}`);
    return 2;
  }
  let config;
  try {
    config = JSON.parse(text);
  } catch (error) {
    console.error(`invalid JSON in ${file}: ${error.message.split('\n')[0]}`);
    return 2;
  }
  if (config === null || typeof config !== 'object' || Array.isArray(config)) {
    console.error(`invalid config in ${file}: expected a JSON object`);
    return 2;
  }
  const results = checkFreePlanEligibility(config);
  for (const { level, check, detail } of results) console.log(`${level} ${check}: ${detail}`);
  const blocking = results.filter((r) => r.level === 'FAIL').length;
  console.log(blocking ? `NOT ELIGIBLE: ${blocking} blocking setting(s)` : 'ELIGIBLE: no blocking setting found');
  return blocking ? 1 : 0;
}

// Runs only when started directly, not when imported (as the test does).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main(process.argv[2]);
  } catch (error) {
    console.error(`free-plan-check failed: ${error.message}`);
    process.exitCode = 2;
  }
}
