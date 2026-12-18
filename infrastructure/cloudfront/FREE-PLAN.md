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

## DNS

Route 53 is not required for the Free plan. DNS stays at name.com with its current records. This
runbook changes no record, no nameserver and no certificate: the distribution keeps its
`*.cloudfront.net` domain name, its alternate domain names and its ACM certificate, so the
name.com records keep pointing at the same place.

The plan can optionally have a Route 53 hosted zone attached to it. That is not done here. Moving
DNS would mean recreating every record in Route 53 and changing the nameservers at name.com. That
risks downtime while the change propagates, and it gains nothing for this change.

## Step 1: Check (read-only)

Nothing in this step changes anything in AWS. Run it from the repo root, in Git Bash or
PowerShell 7. In Windows PowerShell 5.1, `>` writes UTF-16, and the checker then fails with a
parse error (exit 2).

1. Save the live config and run the checker:

   ```sh
   aws cloudfront get-distribution-config --id EEFOQLPBESWP > dist-config.json
   node infrastructure/cloudfront/free-plan-check.mjs dist-config.json
   ```

   If your AWS CLI's default output is not JSON, add `--output json` to the first command.

   The checker prints one line per check, `PASS name: detail`, `FAIL name: detail` or
   `INFO name: detail`, and then exactly one last line:

   - `ELIGIBLE: no blocking setting found`, with exit code 0. **Continue only on this line and
     exit 0.**
   - `NOT ELIGIBLE: N blocking setting(s)`, with exit code 1. **Stop. Do not switch.** Post the
     `FAIL` lines on card #468. Each blocker needs its own change first (for example, moving an
     OAI origin to OAC).
   - Exit code 2 means a usage or parse error, not a verdict. Save the config again as JSON
     and rerun.

   Check the exit code with `echo $?` in Git Bash or `$LASTEXITCODE` in PowerShell. Note the
   `INFO aliases`, `INFO web ACL` and `INFO function association` lines. The last item below
   uses them.

2. Account checks. Each one must pass. If any fails, stop and post it on card #468.

   - **Account plan is Paid, not Free.** AWS Billing and Cost Management console: the account
     plan shown for the account (Billing home or the Free Tier page) must say Paid. An account
     on the Free account plan cannot take a Free pricing plan for CloudFront.
   - **No Shield Advanced.** `aws shield get-subscription-state` must not print `ACTIVE`
     (`INACTIVE` passes).
   - **Firewall Manager does not manage the web ACL.** List the CloudFront web ACLs:

     ```sh
     aws wafv2 list-web-acls --scope CLOUDFRONT --region us-east-1
     ```

     If the checker printed a web ACL, find it in that list. Then
     `aws wafv2 get-web-acl --scope CLOUDFRONT --region us-east-1 --name NAME --id ID` must
     show `"ManagedByFirewallManager": false`. Firewall Manager names its web ACLs
     `FMManagedWebACLV2-...`. Console: WAF & Shield, Web ACLs, Global (CloudFront). If no web ACL
     is attached yet, this check passes, and step 2 creates one.
   - **Nothing shared with another distribution.** If a `WebACLId` or a function ARN appears in
     the checker's `INFO` lines, `aws cloudfront list-distributions` must show no other
     distribution using it:

     ```sh
     aws cloudfront list-distributions --query "DistributionList.Items[].{Id:Id,WebACL:WebACLId,Functions:DefaultCacheBehavior.FunctionAssociations.Items[].FunctionARN,BehaviorFunctions:CacheBehaviors.Items[].FunctionAssociations.Items[].FunctionARN}" --output json
     ```

     Only `EEFOQLPBESWP` may carry that web ACL and those function ARNs.
   - **Fewer than 3 Free plans in the account.** CloudFront console, Distributions: count the
     distributions already on the Free plan. Two at most.

3. Fill in the Result block in the Eligibility record. Delete `dist-config.json` and never commit
   it.

## Step 2: Switch to the Free plan (console)

Start only when step 1 ended with `ELIGIBLE` and every account check passed.

1. CloudFront console, Distributions, `EEFOQLPBESWP`. Start only when its status is **Deployed**
   and no other change is pending (no change in progress, no edit half done).
2. Open the distribution's pricing plan and pick **Free**. The plan can also be managed with the
   AWS CLI or the Pricing Plan Manager API. This runbook uses the console.
3. The plan requires a web ACL. Accept the one the console offers to create, or choose the existing
   one if step 1 showed that only this distribution uses it. It must stay attached for as long as
   the distribution is on the plan.
4. Change nothing else in the same edit: not the price class, the origins, the behaviors, the error
   pages, the function or the headers policy. Confirm.
