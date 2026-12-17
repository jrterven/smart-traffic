# Smart Traffic

## Pull requests

- Open a draft GitHub pull request against `main` for each distinct change, including documentation. Start a `codex/` branch from the latest `origin/main`. Never push changes directly to `main`.
- For follow-up work on the same change, push to its existing branch and update the open PR description. Check whether the PR is still open before reusing a branch.
- When a Smart Traffic Jira task exists, include its `ST-<number>` key in the branch name and PR title. Add the public PR URL to the task once. Keep private Jira links and details out of the public repository.
- Write the PR in English using [.github/pull_request_template.md](.github/pull_request_template.md). Run `npm test` and `npm run build`, then report the results and any checks you could not run.
- Share the PR link with the user. Leave merging to the user unless they explicitly ask you to merge.
