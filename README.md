# CR8 Trading
Trading journal and performance platform for CR8 students. Plain HTML, CSS and JavaScript on Vercel, with Supabase for data. There is no build step.

- `index.html` page, `app.css` styles
- `js/calc.js` every calculation, `js/data.js` database and market data, `js/ui.js` charts and navigation, `js/pages.js` student pages, `js/admin.js` mentor admin
- `docs/calculations.md` what each number means
- `api/keepalive.js` daily call that stops the free database from pausing

- `db/` the database changes, in the order they were applied

Test the calculations: `node --test tests/calc.test.js`
