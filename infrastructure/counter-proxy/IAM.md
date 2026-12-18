# Counter proxy IAM: what to apply in AWS

The GitHub Actions deploy (`.github/workflows/deploy.yml`, jobs `deploy` and `deploy-counter-proxy`)
assumes role `arn:aws:iam::271995868497:role/TrustPolicy_cadendengel`. The files below are the
source of truth for that role and for the counter proxy's permissions boundary. Nothing applies
them automatically: a person with admin rights in account 271995868497 applies them in the AWS console.

| File | What it is for | AWS object it maps to |
| --- | --- | --- |
| `github-actions-iam-policy.json` | What the deploy can do: run the `cadendengel-counter-proxy` stack, upload to S3, invalidate CloudFront. IAM and Lambda rights reach only the counter proxy's own function and `cadendengel-counter-proxy-*` roles, and every role write must set the boundary below. | Role `TrustPolicy_cadendengel`, its permissions policy |
| `github-actions-trust-policy.json` | Who may assume the role: only GitHub Actions runs on `main` of `cadendengel/cadendengel`. | Role `TrustPolicy_cadendengel`, its trust policy (Trust relationships tab) |
| `counter-proxy-permissions-boundary.json` | The most the counter proxy function's role can ever do: write its own logs (both `/aws/lambda/cadendengel-counter-proxy` and `/aws/lambda/cadendengel-counter-proxy-logs`) and read/write the `cadendengel-portfolio-counters` table. | Customer managed policy `cadendengel-counter-proxy-boundary` |

When `counter-proxy-permissions-boundary.json` changes, replace the policy document of
`cadendengel-counter-proxy-boundary` in IAM with it (set as default version) before the release that
ships the change; otherwise the function cannot write its logs (invocations still succeed).

`template.yaml` sets `PermissionsBoundary` on `CounterProxyFunction`, so the SAM-generated role
(`cadendengel-counter-proxy-CounterProxyFunctionRole-<suffix>`) carries the boundary.

## Apply order

Do these in order:

1. **(a) Compare.** In IAM, open role `TrustPolicy_cadendengel`. Compare its live permissions policy
   with `github-actions-iam-policy.json` and its trust policy with `github-actions-trust-policy.json`.
   Note every difference (for example other repos, branches, or `StringLike` wildcards in the trust
   policy), and decide whether any of them is still needed before you replace it.
2. **(b) Create the boundary.** Create a customer managed policy named exactly
   `cadendengel-counter-proxy-boundary` from `counter-proxy-permissions-boundary.json`.
3. **(c) Replace both role policies.** Replace the role's permissions policy with
   `github-actions-iam-policy.json` and its trust policy with `github-actions-trust-policy.json`.
4. **(d) Merge** the pull request that adds these files.
5. **(e) Check.** Watch the "Deploy Vite site to S3" run on `main`: the `deploy-counter-proxy` job
   must succeed. Then in IAM open role `cadendengel-counter-proxy-CounterProxyFunctionRole-*`: it must
   show permissions boundary `cadendengel-counter-proxy-boundary`. Load cadendengel.com and check the
   visit counter still shows a number.

**Do not merge before step (c).** The old role policy has no `iam:PutRolePermissionsBoundary`, so
the `deploy-counter-proxy` job fails when CloudFormation tries to set the boundary on the function
role. (The site `deploy` job is not affected.) If that happens, finish steps (b) and (c) and re-run
the workflow.

## Notes

- The trust policy admits only `refs/heads/main`: a `workflow_dispatch` run from any other branch
  can no longer assume the role. If a GitHub environment is ever added to the deploy jobs, the token's
  `sub` claim becomes `repo:cadendengel/cadendengel:environment:<name>` and the trust policy must be
  changed to match first.
- If a deploy fails with an AccessDenied on an IAM or Lambda action, widen the role's permissions
  policy in AWS (keeping the resource scope and the boundary condition), then update this file to
  match.

## Rollback

Re-apply the previous permissions policy and trust policy from git history to `TrustPolicy_cadendengel`.
Removing a boundary needs `iam:DeleteRolePermissionsBoundary`, which neither the old nor the new role
policy grants, so a deploy cannot take the boundary off the function role: if the `PermissionsBoundary`
line is reverted from `template.yaml`, the `deploy-counter-proxy` job fails. Keep that line (and the
managed policy) in place; the boundary allows everything the function uses. If it ever has to go, a
person with admin rights first removes the boundary from the function role in IAM, then the template
line can be reverted.
