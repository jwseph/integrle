# Integrle - Integral Wordle

**Play now:** [https://integrle.pages.dev/](https://integrle.pages.dev/)

Integrle - Integral Wordle is a free daily calculus puzzle.
Every day features a new indefinite integral to solve, with instant verification powered by Desmos.

## How to Play

1. Solve the daily integral displayed at the top of the page.
2. Enter your antiderivative after `F(x)=` in the Desmos calculator. Puzzles before December 13, 2026 retain the original `g(x) = d/dx (...)` entry format.
3. Integrle plots and compares the derivative of your answer against the original integrand `f(x)`. The antiderivative itself is not plotted.
4. When the graphs match, your streak and completion badge are saved for the day.

## Features

- **New integral every day:** Daily problems sourced from [@integralsforyou](https://www.instagram.com/integralsforyou/).
- **Interactive Desmos graphing:** Graph and differentiate your antiderivative directly in the browser.
- **Progress tracking:** View your daily completion history in the Stats modal and click any past date to view or retry that day's integral.
- **Static hosting:** Play as a guest with local progress, or sign in with Google under Settings to sync progress, calculator state, and preferences through Firebase.

## More Daily Math

Check out [Daily Olympiad](https://dailyolympiad.vercel.app/) for daily math olympiad problems.

## Local Development

Serve the directory with any static file server, such as `python -m http.server 8000`, and open `http://localhost:8000`. Google sign-in needs HTTP/HTTPS, not a `file://` URL.

## Accounts and progress

Google sign-in uses Daily Olympiad's Firebase project (`dailyolympiad`) and the same Firebase user identity. Each site has its own sign-in session. Integrle stores its data under `integrle/users/{uid}` in the shared Realtime Database: completion history in `daysCompleted`, per-day calculator state in `expressionsByDay`, and preferences in `preferences`. Daily Olympiad's data remains separate.

Signing in automatically merges this browser's guest history, calculator state, and preferences into the account. Completed days always win over incomplete days, and completed answers take precedence over drafts. Accounts have separate local caches. Drafts, completed answers, graph state, dark theme, and the How to Play seen preference sync. Completed days merge; equally complete calculator records and preferences use the most recent edit, resolved with database transactions. Sync runs on sign-in, shortly after edits, when returning to the tab, and when connectivity returns. Failed uploads remain locally available for retry. Normal syncing displays no status text; errors appear only when needed.

`integrle.rules.json` contains the rules for the `integrle` namespace. The full shared rules source is `../dailyolympiad/database.rules.json`; preserve all other namespaces when updating it. Rules restrict reads and writes to the owning account, with Google sign-in required for writes and date-keyed `true` values for completions. These are personal, client-reported completions, not verified scores.

The Firebase authorized domains include `integrle.pages.dev` and `localhost`. Add any future custom domain in Firebase Authentication before using sign-in there. The web Firebase configuration is public; never put service-account credentials in this site.

Run the account isolation, merge, and onboarding checks with `node --test tests/account.test.cjs`.
