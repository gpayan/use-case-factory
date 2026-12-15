// End-to-end: a member submits, an admin takes it through every step, the tool reports usage, the dashboard adds up.
const { chromium } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const out = process.env.SHOTS_DIR || require('os').tmpdir();
const TITLE = 'E2E alt text for article images ' + Date.now();
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const login = async (email) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => m.type() === 'error' && !/401/.test(m.text()) && errors.push(m.text()));
    await page.goto(BASE);
    await page.getByRole('button', { name: new RegExp(email) }).click();
    await page.waitForURL('**/ideas');
    return page;
  };
  const step = (s) => console.log('✓', s);

  // --- Member submits -----------------------------------------------------
  const member = await login('ines.dubois@example.com');
  assert.equal(await member.getByText('Admin', { exact: true }).count(), 0);
  await member.getByRole('button', { name: 'New use-case' }).click();
  await member.getByRole('button', { name: 'Submit use-case' }).click();          // empty -> validation
  await member.getByText('Give it a short name').waitFor();
  await member.getByLabel('Name').fill(TITLE);
  await member.getByLabel('Pain point or current process').fill('Editors write alt text for every image by hand and often skip it.');
  await member.getByLabel('Entity').fill('AlloCiné');
  await member.getByRole('radio', { name: 'Publishing' }).click();
  await member.getByLabel('Time each time').fill('3');
  await member.getByLabel('How often').fill('800');
  await member.getByText('40 h a month').waitFor();
  await member.getByRole('radiogroup', { name: 'Speed' }).getByRole('radio', { name: 'High' }).click();
  await member.getByRole('button', { name: 'Submit use-case' }).click();
  await member.getByText('Use-case submitted').waitFor();
  await member.getByRole('button', { name: TITLE, exact: true }).waitFor();
  step('member submitted a use-case');
  // Members see no admin controls.
  assert.equal(await member.getByRole('button', { name: 'Qualify' }).count(), 0);
  await member.getByRole('button', { name: TITLE, exact: true }).click();
  await member.getByRole('dialog').getByRole('button', { name: 'Edit' }).waitFor();   // own idea is editable
  assert.equal(await member.getByRole('dialog').getByRole('button', { name: /Move to/ }).count(), 0);
  await member.screenshot({ path: `${out}/member-drawer.png` });
  step('member sees no admin controls, can edit own idea');
  // ...and the API refuses them too.
  const list = await (await member.request.get(`${BASE}/api/use-cases?stage=identified`)).json();
  const id = list.find(u => u.title === TITLE).id;
  assert.equal((await member.request.post(`${BASE}/api/use-cases/${id}/transition`, { data: { to_stage: 'qualification' } })).status(), 403);
  step('API refuses a member moving a use-case');

  // --- Admin: ideas -> qualification -----------------------------------------
  const admin = await login('camille.laurent@example.com');
  const row = (page) => page.locator('tr, li, .rounded-2xl').filter({ has: page.getByRole('button', { name: TITLE, exact: true }) }).last();
  await row(admin).getByRole('button', { name: 'Qualify' }).click();
  await admin.getByText(/moved to Qualification/).waitFor();
  await admin.getByRole('link', { name: /Qualification/ }).click();
  await admin.getByRole('button', { name: TITLE, exact: true }).click();
  const d = admin.getByRole('dialog');
  // Not ready yet: the next step is blocked and says why.
  await d.getByText('Link the SOP Google Doc · Quantify the expected ROI').waitFor();
  assert.ok(await d.getByRole('button', { name: 'Move to prioritization' }).isDisabled());
  await d.getByPlaceholder('https://docs.google.com/document/d/…').fill('https://docs.google.com/document/d/e2e-doc/edit');
  await d.getByPlaceholder('https://docs.google.com/document/d/…').blur();
  await d.getByRole('link', { name: /Open the SOP in Google Docs/ }).waitFor();
  const field = (label) => d.locator('label').filter({ hasText: new RegExp('^' + label) }).locator('input');
  await field('Hours saved').fill('30'); await field('Hours saved').blur();
  await d.getByRole('button', { name: /Use the value of the time saved: €1,350/ }).click();
  await field('Time saved per run').fill('3'); await field('Time saved per run').blur();
  await d.getByText('Ready for Prioritization.').waitFor();
  await admin.screenshot({ path: `${out}/e2e-qualified.png` });
  await d.getByRole('button', { name: 'Move to prioritization' }).click();
  await admin.getByText(/moved to Prioritization/).waitFor();
  step('admin qualified it (SOP link + numbers) and moved it on');

  // --- prioritization -> development ---------------------------------------------
  await d.getByRole('radiogroup', { name: 'Priority' }).getByRole('radio', { name: 'P1' }).click();
  await d.getByText('Set a target month').waitFor();
  await d.locator('select').selectOption({ index: 2 });
  await d.getByText('Ready for Development.').waitFor();
  await d.getByRole('button', { name: 'Start development' }).click();
  await admin.getByText(/moved to Development/).waitFor();
  step('admin prioritized it and started development');

  // --- development: milestone, testing, deploy --------------------------------------
  await d.getByLabel('Milestone name').fill('Prototype');
  await d.getByLabel('Due date').fill('2027-01-15');
  await d.getByRole('button', { name: 'Add' }).click();
  await d.getByRole('checkbox', { name: 'Prototype done' }).click();
  await d.getByRole('button', { name: 'Start testing' }).click();
  const t = admin.getByRole('dialog', { name: 'Start testing' });
  assert.ok(await t.getByRole('button', { name: 'Start testing' }).isDisabled());   // testers required
  await t.getByLabel('Add a tester').fill('Inès Dubois');
  await t.getByLabel('Add a tester').press('Enter');
  await t.getByRole('button', { name: 'Start testing' }).click();
  await admin.getByText(/is now in testing/).waitFor();
  await d.getByRole('button', { name: 'Mark as deployed' }).click();
  await admin.getByText(/moved to Deployed/).waitFor();
  step('admin added a milestone, named testers, deployed');

  // --- deployed: API key + ingestion + dashboard --------------------------------------
  await d.getByRole('button', { name: 'Create API key' }).click();
  const key = (await d.locator('pre').first().innerText()).trim();
  assert.ok(key.startsWith('ucf_'));
  const before = await (await admin.request.get(`${BASE}/api/dashboard/summary`)).json();
  const r = await admin.request.post(`${BASE}/api/ingest/events`, {
    headers: { 'X-API-Key': key },
    data: { events: [{ user: 'a@example.com', runs: 40, token_cost: 2 }, { user: 'b@example.com', runs: 20, token_cost: 1 }] },
  });
  assert.equal(r.status(), 202);
  const after = await (await admin.request.get(`${BASE}/api/dashboard/summary`)).json();
  assert.equal(after.totals.runs - before.totals.runs, 60);
  assert.equal(after.totals.projects_live, before.totals.projects_live);
  const mine = after.projects.find(p => p.title === TITLE);
  assert.equal(mine.unique_users, 2);
  assert.equal(mine.hours_saved, 3);                      // 60 runs x 3 min
  assert.equal(Math.round(mine.gains), 135);              // 3 h x 45
  assert.equal(Math.round((mine.net_gain) * 100), 13200); // minus 3 of token cost
  step('ingestion API accepted events; dashboard totals add up');

  await admin.keyboard.press('Escape');
  await admin.getByRole('link', { name: /Deployed/ }).click();
  await admin.getByRole('radio', { name: 'This month' }).click();
  const tr = admin.locator('tr').filter({ hasText: TITLE });
  await tr.getByText('€135').waitFor();
  await admin.screenshot({ path: `${out}/e2e-dashboard.png`, fullPage: true });
  // Manual figures: add revenue for this month.
  await tr.getByRole('button', { name: TITLE, exact: true }).click();
  await d.getByRole('button', { name: /^Edit [A-Z][a-z]{2} \d{4}$/ }).first().click();
  const m = admin.getByRole('dialog', { name: /Figures for/ });
  await m.locator('label').filter({ hasText: 'Revenue generated' }).locator('input').fill('1000');
  await m.getByRole('button', { name: 'Save figures' }).click();
  await admin.getByText(/Figures for .* saved/).waitFor();
  await d.getByText('€1,135').waitFor();
  step('manual monthly figures are added to the gains');

  // --- clean up: the admin deletes the test use-case --------------------------------------
  await d.getByRole('button', { name: 'More actions' }).click();
  await admin.getByRole('menuitem', { name: 'Delete…' }).click();
  await admin.getByRole('button', { name: 'Delete for everyone' }).click();
  await admin.getByText('Use-case deleted').waitFor();
  assert.equal((await admin.request.get(`${BASE}/api/use-cases/${id}`)).status(), 404);
  step('admin deleted the test use-case');

  assert.deepEqual(errors, [], 'browser console errors: ' + errors.join('\n'));
  console.log('ALL GOOD');
  await browser.close();
})().catch(async (e) => { console.error('FAILED:', e.message.split('\n').slice(0, 12).join('\n')); process.exit(1); });
