# When something goes wrong

Every unexpected failure gets a short reference, such as `K7PQ2M`. The same one is in three places:

1. **On the screen**, after what couldn't be done and why.
2. **In Settings → Problems**, kept for 30 days, with technical details and a copy button.
3. **In the server's log** (Railway → the web service → Logs), at the start of the line. Search for it.

A failed page shows Next's own number instead of six letters; it works the same way.

If the database is what failed, only the screen and the log have it.

## Reading the details

| Says | Look at |
|---|---|
| The database is missing an update | Run `node scripts/db/migrate.mjs` against the shared database |
| A server it depends on can't be reached | The error code and host in the details: Postgres, Supabase, IBKR or an AI service |
| Body's server can't be reached / ran into a problem | The Vitals `api` service's own log at the same time; the details name the request |
| Body's server answered in a form this app doesn't know | The two services are on different versions; the details name the field |
| The AI service refused this server's key | The provider's key on the web service |
| The AI service is out of credit | The provider's balance. For OpenRouter, openrouter.ai → Credits |
| The AI service no longer offers this model | The model chosen in Settings. OpenRouter retires models without notice |

"… didn't answer, so Claude did" means the chosen model refused and Claude wrote the answer instead. To ask every
provider at once why it refuses, run `node scripts/check-ai.mjs` where the web service's keys are set. It prints no
keys and costs a fraction of a cent.

When the server starts it logs a `[setup]` line for each feature that a missing setting turns off.

## For code

- A server action: `runAction` in `src/lib/problems/action.ts`. What a person can fix comes back as it is.
- Any other server catch: `failed(…)` when someone sees the message, `report(…)` when they don't.
- In the browser: `toast.failure(err, "Couldn't …")` from `@/lib/toast`, or `useSave` beside a form.
  Use `toast.warning` for something to fill in; it isn't recorded.
- Scheduled jobs file a person's own failure under that person. A job that fails as a whole also fails its
  GitHub Actions run, whose log has the reference.

Details never include database values, email addresses, tokens or long numbers
(`src/lib/problems/describe.ts`). Keep it that way when adding to them.
