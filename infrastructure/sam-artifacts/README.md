# SAM artifacts bucket

`cadendengel-sam-artifacts` is the private S3 bucket that `sam deploy` uploads the counter proxy's code (a zip of about 2 KB) and its packaged template to. The `deploy-counter-proxy` job in `.github/workflows/deploy.yml` passes it as `--s3-bucket cadendengel-sam-artifacts --s3-prefix counter-proxy`, and the deploy role's `CounterProxySamArtifactsBucket` statement in `infrastructure/counter-proxy/github-actions-iam-policy.json` already grants what it needs. The bucket was deleted in a cost clean-up, which made every counter deploy fail with "S3 Bucket does not exist". Nothing in this repo deploys the template: a person does it once, with admin rights.

The template (`template.yaml`) makes the bucket private (all public access blocked, TLS-only, SSE-S3 encryption with no KMS key) and expires every object, and every incomplete multipart upload, after 1 day. Versioning is off, so expiry really deletes objects.

## Why this option

SAM only needs an artifact for the length of one deploy, so an empty bucket with a 1-day expiry has no standing cost: an empty bucket is free, the files live for at most a day, and a few PUTs per deploy are within the free tier. The alternatives were rejected:

- **Inline code in the counter template:** `index.mjs` is over CloudFormation's 4,096-character inline code limit, and inline code is written as `index.js` while the handler is an ES module.
- **A bucket inside the counter stack:** `sam deploy` uploads the code before the stack is created or updated, so the stack cannot hold the bucket it is uploaded to.
- **`sam deploy --resolve-s3`:** it creates the `aws-sam-cli-managed-default` stack and a bucket with no lifecycle rule, and the deploy role would need CloudFormation and `s3:CreateBucket` rights beyond its scope.

This folder is not `infrastructure/counter-proxy/` because the counter function's `CodeUri: ./` would package the file into the Lambda zip.

## Deploy (once, by a person with admin rights)

From the repo root, with admin credentials for the AWS account:

```
aws cloudformation deploy --template-file infrastructure/sam-artifacts/template.yaml --stack-name cadendengel-sam-artifacts --region us-east-2
```

If it fails because the bucket name is taken by someone else, stop: the name would then have to change in `deploy.yml` and in the IAM policy.

## Check

```
aws s3api get-public-access-block --bucket cadendengel-sam-artifacts --region us-east-2
aws s3api get-bucket-lifecycle-configuration --bucket cadendengel-sam-artifacts --region us-east-2
```

The first must show all four flags `true`; the second one enabled rule with `Expiration` `Days: 1` and `AbortIncompleteMultipartUpload` `DaysAfterInitiation: 1`. The stack `cadendengel-sam-artifacts` must be `CREATE_COMPLETE`.

## After it exists

Re-run the "Deploy Vite site to S3" workflow on `main` (GitHub, Actions, the failed run, "Re-run all jobs"): the `deploy-counter-proxy` job then uploads to the bucket and deploys the counter stack.

## Remove

Empty the bucket, then delete the stack (CloudFormation cannot delete a bucket that still has objects):

```
aws s3 rm s3://cadendengel-sam-artifacts --recursive --region us-east-2
aws cloudformation delete-stack --stack-name cadendengel-sam-artifacts --region us-east-2
```

The counter deploy then fails again until the bucket is recreated.
