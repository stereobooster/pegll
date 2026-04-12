# Project Instructions

## Environment

- Use Node.js 24+. Node 24+ can execute TypeScript directly without ts-node or tsx.
- Always use the latest versions of dependencies when adding or updating packages.
- This is a pnpm monorepo with turbo. Packages live in `packages/`.

## Project conventions

- When creating new projects, always add a README.md file.
- Formatter: oxfmt (`pnpm run fmt`). Linter: oxlint (`pnpm run lint`).
- Tests: vitest (`pnpm test`). When unit tests exist, use `pnpm run test:coverage` to verify coverage.
- Type checker: tsgo (`pnpm run typecheck`).
- After making changes, verify with: `pnpm run lint && pnpm run typecheck && pnpm test`.
