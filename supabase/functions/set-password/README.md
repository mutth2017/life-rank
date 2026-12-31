# Accounts without email
- `signup`: new ID + password, at most 10 accounts in total (the trigger `private.invited_only` refuses more).
- `set-password`: an existing account picks an ID + password through a one-time link `#setup=<code>`.
Both are deployed to the live project with verify_jwt off: signup is public by design, set-password is protected by the code.
Database side: migrations `setup_codes` and `id_signup_max_10`. Their helper functions can only be called by service_role. Never commit a code here.
