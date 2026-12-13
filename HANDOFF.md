# Paste this into the new chat (attach leadfinder-ai.zip)

Continue building LeadFinder AI from the attached zip (my private GitHub repo DonnieCollins08/leadfinder-ai). Read DEVELOPMENT_STATUS.md first; the original spec is in docs/MASTER_PROMPT.md. Don't ask me anything unless it's a credential.

Decisions already made:
- Target list = cold-call prospects only: businesses with a phone number and NO website listed. Nationwide (all US states).
- Pricing: Free (3 leads/day) · Pro $19.99/mo marked "Best value" · Business $29.99/mo (Pro + hourly re-checks + priority support).
- No deploys or live payments without my OK. Stripe test mode only.

Do now, in order:
1. Unzip, `npm install`, start the local DB (`npm run db:dev`), run migrations, and confirm `npm test` passes.
2. Push the code to my repo (main branch). Don't touch my "demos" repo.
3. If the nationwide GitHub Action has finished, fetch the `data` branch and import it with `npm run data:import` (cold-call filter is on by default).
4. Redesign the whole UI using the 21st.dev plugin (search + get_component). Make it look like a real dev team built it (Linear/Attio/Apollo quality), not AI-generic. Keep every data-testid and label so the Playwright tests still pass; re-run them.
5. Send me before/after screenshots (desktop + phone), then a zip and a short summary.

I'm on my phone, so keep updates short.
