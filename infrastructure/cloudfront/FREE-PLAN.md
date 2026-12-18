# CloudFront Free plan for EEFOQLPBESWP: runbook

Distribution `EEFOQLPBESWP` (cadendengel.com) is on pay-as-you-go pricing. Past the always-free
10M requests and 1 TB a month, every request and byte is billed, with no cap. This runbook moves it
to the flat-rate Free plan and puts a WAF rate limit on `/api/counter/*`, with no downtime.

It is written for Caden, running it with admin credentials. No factory session or CI job touches
the AWS account. A person with admin rights in account 271995868497 runs every command below, with
their own credentials. Nothing in `.github/workflows/` runs any of it.

Order: read the first three sections, run step 1 and fill in its Result block, and only then do
steps 2 to 4. Each step says when to stop. The Rollback section undoes each part on its own.

## What the Free plan is

Source: AWS CloudFront Developer Guide, page `flat-rate-pricing-plan`, read 2026-12-18. If the page
says something different when you run this, the page wins: stop and note it on the card.

- **Price:** $0 a month.
- **Allowance:** 1M requests and 100 GB of data transfer a month.
- **No overage charges**, however far the allowance is exceeded. Instead:
  - a first spike of up to 3x the allowance has no effect;
  - sustained excess over 2 to 3 months may slow delivery;
  - AWS sends notices at 50%, 80% and 100% of the allowance.
- **Included security:** AWS WAF with 5 rules (managed rule groups included), IP rate limiting
  and DDoS protection. Requests that WAF blocks do not count toward the allowance.
- **S3 storage credit:** 5 GB, which covers the site bucket (about 18 MB).
- **Limits:** 5 cache behaviors (including the default) and one apex domain per plan.
- **Not covered:** the Lambda function, the API Gateway HTTP API and the DynamoDB table behind
  `/api/counter/*` (`infrastructure/counter-proxy/`). The plan covers CloudFront only. Those
  stay billed exactly as they are today.

## Eligibility record

Written 2026-12-18, before anything changes. It comes from the repo and the AWS page above, not
from the live account. The **live verdict is the output of step 1**. Where the expected verdict
and step 1 disagree, step 1 wins.

| Item on EEFOQLPBESWP | Plan rule | Expected verdict |
| --- | --- | --- |
| Alternate domain names: apex `cadendengel.com` plus the `www.cadendengel.com` alias | One apex domain per plan; `www` is the same apex. | Eligible. Confirm in the checker's `INFO aliases` line that `www` is on this distribution. If it is on a second distribution, note that in the Result block: that distribution is outside this plan. |
| S3 origin (site bucket) with Origin Access Control (OAC) | OAC is supported. An Origin Access Identity (OAI) is on the unsupported list and blocks. | Eligible if the origin uses OAC (checker: `PASS origin access identity`). An OAI blocks the switch. |
| Counter origin: the API Gateway HTTP API (custom origin) | Custom origins are not on the unsupported list. | Eligible. |
| 2 cache behaviors: default `(*)` and `/api/counter/*` | At most 5, including the default. Legacy cache settings (`ForwardedValues`) on any behavior block. | Eligible if both use a cache policy. `ForwardedValues` on either behavior blocks. |
| Price class `PriceClass_All` | The plan pages do not mention price class. | Not a blocker, as far as the pages say. Keep it unchanged. |
| Response headers policy `cadendengel-security-headers` (if applied by hand, `infrastructure/security-headers/`) | Response headers policies are not on the unsupported list. | Eligible. |
| Custom error responses 403 and 404 to `/404.html` (if applied by hand, `infrastructure/cloudfront/README.md`) | Custom error pages are not on the unsupported list. | Eligible. |
| CloudFront Function `cadendengel-www-redirect` (if applied by hand) | Functions are allowed. A function associated with another distribution as well blocks. A key value store is not included on Free. | Eligible if only this distribution uses it. The function uses no key value store. |
| Web ACL (if one is already attached) | The plan needs a web ACL. A web ACL shared with another distribution blocks. | Eligible if no other distribution uses it. |

**Account-level blockers.** The distribution config cannot show these, so the checker does not
check them. Step 1 checks each one:

- The account is on the AWS Free Tier **account plan** (Free, not Paid). That blocks.
- **Shield Advanced** subscription on the account. That blocks.
- **Firewall Manager** manages the web ACL. That blocks.
- **At most 3 Free plans per account.** A fourth is refused.

### Result (Caden fills this in at step 1, before step 2)

```text
Date:
Checker last line:
www alias on EEFOQLPBESWP (yes / no, other distribution id):
Account plan (must be Paid):
Shield Advanced (must not be ACTIVE):
Firewall Manager manages the web ACL (must be no):
Web ACL or function shared with another distribution (must be no):
Free plans already in the account (must be fewer than 3):
```
