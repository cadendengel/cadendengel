# GitHub Actions deploy role: what to apply in AWS

The GitHub Actions deploy (`.github/workflows/deploy.yml`, jobs `deploy`, `deploy-resume` and
`deploy-cloudfront`) assumes role `arn:aws:iam::271995868497:role/TrustPolicy_cadendengel`. The files below are the source of truth
for that role. Nothing applies them automatically: a person with admin rights in account
271995868497 applies them in the AWS console.

| File | What it is for | AWS object it maps to |
| --- | --- | --- |
| `github-actions-iam-policy.json` | What the deploy can do: sync the `cadendengel` website bucket (list, get, put, delete and abort multipart uploads) and create invalidations on distribution `EEFOQLPBESWP`. It also updates the imported `cadendengel-cloudfront` stack (the job checks it exists first and never creates it in practice), with CloudFront writes scoped to distribution `EEFOQLPBESWP`, the `cadendengel-www-to-apex` function and response headers policies (`response-headers-policy/*`, because a policy's id is assigned when it is created). See *CloudFront stack rights* below. | Role `TrustPolicy_cadendengel`, its permissions policy |
| `github-actions-trust-policy.json` | Who may assume the role: only GitHub Actions runs on `main` of this repo. The subject carries GitHub's owner and repo ids, the format GitHub uses for this repo since 2026-12-21. | Role `TrustPolicy_cadendengel`, its trust policy (Trust relationships tab) |

The `deploy-resume` job reads and replaces one object, `img/Caden_Dengel_Resume.pdf`, and invalidates its
address. The statements `WebsiteBucket` and `CloudFrontInvalidation` already allow that, so nothing has to be
applied for it. `s3:ListBucket` is needed too: without it S3 answers 403 instead of 404 for a missing PDF, and
the job would not upload the repo's copy.

The visit counter is not deployed by any workflow: it is the Cloudflare Worker in
`infrastructure/counter-worker/`, which a person deploys with wrangler. The role needs no rights
for it.

## CloudFront stack rights (`deploy-cloudfront`)

The job runs `aws cloudformation describe-stacks` and then, only if the stack exists,
`aws cloudformation deploy` on stack `cadendengel-cloudfront`. Four statements cover it:

- `CloudFormationForCloudFrontStack`: nine CloudFormation actions on `stack/cadendengel-cloudfront/*`
  and on `changeSet/*/*` (the deploy creates and executes a change set).
- `CloudFrontDistributionUpdateViaCloudFormation`, `CloudFrontWwwFunctionViaCloudFormation` and
  `CloudFrontResponseHeadersPoliciesViaCloudFormation`: the CloudFront actions CloudFormation itself calls
  with the role's credentials. They are taken from the `handlers.<operation>.permissions` lists of the
  CloudFormation resource schemas (the public `CloudformationSchema.zip` for us-east-2, files
  `aws-cloudfront-distribution.json`, `aws-cloudfront-function.json` and
  `aws-cloudfront-responseheaderspolicy.json`, read 2026-12-18):

| Resource type and handler | Handler permissions | Granted on |
| --- | --- | --- |
| `AWS::CloudFront::Distribution` update | `GetDistribution`, `GetDistributionConfig`, `UpdateDistribution`, `UpdateDistributionWithStagingConfig`, `ListTagsForResource`, `TagResource`, `UntagResource` (also `GetConnectionGroup`, `CreateConnectionGroup`, `GetVpcOrigin`: left out, see below) | `distribution/EEFOQLPBESWP` |
| `AWS::CloudFront::Function` create | `CreateFunction`, `PublishFunction`, `DescribeFunction`, `TagResource` | `function/cadendengel-www-to-apex` |
| `AWS::CloudFront::Function` update | `UpdateFunction`, `PublishFunction`, `DescribeFunction`, `TagResource`, `UntagResource` | `function/cadendengel-www-to-apex` |
| `AWS::CloudFront::Function` delete | `DeleteFunction`, `DescribeFunction` | `function/cadendengel-www-to-apex` |
| `AWS::CloudFront::ResponseHeadersPolicy` create | `CreateResponseHeadersPolicy` | `response-headers-policy/*` |
| `AWS::CloudFront::ResponseHeadersPolicy` update | `UpdateResponseHeadersPolicy`, `GetResponseHeadersPolicy` | `response-headers-policy/*` |
| `AWS::CloudFront::ResponseHeadersPolicy` delete | `DeleteResponseHeadersPolicy`, `GetResponseHeadersPolicy` | `response-headers-policy/*` |

`GetConnectionGroup`, `CreateConnectionGroup` and `GetVpcOrigin` are left out on purpose: they act on
the connection-group and vpcorigin resource types, not on the distribution, and
`infrastructure/cloudfront/template.yaml` uses neither. The distribution is never created or deleted by
the job, so only its update handler is covered.

**Apply before the release.** Replace the role's permissions policy in AWS with
`github-actions-iam-policy.json` **before** the release that carries the `deploy-cloudfront` job reaches
`main`. Otherwise the job fails with AccessDenied on `cloudformation:DescribeStacks` for
`cadendengel-cloudfront`. The `deploy` job is not affected either way. If it happens, replace the policy
and re-run the workflow.

## Notes

- The trust policy admits only `refs/heads/main`: a `workflow_dispatch` run from any other branch
  can no longer assume the role. If a GitHub environment is ever added to the deploy job, the token's
  `sub` claim becomes
  `repo:cadendengel@133811430/cadendengel@1096075510:environment:<name>` and the trust policy must be
  changed to match first.
- If a deploy fails with an AccessDenied on an S3 or CloudFront action, widen the role's permissions
  policy in AWS (keeping the resource scope to the `cadendengel` bucket and `EEFOQLPBESWP`), then
  update this file to match.

## Rollback

Re-apply the previous permissions policy and trust policy from git history to `TrustPolicy_cadendengel`.

## Remove the AWS counter stack

The visit counter used to run on AWS: an API Gateway HTTP API and the Lambda
`cadendengel-counter-proxy` in front of the DynamoDB table `cadendengel-portfolio-counters`,
deployed as the CloudFormation stack `cadendengel-counter-proxy`. Since the Worker switch it gets no
traffic. These steps delete what is left. A person with admin rights does them in the AWS console,
in region us-east-2 unless a step says otherwise; the factory never runs them. Do them in order and
do each step's check before the next.

1. **(a) Confirm the switch and the top-up are done.** In
   [infrastructure/counter-worker/README.md](../counter-worker/README.md#switch-over), steps 5 to 9
   of the Switch-over must be finished, step 8 (the top-up) included: the top-up reads the DynamoDB
   values that step (c) deletes. **Stop here if it is not done.**
   Check: `infrastructure/counter-worker/wrangler.toml` on `main` has a real `database_id` (not
   `REPLACE_WITH_D1_DATABASE_ID`); a GET on the site's page-loads counter path (Switch-over step 9)
   answers 200 with `server: cloudflare`; in the Lambda console, `cadendengel-counter-proxy`,
   Monitor, the Invocations graph is flat since the switch.

2. **(b) Delete the CloudFormation stack `cadendengel-counter-proxy`** (us-east-2). In the
   CloudFormation console, select the stack and choose Delete. This removes the HTTP API, the Lambda
   `cadendengel-counter-proxy` and its role `cadendengel-counter-proxy-CounterProxyFunctionRole-*`.
   The DynamoDB table stays, because the template gave it `DeletionPolicy: Retain`.
   Check: with the Deleted filter, the stack shows `DELETE_COMPLETE`; the Lambda console no longer
   lists `cadendengel-counter-proxy` and API Gateway no longer lists the stack's HTTP API.

3. **(c) Note the final values, then delete the DynamoDB table `cadendengel-portfolio-counters`.**
   In the DynamoDB console, open the table, Explore table items, and write down the `value` attribute
   of the two items with `counterId` `cadendengel-portfolio#website-page-loads` and
   `cadendengel-portfolio#website-unique-sessions`. Each should be no higher than the same counter on
   the site, since the top-up already copied it into D1; if one is higher, stop and redo the top-up
   before going on. Then choose Delete table (a backup is optional; the counts live in D1 now).
   Check: the Tables list no longer shows `cadendengel-portfolio-counters`.

4. **(d) Delete the CloudWatch log group `/aws/lambda/cadendengel-counter-proxy`.** The Lambda
   created it itself, not the stack, so deleting the stack left it behind. In the CloudWatch console,
   Log groups, select it and choose Delete.
   Check: searching Log groups for `cadendengel-counter-proxy` finds nothing.

5. **(e) Delete the customer managed policy `cadendengel-counter-proxy-boundary`.** In the IAM
   console, Policies, select it and choose Delete.
   Check: searching Policies for `cadendengel-counter-proxy-boundary` finds nothing. If the delete is
   refused because the policy is still attached, the function role from (b) still exists: go back to
   (b).

6. **(f) Replace the permissions policy of role `TrustPolicy_cadendengel`** with
   `github-actions-iam-policy.json` from this folder. Leave its trust policy as it is.
   Check: the role's permissions policy JSON shows only the statements `WebsiteBucket`,
   `CloudFrontInvalidation` and the four CloudFront stack statements (see *CloudFront stack rights*).

7. **(g) Remove the unused API Gateway origin from distribution `EEFOQLPBESWP`.** In the CloudFront
   console (CloudFront is global), open the distribution. On Behaviors, first confirm that
   `/api/counter/*` points at the Worker origin (CloudFront refuses to delete an origin a behavior
   still uses). Then on Origins, select the `*.execute-api.us-east-2.amazonaws.com` origin, choose
   Delete, and wait until the distribution's Last modified column says **Deployed**.
   Check: Origins lists only the S3 origin and the Worker origin.

8. **(h) Check the site and the next deploy.** Load the site: the About section shows the
   **Website Traffic** card with numbers, not the Portfolio Snapshot fallback. Then watch the next
   "Deploy Vite site to S3" run (the next merge to `main`, or Run workflow on `main`).
   Check: the run is green, including the CloudFront invalidation step.

9. **(i) Delete the old deploy bucket.** Only the removed counter proxy deploy used it. In the AWS
   console (us-east-2),
   delete stack `cadendengel-sam-artifacts` if it exists (empty the bucket first).
   Check: neither the CloudFormation Stacks list nor the S3 Buckets list shows that name.

After (b) the Lambda path is gone, so the Worker Rollback in `infrastructure/counter-worker/README.md`
no longer applies and the Worker is the only source of truth. Before (b), undoing this is just
reverting the pull request that removed the counter proxy code.
