# Rollback runbook: put the last good site back

For when a deploy broke cadendengel.com. A person runs it from Git Bash in an up-to-date clone, with `gh`
logged in. It covers the site itself (`client/`). For the other parts, use the Rollback sections of
[cloudfront/README.md](cloudfront/README.md#rollback) (distribution, www redirect, headers) and
[counter-worker/README.md](counter-worker/README.md#rollback) (visit counter).

There is no downtime: a deploy uploads the new assets first, then `index.html`, and deletes the old
assets last. Never empty the bucket, disable the distribution or force-push `main`.

## 1. Which commit to go back to

The newest `deploy.yml` run on `main` before the bad one whose **`deploy` job succeeded**. A green run is
not enough: a README-only merge is green with `deploy` skipped.

```sh
gh run list --workflow deploy.yml --branch main --limit 20 --json databaseId,headSha,createdAt,conclusion,displayTitle
RUN=50622529357   # example: the databaseId of the run to look at
gh run view "$RUN" --json headSha,jobs --jq '.headSha, (.jobs[] | "\(.name): \(.conclusion)")'
```

Go down the list until you see `deploy: success`. Keep that run's id in `RUN` and its commit in `GOOD`:

```sh
GOOD=$(gh run view "$RUN" --json headSha --jq .headSha)
```

## 2. How to go back

### Fast way: re-run the good deploy

```sh
gh run rerun "$RUN"
```

This runs all its jobs again, so it builds and deploys the same commit again as `main`. Its limits:

- GitHub allows it only for 30 days after the run.
- Do not re-run a run that has jobs other than `changes`, `deploy`, `deploy-resume`,
  `deploy-cloudfront` and `check-live / browser` (`check-live` in older runs): older ones also deployed the
  AWS counter, which has since been deleted.
- If `deploy-cloudfront` ran in it, the older CloudFront template is deployed too.
- The resume changes too. A run with `deploy-resume` prints it from that commit's page and numbers; a run without
  that job uploads that commit's `client/public/img/Caden_Dengel_Resume.pdf`. The next release from `main` prints
  the current one again.
- Running the workflow from another branch does not work: the AWS role trusts only `main`.

If a limit rules it out, go straight to the lasting way.

### Lasting way: always needed

`main` still holds the bad version, so the next deploy would bring it back. Restore `client/` in a pull
request:

```sh
git fetch origin
git switch -c rollback-site origin/main
git restore --source="$GOOD" --staged --worktree -- client
git diff --cached --stat   # what the rollback changes
```

The rollback of `client/` does not bring back an older resume: the `deploy-resume` job prints it from
`resume/page.html`, which stays the newest. Only its two rounded numbers come from `client/public/stats.json`, so
they can go back until the next update of that file. To go back to an older resume, restore `resume/page.html`.

Three things to look at before you commit:

- If the page title changed in between, set `EXPECTED_TITLE` in `.github/scripts/check-site.sh` back too.
  CI fails while the two differ.
- `client/README.md` went back as well. If it lost its link to this runbook, keep the current one:
  `git restore --source=origin/main --staged --worktree -- client/README.md`
- The repo's copy of the resume PDF, which goes live only when no PDF is up, went back as well. Keep the current one:
  `git restore --source=origin/main --staged --worktree -- client/public/img/Caden_Dengel_Resume.pdf`

```sh
git commit -m "fix: Roll the site back to the last good version"
git push -u origin rollback-site
gh pr create --base main --fill
```

When CI is green, squash merge it. The merge deploys by itself. Then merge `main` into `dev`, so the next
release keeps the rollback:

```sh
git fetch origin
git switch dev
git pull --ff-only
git merge origin/main
git diff origin/main -- client   # must not show the bad change
```

Read that last diff before you push: git can keep the bad version without a conflict if `main` had not
been merged into `dev` since the bad release. If the bad change is still there, `git revert` its commit on
`dev`. Then `git push`.

## 3. Confirm it worked

1. `check-live / browser` is green in the new run. It checks the title on both addresses, and it also compares
   the version: it opens them in a browser and compares their look with a fresh build of the same commit. When
   the browser check fails, the run keeps the `live-check-screenshots` artifact for 14 days.

   A re-run of an older run shows `check-live`, which checks only the title. If you re-ran a run older than
   that job, check by hand:

   ```sh
   bash .github/scripts/check-site.sh https://cadendengel.com/
   bash .github/scripts/check-site.sh https://www.cadendengel.com/
   ```

2. The live page loads the good version's js file. The title check cannot tell two versions with the same
   title apart, and the browser check sees only a difference in look, so compare the names; both commands must
   print the same `index-….js`:

   ```sh
   EXT=js
   curl -s https://cadendengel.com/ | grep -o "assets/index-[^\"]*\.$EXT"
   gh run view "$RUN" --log | sed -n "s|^deploy\t.*Z dist/\(assets/index-[^ ]*\.$EXT\) .*|\1|p"
   ```

   The second command reads only the file list of the `deploy` job's Build step. The rest of the log also names
   old files that the deploy deleted, and `check-live / browser` builds the site a second time.

   A release that changed only styles keeps the js name: run both again with `EXT=css` then.

3. The page opens and looks right in a browser.
4. The next Uptime run is green: `gh run list --workflow uptime.yml --limit 3`