5. Wait until the status is back to **Deployed**.

Why the site stays up: this is a configuration update of the existing distribution. It propagates
to the edges while they keep serving with the current configuration. The origins, DNS at name.com
and the certificate do not change, so `cadendengel.com` and `www.cadendengel.com` keep resolving to
the same distribution throughout.

## Step 3: Rate-limit the counter

1. WAF & Shield console, Web ACLs, scope **Global (CloudFront)** (region us-east-1). Open the web
   ACL attached to `EEFOQLPBESWP`. It is the one step 2 attached, and its *Associated AWS
   resources* tab lists the distribution.
2. *Rules*, *Add rules*, *Add my own rules and rule groups*, **Rule JSON editor**. Paste the whole
   content of `infrastructure/cloudfront/counter-rate-limit-rule.json` and add the rule.
3. Its priority must come after the plan's own rules. The file sets priority 10. If one of the
   web ACL's rules already uses 10 or more, set counter-rate-limit's priority above the highest
   (with *Set rule priority*, or in the JSON before adding it). Save.
4. Confirm the web ACL now has **at most 5 rules** in total. If adding this rule would make 6,
   do not save; stop and note it on card #468.

What the rule does: it blocks a source IP once it sends more than 100 requests whose URI path
starts with `/api/counter/` within 5 minutes. Other paths are not counted and never blocked by
this rule. WAF counts approximately, so blocking can start and end a little after the limit is
crossed.

Why 100 per 5 minutes: each page load sends 2 counter requests (`trackVisit` in
`client/src/App.jsx` calls `requestCounter` twice, for the page-load and the unique-session
counters). So 100 requests in 5 minutes is 50 page loads from one IP, far above what a real visitor
does. The HTTP API's own throttle (5 requests per second, burst 10, `DefaultRouteSettings` in
`infrastructure/counter-proxy/template.yaml`) stays as a second layer behind it.

What a blocked visitor sees: WAF answers 403. If the distribution's 403 custom error response is
applied (`infrastructure/cloudfront/README.md`), CloudFront turns that into `/404.html` with status
404. `App.jsx` treats any non-OK counter answer as a failure and shows the **Portfolio Snapshot**
card instead of the Website Traffic numbers. The page itself still loads, because only
`/api/counter/*` is blocked.

## Step 4: Check it

Run these after step 3, with the distribution **Deployed**:

1. `.github/scripts/check-site.sh` on the apex and on www (it follows the 301), in Git Bash. Each
   must print `OK ... 200`:

   ```sh
   bash .github/scripts/check-site.sh https://cadendengel.com/
   bash .github/scripts/check-site.sh https://www.cadendengel.com/
   ```

2. The read-only counter path (no `/up`, so it does not count a visit) answers 200 with a numeric
   `value`:

   ```sh
   curl -s -w '\n%{http_code}\n' https://cadendengel.com/api/counter/v1/cadendengel-portfolio/website-page-loads/
   ```

   Expected: a JSON body with a number in `value`, then `200`.
3. https://cadendengel.com/ in a browser shows the **Website Traffic** numbers, not Portfolio
   Snapshot, in the light theme and in the dark theme.
4. CloudFront console: `EEFOQLPBESWP` shows the **Free** plan and status **Deployed**.
5. WAF console (Global (CloudFront)): the web ACL lists `counter-rate-limit`, and its CloudWatch
   metric `counter-rate-limit` appears under the web ACL's traffic overview or metrics.
6. GitHub Actions: the next scheduled **Uptime** run (`.github/workflows/uptime.yml`, every 10
   minutes, apex and www) is green.

If any check fails, roll back with the matching part below.

## Rollback

Each part can be undone on its own. Undo only the part that failed.

### Remove the rate rule only

WAF & Shield console, Web ACLs, Global (CloudFront), the web ACL attached to `EEFOQLPBESWP`,
*Rules*: select `counter-rate-limit` and delete it. Nothing else changes: the distribution stays
on the Free plan with its web ACL, and `/api/counter/*` is limited only by the HTTP API's throttle
again.

### Leave the Free plan

CloudFront console, `EEFOQLPBESWP`, its pricing plan: cancel the Free plan. A Free plan cancels at
once and the distribution returns to pay-as-you-go. Wait for **Deployed**. After that, the web ACL
may be disassociated from the distribution (and deleted, if nothing else uses it), but it does not
have to be. Origins, DNS and the certificate were never changed, so there is nothing else to
restore.

### Revert the code

Revert the pull request that added this file and `counter-rate-limit-rule.json`. That removes the
two files only; it changes nothing in AWS.
