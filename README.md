# Integrle - Integral Wordle

**Play now:** [https://integrle.pages.dev/](https://integrle.pages.dev/)

Integrle is a free daily integral Wordle-style calculus puzzle.
Every day features a new indefinite integral to solve, with instant verification powered by Desmos.

## How to Play

1. Solve the daily integral displayed at the top of the page.
2. Enter your antiderivative inside the parentheses of `g(x) = d/dx (...)` in the Desmos calculator.
3. Integrle numerically compares `g(x)` against the original integrand `f(x)` across the domain.
4. When the graphs match, your streak and completion badge are saved for the day.

## Features

- **New integral every day:** Daily problems sourced from [@integralsforyou](https://www.instagram.com/integralsforyou/).
- **Interactive Desmos graphing:** Graph and differentiate your antiderivative directly in the browser.
- **Progress tracking:** View your daily completion history in the Stats modal and click any past date to view or retry that day's integral.
- **Zero backend required:** Runs as a static site with progress saved locally in `localStorage`.

## More Daily Math

Check out [Daily Olympiad](https://dailyolympiad.vercel.app/) for daily math olympiad problems.

## Local Development

Open `index.html` in a browser or serve the directory with any static file server.
