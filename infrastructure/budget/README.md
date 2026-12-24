# Zero-spend budget: deploy by hand

`template.yaml` defines one AWS budget, `cadendengel-zero-spend`: a monthly cost budget of $0.01.
It emails the address you pass as `NotificationEmail` when the month's actual cost passes 100% of
that ($0.01) and when the forecasted cost for the month passes 100% of it. The account is meant to
cost nothing, so any charge at all, or a forecast of one, sends an email. AWS Budgets are free for
the first budgets in an account, so this one costs nothing.

## Why this stack is manual

- No factory session or CI job touches the AWS account.
- The GitHub Actions deploy role (`infrastructure/github-actions/github-actions-iam-policy.json`)
  has no budgets rights, and `.github/workflows/deploy.yml` has no step for this stack.
- A person with admin rights in account 271995868497 runs every command below, with their own
  credentials.

## 1. Check for an existing budget

Budgets are account-wide. Look first so you don't create a second one:

```sh
aws budgets describe-budgets --account-id 271995868497
```

In the console: Billing and Cost Management > Budgets. If a budget with the same purpose already
exists, keep it or delete it before you continue.

## 2. Deploy the stack

Replace `ADDRESS` with the email address that should get the alerts (it is never committed to the
repo):

```sh
aws cloudformation deploy --template-file infrastructure/budget/template.yaml --stack-name cadendengel-budget --region us-east-1 --parameter-overrides NotificationEmail=ADDRESS
```

us-east-1 is the AWS Budgets home region; the budget covers the whole account whatever region the
stack lives in.

A new address gets a verification email from AWS (the sender ends in `@aws.com`), and no alerts
reach it until it is verified. Open the link in that email while signed in to account 271995868497.
The link expires 12 hours after it is sent.

## 3. Confirm

In the console, open Billing and Cost Management > Budgets. The list shows `cadendengel-zero-spend`,
a monthly cost budget of $0.01, and opening it shows two alerts: actual cost greater than 100% and
forecasted cost greater than 100%, both sent to your address. With the CLI:

```sh
aws budgets describe-budgets --account-id 271995868497
aws budgets describe-notifications-for-budget --account-id 271995868497 --budget-name cadendengel-zero-spend
```

Then check that your address is verified; the commands above don't show this. In the console, the
budget's detail page shows each recipient's verification status:

- **Active** or **Active (legacy)**: verified, so alerts reach it.
- **Pending**: not verified yet. Choose **Resend verification**, open the link in the new email while
  signed in to the account, then refresh the page.
- **Inactive**: choose **Send Notification** to get the verification email, then do the same.

## Console alternative

Instead of the stack: Billing and Cost Management > Budgets > Create budget > Use a template
(simplified) > **Zero spend budget**. Enter a budget name and the same email address, then create
it. The console template sets a $0.01 budget with an email alert on actual spend. Open the budget
afterwards and, if it has no forecasted alert, add one (Edit > Add alert threshold, type
Forecasted, 100%, same email). Then do the recipient check at the end of step 3: a new address gets
no alerts until you open the link in AWS's verification email. Don't create it in the console and
also deploy the stack: you would have two budgets and two emails.

## Remove it

```sh
aws cloudformation delete-stack --stack-name cadendengel-budget --region us-east-1
```

This deletes the budget and its alerts. A budget made from the console is deleted in the console
(Billing and Cost Management > Budgets > select it > Delete).
