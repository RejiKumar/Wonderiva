// The request handling of the delete-account function (ACC-5, OPS-7), kept free of Deno globals and of any
// import by address so that it can be tested in Node. index.ts supplies the real client and environment.
//
// design.md D5: deletes only the caller's own auth user (the `sub` of the session token). The `parents`,
// `children` and `user_roles` rows go with it through their foreign keys (on delete cascade).

export interface ClientLike {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null }
      error: unknown
    }>
    admin: {
      deleteUser(id: string): Promise<{ error: { message: string } | null }>
    }
  }
}

export interface Dependencies {
  env(name: string): string | undefined
  createClient(
    url: string,
    key: string,
    options?: Record<string, unknown>,
  ): ClientLike
  /** Server-side log only. Nothing logged here is sent to the caller. */
  log(message: string): void
}

// Any origin may call, because the credential is the bearer token in the Authorization header, not a cookie:
// a page on another origin has no token of its own to send. Narrow this to the production origin once it is known.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(
  body: unknown,
  status: number,
  extra: HeadersInit = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extra },
  })
}

export async function handle(
  req: Request,
  deps: Dependencies,
): Promise<Response> {
  if (req.method === 'OPTIONS')
    return new Response('ok', { headers: corsHeaders })
  // Deleting an account is a POST. Any other method, including a plain GET with a token, does nothing.
  if (req.method !== 'POST')
    return json({ error: 'Method not allowed' }, 405, {
      Allow: 'POST, OPTIONS',
    })

  const authHeader = req.headers.get('Authorization') ?? ''
  if (!/^Bearer\s+\S+$/i.test(authHeader))
    return json({ error: 'Unauthorized' }, 401)

  const supabaseUrl = deps.env('SUPABASE_URL')
  const anonKey = deps.env('SUPABASE_ANON_KEY')
  const serviceKey = deps.env('SUPABASE_SERVICE_ROLE_KEY')
  // Which one is missing is not said to the caller.
  if (!supabaseUrl || !anonKey || !serviceKey) {
    deps.log('delete-account: the function environment is incomplete')
    return json({ error: 'Server is not configured' }, 500)
  }

  try {
    // Validates the session token with the caller's own credentials: only the signed-in parent can delete
    // their own account, never anyone else's. The user is taken from the token, never from the request body.
    const caller = deps.createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data, error } = await caller.auth.getUser()
    if (error || !data.user) return json({ error: 'Unauthorized' }, 401)

    const admin = deps.createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false },
    })
    const { error: deleteError } = await admin.auth.admin.deleteUser(
      data.user.id,
    )
    if (deleteError) {
      // The detail stays in the server log; the caller gets a fixed sentence.
      deps.log(`delete-account: deleteUser failed: ${deleteError.message}`)
      return json({ error: 'Could not delete the account' }, 500)
    }
    return json({ ok: true }, 200)
  } catch (error) {
    deps.log(
      `delete-account: unexpected failure: ${error instanceof Error ? error.message : 'unknown'}`,
    )
    return json({ error: 'Could not delete the account' }, 500)
  }
}
