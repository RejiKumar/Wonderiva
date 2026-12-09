// Entry point of the delete-account function (ACC-5, OPS-7). All behaviour is in handler.ts, which is tested.
// The client library is pinned to an exact version: a floating "@2" would change what runs with the
// service-role key without any change in this repository. Keep it equal to the version in apps/web/package.json
// when that is upgraded, and re-read the checks of docs/release-runbook.md "delete-account".
import { createClient } from 'npm:@supabase/supabase-js@2.117.2'
import { handle } from './handler.ts'

Deno.serve((req: Request) =>
  handle(req, {
    env: (name) => Deno.env.get(name),
    createClient,
    log: (message) => console.error(message),
  }),
)
