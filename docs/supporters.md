# The Supporters list

The README thanks the people who support Pocket Tavern on [Ko-fi](https://ko-fi.com/brabro). There are two ways to keep that list, and both can be used together.

## By hand

On GitHub: **Actions → Supporters → Run workflow**, type the name, and press **Run workflow**. Tick **Take this name off the list** to remove one. The README changes about half a minute later.

## By itself

Ko-fi can tell a web address about each payment, but it cannot sign in to GitHub, so a small free Cloudflare Worker passes the name on. Set it up once, in about ten minutes:

1. **GitHub token.** GitHub → **Settings → Developer settings → Fine-grained tokens → Generate new token**. Choose **Only select repositories** and pick this one. Under permissions, set **Contents** to **Read and write**, and nothing else. Copy the token.
2. **Ko-fi token.** Ko-fi → **Settings → API** → **Advanced**. Copy the **verification token**.
3. **Worker.** On [Cloudflare](https://dash.cloudflare.com), create a Worker, replace its code with [`.github/supporters/relay.js`](../.github/supporters/relay.js), and deploy it.
4. **Its settings.** In the Worker's **Settings → Variables and Secrets**, add the secrets `KOFI_TOKEN` and `GITHUB_TOKEN` with the two tokens, and the variable `REPO` with `brabro1/SillyTavern-PocketTavern`.
5. **Connect them.** Paste the Worker's address into Ko-fi's **Settings → API → Webhook URL**, press **Update**, then send Ko-fi's test payment. Take the test name off by hand afterwards.

Keep both tokens in Cloudflare only. Never put them in this repository, an issue or a chat.

## What is shown

- Only the name, and only when the supporter left their payment public on Ko-fi. The amount, message and email never leave the Worker.
- Nameless payments, shop orders and commissions are left out.
- Links, mentions and symbols are taken out of names. A rude name can still get through, so look now and then.
- Someone who would rather not be listed can ask, and is taken off by hand.
