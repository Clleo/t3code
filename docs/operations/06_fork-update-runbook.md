# Fork update runbook: keep the cache-status footer in the desktop build

Audience: an AI agent or developer asked to update the T3 Code desktop build of this fork after a new upstream release. Follow the steps in order. Reply to the user in their language, and keep the user-facing summary short.

## Context

- `origin` is the fork `Clleo/t3code`. `upstream` is `pingdotgg/t3code`, the official repo.
- Our work lives on branch `feature/cache-status-footer`. It is one commit on top of upstream `main` at the time of the last rebase. It adds a prompt-cache and context-usage footer next to the composer model picker.
- Files owned by this feature:
  - `packages/client-runtime/src/state/promptCacheStatus.ts`, `promptCacheStatus.test.ts`
  - `packages/client-runtime/package.json` (export `./prompt-cache-status`)
  - `apps/web/src/components/chat/ComposerCacheStatus.tsx`
  - `apps/web/src/components/chat/ComposerControlsBar.tsx`, `ChatComposer.tsx` (props `promptCacheUsage`, `promptCacheContext`)
  - `apps/web/src/components/ChatView.tsx` (computes `promptCacheUsage` and `promptCacheContext` from `activeContextWindow`)
- The build needs one local-only change that is never committed: `scripts/build-desktop-artifact.ts` skips the Apple Speech helper when `T3_SKIP_APPLE_SPEECH=1`. This is a workaround for Xcode older than 26. If Xcode 26 is installed, the workaround is not needed.

## Rules

- Do not commit, push, create branches, or create worktrees without the user's explicit request. Ask first with: "создать ветку или работать в main?" when a new branch seems needed.
- Do not overwrite `/Applications/T3 Code (Beta).app` without asking. Build the dmg and open it for the user to install.
- Do not put personal data (names, emails, tokens) into commits, PR text, or external requests.

## Steps

1. Check the current state and upstream.

   ```bash
   cd ~/Documents/www/t3code
   git status -s
   git remote get-url upstream || git remote add upstream https://github.com/pingdotgg/t3code.git
   git fetch upstream --tags
   git tag -l 'v*' | grep -v nightly | sort -V | tail -3   # latest stable release
   git rev-list --count HEAD..upstream/main                # new upstream commits
   ```

   Nightly tags (`v*-nightly.*`) are not stable releases. Use stable tags as the target unless the user asks for nightly.

2. Remove the build workaround from the working tree before rebasing, then restore it after.

   ```bash
   git stash push -m "skip-apple-speech" scripts/build-desktop-artifact.ts
   ```

   Skip this when Xcode 26 is installed.

3. Rebase the feature onto upstream.

   ```bash
   git rebase upstream/main
   ```

   Known conflict: the import block at the top of `ChatComposer.tsx`. Keep both sides: the upstream import `composerRequiresModifier` and the three imports of `PromptCacheUsageInput` and `ComposerContextUsage`. Then run `git add` and `GIT_EDITOR=true git rebase --continue`.
   If upstream changed `ChatView.tsx` or `ChatComposer.tsx` around the props or `ComposerControlsBar`, re-check that the props `promptCacheUsage` and `promptCacheContext` still reach `ComposerControlsBar`.

4. Restore the build workaround.

   ```bash
   git stash pop
   ```

5. Verify. Run from the repo root.

   ```bash
   npx -y pnpm@12.26.0 install --frozen-lockfile
   node_modules/.bin/effect-tsgo tsrs -p apps/web/tsconfig.json --noEmit
   npx -y pnpm@12.26.0 exec vp test run packages/client-runtime/src/state/promptCacheStatus.test.ts
   ```

   Expected: typecheck exit 0, 8 tests pass. If upstream changed the usage data shape, check `packages/client-runtime/src/state/contextWindow.ts` and the fields `promptCacheExpiresAt`, `promptCacheTtlMs` in `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`.

6. Build the desktop dmg. Takes about 5 to 10 minutes; run in the background and read the log.

   ```bash
   source ~/.cargo/env
   T3_SKIP_APPLE_SPEECH=1 npx -y pnpm@12.26.0 dist:desktop:dmg:arm64
   ```

   Output: `release/T3-Code-<version>-arm64.dmg`. Requires Rust (`rustup`) with the `aarch64-apple-darwin` target.
   Known failure: `Building the Apple Speech helper requires Xcode 26 or later.` Fix: install Xcode 26, or keep the workaround flag.

7. Hand off. Open the dmg with `open release/<file>.dmg` and tell the user:
   - the built version and what changed upstream;
   - whether the Apple Speech helper was skipped (voice input in the built app is missing in that case);
   - to turn off automatic updates in the app, or the update will replace this build with upstream.

## Quality gates

- The pre-commit hook runs strict lint through `scripts/lint-staged.ts`. Commits that break its rules are rejected. Known rules that our code has hit:
  - Use `Tooltip` and `TooltipTrigger` and `TooltipPopup`, not the native `title` attribute.
  - Wrap user-visible text in `gt` (from `useGT`) or `<T>`.
  - Use theme colors (`text-info`, `text-muted-foreground`), not raw Tailwind palette colors such as `text-blue-500`.
  - In tests, use `DateTime.makeUnsafe` from `effect/DateTime`, not `new Date()`.
  - An `oxlint-disable-next-line` comment applies only to the line directly below it, so place it above the flagged line.
- Running `vp lint` directly fails in this environment with `Unknown plugin: 'effecttsgo'`. Rely on the pre-commit hook instead.

## Open decisions for the user

- Install Xcode 26 to drop the workaround, or keep it.
- Whether to push the rebased branch to `origin` (`Clleo/t3code`). The push uses `--force-with-lease` because a rebase rewrites the branch. Ask before running it.
