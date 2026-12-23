// Whose key it is (DESIGN.md → First start): the services SillyTavern connects to with a key, as people know them, and what
// their keys look like. Plain data and functions, tested by tests/check.mjs.

/** `id` is SillyTavern's name for it; `site` is where its keys are made. */
export type Provider = { id: string; name: string; site: string; keys?: RegExp };

export const PROVIDERS: Provider[] = [
    { id: 'openrouter', name: 'OpenRouter', site: 'https://openrouter.ai/keys', keys: /^sk-or-/ },
    { id: 'makersuite', name: 'Google AI Studio', site: 'https://aistudio.google.com/apikey', keys: /^(AIza|AQ\.)/ },
    { id: 'claude', name: 'Claude', site: 'https://platform.claude.com/settings/keys', keys: /^sk-ant-/ },
    { id: 'openai', name: 'OpenAI', site: 'https://platform.openai.com/api-keys', keys: /^sk-(proj|svcacct|admin)-/ },
    { id: 'deepseek', name: 'DeepSeek', site: 'https://platform.deepseek.com/api_keys', keys: /^sk-[0-9a-f]{32}$/ },
    { id: 'nanogpt', name: 'NanoGPT', site: 'https://nano-gpt.com/api', keys: /^sk-nano-/ },
    { id: 'xai', name: 'xAI (Grok)', site: 'https://console.x.ai', keys: /^xai-/ },
    { id: 'groq', name: 'Groq', site: 'https://console.groq.com/keys', keys: /^gsk_/ },
    { id: 'mistralai', name: 'Mistral', site: 'https://console.mistral.ai/api-keys' },
    { id: 'zai', name: 'Z.AI (GLM)', site: 'https://z.ai/manage-apikey/apikey-list' },
    { id: 'moonshot', name: 'Moonshot (Kimi)', site: 'https://platform.moonshot.ai/console/api-keys' },
    { id: 'chutes', name: 'Chutes', site: 'https://chutes.ai/app/api', keys: /^cpk_/ },
    { id: 'fireworks', name: 'Fireworks', site: 'https://app.fireworks.ai/settings/users/api-keys', keys: /^fw_/ },
    { id: 'perplexity', name: 'Perplexity', site: 'https://www.perplexity.ai/settings/api', keys: /^pplx-/ },
];

export const provider = (id: string) => PROVIDERS.find(item => item.id === id);

/** What was pasted, without the spaces, quotes and line breaks that come along with it. */
export const cleanKey = (text: string) => text.replace(/[\s"'`​]+/g, '').replace(/^Bearer/i, '');

/** Whose key it is by its look, or '' when it could be anybody's. */
export const ownerOf = (key: string) => PROVIDERS.find(item => item.keys?.test(cleanKey(key)))?.id ?? '';

/** Programs that run an AI on a computer, and the address each one listens on. They all speak the same way there. */
export const PROGRAMS = [
    { name: 'KoboldCpp', port: 5001 },
    { name: 'LM Studio', port: 1234 },
    { name: 'Ollama', port: 11434 },
    { name: 'llama.cpp', port: 8080 },
    { name: 'Text Generation WebUI', port: 5000 },
];

/** An address as people type it ("192.168.1.5:1234"), as SillyTavern needs it; '' when it cannot be one. */
export function fullAddress(typed: string) {
    const text = typed.trim();
    // Chrome takes spaces in an address and turns them into %20.
    if (!text || /\s/.test(text)) return '';
    try {
        const url = new URL(/^https?:\/\//i.test(text) ? text : `http://${text}`);
        const path = url.pathname.replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/, '');
        return `${url.origin}${path || '/v1'}`;
    } catch {
        return '';
    }
}
