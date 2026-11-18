
## Development Workflow — Build First

The current MVP development strategy is BUILD FIRST.

Prioritize completing one functional module before moving to another.

Workflow:
1. Inspect only the relevant existing files.
2. Implement the requested module end-to-end.
3. Do not repeatedly scan the entire repository.
4. Do not run full test suites or production builds during routine feature implementation.
5. Run typecheck only when needed to resolve implementation errors.
6. Do not start or manage long-running development preview servers.
7. Do not launch background shells for application previews.
8. Do not create extensive test files unless specifically requested.
9. Save completed work with focused local Git commits.
10. Stop after completing the assigned module and provide a concise implementation report.

The Product Owner will perform manual UI and functional testing.

After manual review, fix only the reported issues.

Full automated testing, integration tests, and production builds are performed during the final acceptance phase.

Exception:
Security-sensitive features involving credentials, cryptography,
authorization, or data-destructive operations require appropriate
security validation before being enabled.

Never report skipped tests as PASS.

Do not merge or push automatically.
Do not modify development or production databases without approval.
