# PD-10: what child profiles do in v1 (decision paper for the product owner)

Prepared 2026-12-09. **Nothing has been implemented or changed for this.** No child-facing profile functionality will be built until you decide.

## Decision requested
Should v1 ship with child profiles as **a list the grown-up keeps (nickname and age band, nothing reads it)**, or should the child experience start using the selected child's age band (and later language)?

## 1. Documented behaviour
| Source | What it says |
|---|---|
| `openspec/changes/parent-account-and-child-profiles` (superseded as source of truth by D-002, but the only detailed profile spec) | A parent **creates, lists and deletes** profiles holding **only nickname and age range**. **Profile editing is a non-goal** (delete and recreate). Scenarios mention a "child-facing profile picker" that lists profiles only while a parent is signed in, and that a deleted profile disappears from it |
| `docs/decisions.md` (2026-10-07, data inventory) | `children.nickname` = "profile picker label"; `children.age_range` = "coarse age-appropriateness" |
| `specs/01-requirements/requirements.md` AGE-1 | The catalogue age filter, the parents' "hide content above" setting and child profiles all use the bands 0-3, 4-6, 7-9, 10-12. It says profiles *use these bands*; it does **not** say anything reads them |
| `specs/01-requirements/requirements.md` MOD-PARENT | Parent settings are **max age band** and **content-language preference**, both device settings behind the parent gate |
| `specs/02-architecture/architecture.md` | Child state (progress, completions, playlists, drawings) is device storage only; no server PII |
| Constitution §2, §3 | Children never create accounts; no child PII beyond nickname + coarse age band |
| Your v1 scope note (2026-12-09) | Parent profile editing is an explicit v1 non-goal (recorded; applies to the profile as well) |
| Product brief (master prompt, section 1) | Lists "child-specific age and language preferences" as a core capability. **No requirement, schema column or test in the repository expresses a child-specific language** |

## 2. Current implementation
- `/parent` lists, creates (nickname, age band) and deletes profiles (`routes/ParentArea.tsx`, `lib/children.ts`). Isolation per parent is enforced by RLS and tested.
- `children` has **no language column** and the grants give **no UPDATE** (deliberately: "child profiles are not editable").
- **Nothing in the child experience reads a profile.** The profile picker the old spec mentions was part of the removed legacy home screen (D-007/D-008). The child area works without any sign-in.
- Age limiting that exists is device-wide: the parent's "hide content above" setting and the manual age filter.

## 3. Is this a documented limitation or an unresolved requirement?
**Both, and the repository does not say which.** The profile list is implemented as specified. The *use* of profiles is specified only as a picker that no longer exists, and the brief names child-specific age and language as a capability that no requirement carries. I treat it as an **unresolved product requirement**, recorded as PD-10. It is documented as a limitation in `docs/known-limitations.md` so that it is not mistaken for a defect or for a finished feature.

## 4. User impact today
- A parent who adds three children sees three names and gets **no change** in what any child sees. A parent may reasonably expect "Mia, 4-6" to make Mia's content age-appropriate. It does not; only the device-wide setting does.
- The profiles hold data (nickname, age band) that nothing uses. That is data collected without a current purpose (constitution §3, minimal data).
- A profile cannot be corrected (non-goal): a mistyped age band means delete and recreate.

## 5. Options
| | What ships | Consequences |
|---|---|---|
| **A. List only (recommended for v1)** | Profiles stay a grown-up-side list. Add a plain sentence on `/parent`: profiles do not change what is shown; the age limit is the setting on the parents page. Keep the limitation documented | No new code paths touching children's content, no new privacy surface, nothing to re-test across nine languages. Risk: parents expect more; the data is unused. Cheapest; smallest launch risk |
| **B. Remove profiles from v1** | Hide the profile section and create no new profiles; keep the table | Honest about the product, minimal data. Loses a visible feature and any future picker groundwork; needs a decision about existing rows |
| **C. Selected child sets the age band** | A picker (parent-gated switch of "who is playing"); the selected profile's band feeds the existing catalogue age filter. Selection is **device-local** | New child-facing UI, a "who is playing" state that must survive reloads and sign-out, parent-gate and focus work, new tests in nine languages and three engines. Because children never sign in, the device must hold the selected profile; sharing a device between siblings needs thought. Medium work; no schema change |
| **D. C plus a per-child language** | Adds a language to the profile | Needs a migration (new column and an UPDATE grant or a creation field), reopens "no profile editing", and mixes with the interface-language rules (PD-1 to PD-9) and the independence of interface/content/audio/subtitle language (constitution §4). Largest; **not recommended for v1** |

## 6. Recommendation
**Option A for v1, C as the first follow-up** if you want profiles to matter. Reasons: A closes the gap honestly with a sentence rather than a feature; C is the smallest *real* use and needs no schema change; D should wait until child-specific preferences are specified (nothing specifies them today).

## 7. What I will and will not do
- Will: keep the limitation visible in the records (done below), make no child-facing change.
- Will not, until you answer: add the sentence on `/parent` (it is a new string in nine languages needing review, so it waits for your option), build a picker, add a column or a grant.
