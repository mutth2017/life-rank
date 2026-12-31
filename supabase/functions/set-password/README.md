# set-password
Edge function (deployed to the live project 2026-12-31, verify_jwt off because the one-time code is the authentication).
Opened from the game by `#setup=<code>`. Table `private.setup_codes` and the functions `setup_code_claim` / `setup_code_release`
come from the migration `setup_codes`; only service_role can call them. Never commit a code here.
