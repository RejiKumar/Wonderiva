# Decisions

## 2026-10-07 — Data inventory for parent accounts + child profiles

Everything the app stores, and why (design.md D4 of
`parent-account-and-child-profiles`):

| Where             | Field                         | Why                                  |
| ----------------- | ----------------------------- | ------------------------------------ |
| `auth.users`      | email                         | parent login identity                |
| `auth.users`      | password (hashed by Supabase) | parent login — never stored plainly  |
| `public.parents`  | `id`                          | ownership key ( = auth user id)      |
| `public.parents`  | `language`                    | UI language per account              |
| `public.children` | `nickname`                    | profile picker label                 |
| `public.children` | `age_range`                   | coarse age-appropriateness (4-5/6-7) |
| both tables       | `created_at`                  | ordering / support                   |

**Never collected:** child photo, child email, birthdate, address, phone,
payment details, usage analytics, device data.

**Accepted platform behaviour:** Supabase request logs (IP, timestamps) are
provider-managed; retention configured in the Supabase dashboard.
