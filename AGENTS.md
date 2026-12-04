<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- The menu is read from Neon Postgres through server functions in `src/backend/`; writes require `ADMIN_PASSWORD`, so the public never gets write access. Keep `DATABASE_URL` server-only.
- Keep the Pizzas MG visual roles in `src/styles.css` and share them through UI component variants; this preserves consistent styling across menu and editing controls.
- Keep menu sample data, header, introduction, category listing, and edit dialog in separate `src/features/menu/` modules while the index route owns UI state; this makes each section easy to edit without changing its persistence behavior.
