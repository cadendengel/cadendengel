# Caden Dengel, software engineer and QA

**[cadendengel.com](https://cadendengel.com)**

I build full-stack web apps, the infrastructure that runs them, and the software factory that ships them. I also do QA, so I test my own work the way a user would try to break it.

## My software factory

I designed and built a system that takes a request from an idea to a live release. I run my own projects on it.

- **Plan:** each request becomes a card on a Kanban board, with a spec and acceptance criteria.
- **Build:** automated workers on two PCs claim cards, write the change and open a pull request.
- **Test:** a separate QA worker checks every criterion, then tries to prove the change wrong.
- **Release:** changes that pass go live in a daily release, and the factory watches the deploy.

It's written in Python. I set the rules, make the calls and fix the factory when it gets something wrong.

## Projects

- **[cadendengel.com](https://github.com/cadendengel/cadendengel)**: my portfolio. React and Vite on S3 and CloudFront, with a Cloudflare Worker visit counter.
- **[CaughtOnDash](https://github.com/cadendengel/CaughtOnDash)**: a dashcam upload and feed app. Django, Supabase PostgreSQL and Vite.
- **[Meal Prep Pantry](https://github.com/cadendengel/meal-prep-pantry)**: a meal builder that tracks macros and cost.
- **[FiberSync](https://github.com/cadendengel/FiberSync)**: a real-time chat app with channels and DMs. Built with two classmates.

## Skills

JavaScript, React, Vite, Python, Django, Flask, Node.js, MongoDB, PostgreSQL, Vitest, Playwright, Pytest, AWS (S3, CloudFront), Cloudflare Workers, GitHub Actions

## Contact

Use the [contact section](https://cadendengel.com/#contact) on my site, or find me on [LinkedIn](https://linkedin.com/in/cadendengel).

---

The code for my site is in [client/](client/) and [infrastructure/](infrastructure/). © 2026 Caden Dengel. All Rights Reserved. [Full terms](client/README.md#license).
