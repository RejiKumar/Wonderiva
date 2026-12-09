# Production reference data

**Status: prepared and tested locally. The list below is not yet approved by the product owner, and it has not been applied to any hosted project.**

The nine migrations create empty tables. With no rows in `languages`, creating content fails (`content_items_original_language_fkey`), and staff cannot add the rows through the app (`permission denied`, SEC-8). `supabase/reference/production-reference-data.sql` supplies them. It is separate from `supabase/seed.sql`, the development and demonstration seed with sample content, which **must not** be loaded into production.

## Apply
After all migrations, as the database owner: paste the **whole file** into the SQL editor, or (same line in PowerShell and POSIX shells; the password is asked for; `-X` ignores personal psql start-up settings):
```
psql -X --host <db host> --port 5432 --username <db user> --dbname postgres --password --set ON_ERROR_STOP=1 --file supabase/reference/production-reference-data.sql
```
The file is UTF-8 and sets that encoding itself. It refuses to continue if the native language names arrive garbled. If an earlier run of an older copy stored garbled names, running again does **not** repair them (the file never updates rows): compare `select code, name_native from public.languages order by sort;` with the file and correct them by hand.
Check (read-only): `9`, `12`, `17`.
```sql
select (select count(*) from public.languages) languages, (select count(*) from public.countries) countries,
       (select count(*) from public.categories) categories;
```
Rows added later by the owner raise these numbers; running the file again is itself the full check of the required rows.

## What it does and does not do
Tested in `apps/web/tests/db/referenceData.test.ts` on local Postgres (hosted: unverified):

- Inserts only missing rows. It never updates or deletes, so edits to names, order, positions or `enabled` are kept. Running it again writes nothing.
- One statement does all the work, so it commits completely or not at all, also when a tool runs the file statement by statement or carries on after errors. It changes nothing if the migrations are not all there, a required row cannot be present, a language has the wrong writing direction, a category belongs to another content type, or an English name is blank or not text.
- A required row that was deleted is **added back** on the next run. To leave something out for good, remove it from the file first.
- Creates no account, role, child profile or content, and changes no grant or policy.
- Where the development seed was already loaded it writes nothing and reports that sample content is present.

## Limits in the application (not changed by this data)
- The staff screen's "create" form has **no control for category or country**, and no screen sets cultures or topics (CMS-3 is PARTIAL). New items are saved without them unless the owner sets them in the SQL editor.
- The home page and "Explore" list **every** country in the table, including those with no published content.
- The app does not read the `languages` table or its `enabled` flag: the nine interface languages are fixed in the application.
- **Games created by staff cannot be played.** The kind of game (`game_kind`) has no form field and staff have no permission to set it; a game published without one shows its instructions and a start button that then shows nothing. Setting it needs the SQL editor.
- Category names are translated by the app from the category's code; a category added later shows its English database name in every language until the app has a translation.

## For approval **(owner)**
The values are copied from the project's existing definitions (`apps/web/src/i18n/languages.ts`, the `cat.*` interface texts, `supabase/seed/catalogue.mjs`). A test keeps them equal to those. Nothing was added or newly translated. Only English names are stored for countries and categories, as in the seed.

| Group | Included | Why it is needed | Decision wanted |
|---|---|---|---|
| Languages (9) | en, ta, ml, hi, ar (right to left), es, fr, ja, zh | the app offers exactly these; content refers to them | confirm |
| Categories (17) | story: fairy-tales, animal-tales, bedtime-stories. song: lullabies, rhymes, folk-songs. game: puzzle-games, memory-games. discovery: countries, nature, space-science, festivals. activity: drawing, crafts. memory: traditional-games, toys-and-school, grandparents | the interface has names for these; the home page asks for `festivals` | confirm or change |
| Countries (12) | IN, JP, CN, EG, KE, ES, FR, MX, BR, PE, AU, IS | the countries the project defines; used by home, Explore and the country filter. This list was chosen **for the sample catalogue** | confirm, shorten or extend |

**Not included** because nothing in the application needs them to create or publish content, and choosing them is an editorial and cultural judgement (`docs/content-readiness.md`):

- Cultures (14 in the sample catalogue): tamil, malayali, hindustani, japanese, han-chinese, arab, maasai, castilian, french, mexican, brazilian, quechua, aboriginal-australian, icelandic.
- Topics (14 in the sample catalogue): animals, friendship, kindness, courage, nature, family, sea, sky, music, numbers, colours, food, seasons, home.

If either is approved, add it to the SQL file and to its test.
