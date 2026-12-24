// The step between Ko-fi and GitHub: a Cloudflare Worker (setup: docs/supporters.md). Ko-fi tells it about each payment;
// it passes on the name, and only the name, when the supporter left "public" on. It keeps and logs nothing.
// Secrets: KOFI_TOKEN (Ko-fi's verification token), GITHUB_TOKEN (may write to this repository's contents, nothing else).
// Variable: REPO, such as "someone/their-repo".
export default {
    async fetch(request, env) {
        if (request.method !== 'POST') return new Response('Ko-fi to GitHub', { status: 200 });
        let payment;
        try {
            payment = JSON.parse((await request.formData()).get('data'));
        } catch {
            return new Response('Not from Ko-fi', { status: 400 });
        }
        if (!env.KOFI_TOKEN || payment?.verification_token !== env.KOFI_TOKEN) return new Response('Not from Ko-fi', { status: 401 });
        const name = typeof payment.from_name === 'string' ? payment.from_name.slice(0, 100) : '';
        if (payment.is_public !== true || !name || !['Donation', 'Subscription'].includes(payment.type)) return new Response('Nothing to add');
        const answer = await fetch(`https://api.github.com/repos/${env.REPO}/dispatches`, {
            method: 'POST',
            headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${env.GITHUB_TOKEN}`, 'User-Agent': 'kofi-supporters', 'Content-Type': 'application/json' },
            body: JSON.stringify({ event_type: 'supporter', client_payload: { name } }),
        });
        return new Response(answer.ok ? 'Added' : 'GitHub did not take it', { status: answer.ok ? 200 : 502 });
    },
};
