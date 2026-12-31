# Future integrations

**Status: structure only.** No provider is connected, nothing syncs, and the app shows no integration screens. Manual tracking never depends on any of this.

## What exists

Created in `supabase/migrations/20270102000000_foundation.sql`:

| Need | Where |
| --- | --- |
| Connected accounts | `integrations`: provider, account, granted scopes |
| Status | `integrations.status`: `connected` or `needs_attention` |
| Sync history and errors | `integration_syncs`: one row per attempt, with result, count and error message |
| Last successful sync | Newest `succeeded` row in `integration_syncs`; not stored twice |
| Where a record came from | `integration_id` and `external_id` on `habit_logs` and `progress_logs`; null means entered by hand |
| No double counting | Unique `(integration_id, external_id)` |
| Disconnecting | The user deletes their `integrations` row. History goes with it; imported records stay |

Users can read and delete their own connections. Only server code can create or change them.

## How a sync should work

1. A server route starts the provider's official OAuth flow and handles the callback. It takes the user from the verified session, never from the request.
2. The server stores tokens in Supabase Vault or an equivalent. **Never in `integrations`**: the browser can read those rows.
3. A scheduled server job opens an `integration_syncs` row, fetches changes, and writes `habit_logs` or `progress_logs` with their `external_id`.
4. It closes the row as `succeeded` or `failed`. An expired or revoked grant also sets `needs_attention`.
5. Disconnecting revokes the grant with the provider and deletes the token before the row is removed.

An import must not overwrite a day the user entered by hand: `habit_logs` allows one row per habit per day, and the existing one wins.

## Before adding a provider

Get the owner's approval, then confirm from the provider's own documentation:

- An official API exists and is open to this kind of app
- How it authenticates, and the narrowest scopes that work
- Rate limits, and any review or fees
- Limits on storing or showing the data
- That the data needed is actually returned
