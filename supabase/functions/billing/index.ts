// Entry point of the billing function (SUB-8..SUB-12, D-082). All behaviour is in handler.ts, which is tested.
// The client library is pinned to an exact version, as in delete-account: a floating "@2" would change what runs
// with the service-role key without any change in this repository.
//
// Deploy with --no-verify-jwt: Stripe calls /webhook with no Supabase token, and its own signature is what is
// checked there. /checkout and /portal check the caller's token themselves. Owner-gated: docs/deployment.md.
import { createClient } from 'npm:@supabase/supabase-js@2.117.2'
import { handle } from './handler.ts'

Deno.serve((req: Request) =>
  handle(req, {
    env: (name) => Deno.env.get(name),
    createClient,
    fetch: (url, init) => fetch(url, init),
    now: () => Math.floor(Date.now() / 1000),
    log: (message) => console.error(message),
  }),
)
