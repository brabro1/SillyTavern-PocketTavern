// Official SillyTavern REST API adapters for Pocket Sync (AGENTS.md → Rule 1: User data is sacred).
// Reads and writes characters, chats, groups, lorebooks, presets, themes, quick replies, personas,
// settings, and backgrounds ONLY through SillyTavern's own local /api/* endpoints with its CSRF headers.
// Never touches files directly, never touches secrets.json, and never auto-deletes user data.
import { base64ToBytes, bytesToBase64, contentHash } from './crypto.js';

const MAX_BG_BYTES = 6 * 1024 * 1024; // 6 MB cap per background image to keep cloud sync fast.

const PRESET_SOURCES = [
    { apiId: 'openai', namesKey: 'openai_setting_names', listKey: 'openai_settings' },
    { apiId: 'textgenerationwebui', namesKey: 'textgenerationwebui_preset_names', listKey: 'textgenerationwebui_presets' },
    { apiId: 'novel', namesKey: 'novelai_setting_names', listKey: 'novelai_settings' },
    { apiId: 'kobold', namesKey: 'koboldai_setting_names', listKey: 'koboldai_settings' },
];
const OBJECT_PRESET_SOURCES = [
    { apiId: 'instruct', key: 'instruct' },
    { apiId: 'context', key: 'context' },
    { apiId: 'sysprompt', key: 'sysprompt' },
    { apiId: 'reasoning', key: 'reasoning' },
];

function authHeaders(ctx, json = true) {
    const base = typeof ctx?.getRequestHeaders === 'function' ? ctx.getRequestHeaders() : {};
    if (json) return { 'Content-Type': 'application/json', ...base };
    const copy = { ...base };
    delete copy['Content-Type'];
    delete copy['content-type'];
    return copy;
}

async function postJson(ctx, url, body = {}) {
    const res = await fetch(url, {
        method: 'POST',
        headers: authHeaders(ctx, true),
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`SillyTavern ${url} failed (HTTP ${res.status})`);
    const text = await res.text();
    if (!text) return null;
    try { return JSON.parse(text); } catch { return text; }
}

function stableJson(obj) {
    return JSON.stringify(obj);
}

/**
 * Collects a snapshot of local SillyTavern items for the enabled categories.
 * Returns a Map of `itemKey -> { key, kind, folder, meta, hash, updatedAt, loadPayload }`.
 * Heavy binary payloads (character PNGs, avatars, backgrounds) are lazy-loaded only when uploading!
 */
export async function scanLocalItems(ctx, categories, onProgress) {
    const items = new Map();
    const step = label => onProgress?.(label);

    // 1. Settings, Presets, Themes & Quick Replies (all returned in one official /api/settings/get call!)
    let settingsBundle = null;
    if (categories.settings || categories.presets) {
        step('Scanning settings & presets…');
        settingsBundle = await postJson(ctx, '/api/settings/get', {});
    }

    if (categories.settings && settingsBundle?.settings) {
        let parsed = settingsBundle.settings;
        if (typeof parsed === 'string') {
            try { parsed = JSON.parse(parsed); } catch { parsed = null; }
        }
        if (parsed && typeof parsed === 'object') {
            const payload = JSON.stringify({ kind: 'settings', data: parsed });
            const hash = await contentHash(payload);
            items.set('settings:main', {
                key: 'settings:main',
                kind: 'settings',
                folder: 'settings',
                hash,
                updatedAt: Date.now(),
                loadPayload: async () => payload,
            });
        }
    }

    if (categories.presets && settingsBundle) {
        for (const src of PRESET_SOURCES) {
            const names = Array.isArray(settingsBundle[src.namesKey]) ? settingsBundle[src.namesKey] : [];
            const list = Array.isArray(settingsBundle[src.listKey]) ? settingsBundle[src.listKey] : [];
            for (let i = 0; i < names.length && i < list.length; i++) {
                const name = String(names[i] ?? '').trim();
                if (!name) continue;
                let preset = list[i];
                if (typeof preset === 'string') {
                    try { preset = JSON.parse(preset); } catch { continue; }
                }
                if (!preset || typeof preset !== 'object') continue;
                const key = `preset:${src.apiId}:${name}`;
                const payload = stableJson({ kind: 'preset', apiId: src.apiId, name, preset });
                items.set(key, {
                    key,
                    kind: 'presets',
                    folder: 'presets',
                    hash: await contentHash(payload),
                    updatedAt: Date.now(),
                    loadPayload: async () => payload,
                });
            }
        }
        for (const src of OBJECT_PRESET_SOURCES) {
            const list = Array.isArray(settingsBundle[src.key]) ? settingsBundle[src.key] : [];
            for (const preset of list) {
                const name = String(preset?.name ?? '').trim();
                if (!name) continue;
                const key = `preset:${src.apiId}:${name}`;
                const payload = stableJson({ kind: 'preset', apiId: src.apiId, name, preset });
                items.set(key, {
                    key,
                    kind: 'presets',
                    folder: 'presets',
                    hash: await contentHash(payload),
                    updatedAt: Date.now(),
                    loadPayload: async () => payload,
                });
            }
        }
        for (const theme of (Array.isArray(settingsBundle.themes) ? settingsBundle.themes : [])) {
            const name = String(theme?.name ?? '').trim();
            if (!name) continue;
            const key = `theme:${name}`;
            const payload = stableJson({ kind: 'theme', name, theme });
            items.set(key, {
                key,
                kind: 'presets',
                folder: 'themes',
                hash: await contentHash(payload),
                updatedAt: Date.now(),
                loadPayload: async () => payload,
            });
        }
        for (const qr of (Array.isArray(settingsBundle.quickReplyPresets) ? settingsBundle.quickReplyPresets : [])) {
            const name = String(qr?.name ?? '').trim();
            if (!name) continue;
            const key = `qr:${name}`;
            const payload = stableJson({ kind: 'qr', name, qr });
            items.set(key, {
                key,
                kind: 'presets',
                folder: 'qr',
                hash: await contentHash(payload),
                updatedAt: Date.now(),
                loadPayload: async () => payload,
            });
        }
    }

    // 2. Lorebooks (World Info)
    if (categories.lorebooks) {
        step('Scanning lorebooks…');
        const list = await postJson(ctx, '/api/worldinfo/list', {}).catch(() => []);
        for (const entry of (Array.isArray(list) ? list : [])) {
            const name = String(entry?.file_id || entry?.name || '').trim();
            if (!name) continue;
            const data = await postJson(ctx, '/api/worldinfo/get', { name }).catch(() => null);
            if (!data || typeof data !== 'object' || !('entries' in data)) continue;
            const key = `wi:${name}`;
            const payload = stableJson({ kind: 'lorebook', name, data });
            items.set(key, {
                key,
                kind: 'lorebooks',
                folder: 'lorebooks',
                hash: await contentHash(payload),
                updatedAt: Date.now(),
                loadPayload: async () => payload,
            });
        }
    }

    // 3. Characters & their Chats
    let characters = [];
    if (categories.characters || categories.chats) {
        step('Scanning characters…');
        const allChars = await postJson(ctx, '/api/characters/all', {}).catch(() => []);
        characters = Array.isArray(allChars) ? allChars : [];
    }

    if (categories.characters) {
        for (const ch of characters) {
            const avatar = String(ch?.avatar ?? '').trim();
            if (!avatar || !avatar.toLowerCase().endsWith('.png')) continue;
            // Fingerprint metadata + create/edit timestamps + image size via fast JSON fingerprint.
            const fingerprint = stableJson({
                avatar,
                name: ch.name,
                description: ch.description,
                personality: ch.personality,
                scenario: ch.scenario,
                first_mes: ch.first_mes,
                mes_example: ch.mes_example,
                data: ch.data,
                fav: ch.fav,
                date_added: ch.date_added,
                chat_size: ch.chat_size ? 1 : 0,
            });
            const key = `char:${avatar}`;
            items.set(key, {
                key,
                kind: 'characters',
                folder: 'characters',
                hash: await contentHash(fingerprint),
                updatedAt: Number(ch.date_added) || Date.now(),
                loadPayload: async () => {
                    const res = await fetch('/api/characters/export', {
                        method: 'POST',
                        headers: authHeaders(ctx, true),
                        body: JSON.stringify({ format: 'png', avatar_url: avatar }),
                    });
                    if (!res.ok) throw new Error(`Export character ${avatar} failed (HTTP ${res.status})`);
                    const bytes = new Uint8Array(await res.arrayBuffer());
                    return JSON.stringify({ kind: 'character', avatar, pngB64: bytesToBase64(bytes) });
                },
            });
        }
    }

    if (categories.chats) {
        step('Scanning chats…');
        for (const ch of characters) {
            const avatar = String(ch?.avatar ?? '').trim();
            if (!avatar) continue;
            const list = await postJson(ctx, '/api/characters/chats', { avatar_url: avatar, simple: true }).catch(() => []);
            if (!Array.isArray(list)) continue;
            for (const item of list) {
                const fileId = String(item?.file_id || String(item?.file_name ?? '').replace(/\.jsonl$/i, '')).trim();
                if (!fileId) continue;
                const chat = await postJson(ctx, '/api/chats/get', { avatar_url: avatar, file_name: fileId }).catch(() => null);
                if (!Array.isArray(chat) || !chat.length) continue;
                const key = `chat:${avatar}::${fileId}`;
                const payload = stableJson({ kind: 'chat', avatar, fileName: fileId, chat });
                items.set(key, {
                    key,
                    kind: 'chats',
                    folder: 'chats',
                    hash: await contentHash(payload),
                    updatedAt: Date.now(),
                    loadPayload: async () => payload,
                });
            }
        }
        // Groups & Group Chats
        step('Scanning group chats…');
        const groups = await postJson(ctx, '/api/groups/all', {}).catch(() => []);
        if (Array.isArray(groups)) {
            for (const group of groups) {
                const gid = String(group?.id ?? '').trim();
                if (!gid) continue;
                const gKey = `group:${gid}`;
                const gPayload = stableJson({ kind: 'group', id: gid, group });
                items.set(gKey, {
                    key: gKey,
                    kind: 'chats',
                    folder: 'groups',
                    hash: await contentHash(gPayload),
                    updatedAt: Number(group.date_last_chat) || Date.now(),
                    loadPayload: async () => gPayload,
                });
                const gChats = Array.isArray(group.chats) ? group.chats : [];
                for (const cid of gChats) {
                    const chatId = String(cid ?? '').trim();
                    if (!chatId) continue;
                    const chat = await postJson(ctx, '/api/chats/group/get', { id: chatId }).catch(() => null);
                    if (!Array.isArray(chat) || !chat.length) continue;
                    const cKey = `gchat:${chatId}`;
                    const cPayload = stableJson({ kind: 'gchat', id: chatId, chat });
                    items.set(cKey, {
                        key: cKey,
                        kind: 'chats',
                        folder: 'gchats',
                        hash: await contentHash(cPayload),
                        updatedAt: Number(group.date_last_chat) || Date.now(),
                        loadPayload: async () => cPayload,
                    });
                }
            }
        }
    }

    // 4. Persona Avatars
    if (categories.personas) {
        step('Scanning personas…');
        const avatars = await postJson(ctx, '/api/avatars/get', {}).catch(() => []);
        if (Array.isArray(avatars)) {
            for (const file of avatars) {
                const name = String(file ?? '').trim();
                if (!name) continue;
                const res = await fetch(`/User Avatars/${encodeURIComponent(name)}`).catch(() => null);
                if (!res?.ok) continue;
                const bytes = new Uint8Array(await res.arrayBuffer());
                const key = `persona_avatar:${name}`;
                items.set(key, {
                    key,
                    kind: 'personas',
                    folder: 'personas',
                    hash: await contentHash(bytes),
                    updatedAt: Date.now(),
                    loadPayload: async () => JSON.stringify({ kind: 'persona_avatar', name, mime: res.headers.get('content-type') || 'image/png', b64: bytesToBase64(bytes) }),
                });
            }
        }
    }

    // 5. Backgrounds (optional, capped at 6 MB/image)
    if (categories.backgrounds) {
        step('Scanning backgrounds…');
        const bgData = await postJson(ctx, '/api/backgrounds/all', {}).catch(() => null);
        const files = Array.isArray(bgData?.images) ? bgData.images : [];
        for (const file of files) {
            const name = String(file ?? '').trim();
            if (!name) continue;
            const res = await fetch(`/backgrounds/${encodeURIComponent(name)}`).catch(() => null);
            if (!res?.ok) continue;
            const bytes = new Uint8Array(await res.arrayBuffer());
            if (bytes.length > MAX_BG_BYTES) continue;
            const key = `bg:${name}`;
            items.set(key, {
                key,
                kind: 'backgrounds',
                folder: 'backgrounds',
                hash: await contentHash(bytes),
                updatedAt: Date.now(),
                loadPayload: async () => JSON.stringify({ kind: 'background', name, mime: res.headers.get('content-type') || 'image/jpeg', b64: bytesToBase64(bytes) }),
            });
        }
    }

    return items;
}

/**
 * Checks whether two chat message arrays have diverged (neither is a prefix/extension of the other).
 * Returns `'remote'` if remote is a clean superset, `'local'` if local is a clean superset, or `'diverged'`.
 */
export function compareChats(localChat, remoteChat) {
    if (!Array.isArray(localChat) || !localChat.length) return 'remote';
    if (!Array.isArray(remoteChat) || !remoteChat.length) return 'local';
    const min = Math.min(localChat.length, remoteChat.length);
    for (let i = 1; i < min; i++) {
        if ((localChat[i]?.mes ?? '') !== (remoteChat[i]?.mes ?? '')) return 'diverged';
    }
    return remoteChat.length >= localChat.length ? 'remote' : 'local';
}

/**
 * Applies a single decrypted payload into local SillyTavern via its official REST APIs.
 * Returns `{ applied: boolean, needsReload?: boolean, conflict?: string }`.
 */
export async function applyRemoteItem(ctx, payloadJson, { deviceId = 'device', allowConflictCopy = true } = {}) {
    const item = typeof payloadJson === 'string' ? JSON.parse(payloadJson) : payloadJson;
    if (!item?.kind) return { applied: false };

    switch (item.kind) {
        case 'character': {
            const bytes = base64ToBytes(item.pngB64);
            const form = new FormData();
            form.append('avatar', new Blob([bytes], { type: 'image/png' }), item.avatar);
            form.append('file_type', 'png');
            form.append('preserved_name', item.avatar);
            const res = await fetch('/api/characters/import', {
                method: 'POST',
                headers: authHeaders(ctx, false),
                body: form,
            });
            if (!res.ok) throw new Error(`Import character ${item.avatar} failed (HTTP ${res.status})`);
            return { applied: true };
        }
        case 'chat': {
            if (!Array.isArray(item.chat) || !item.chat.length) return { applied: false };
            let conflict = '';
            if (allowConflictCopy) {
                const existing = await postJson(ctx, '/api/chats/get', { avatar_url: item.avatar, file_name: item.fileName }).catch(() => null);
                if (Array.isArray(existing) && existing.length) {
                    const cmp = compareChats(existing, item.chat);
                    if (cmp === 'local') return { applied: false };
                    if (cmp === 'diverged') {
                        const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
                        conflict = `${item.fileName} (conflict ${deviceId} ${stamp})`;
                        await postJson(ctx, '/api/chats/save', { avatar_url: item.avatar, file_name: conflict, chat: existing, force: true });
                    }
                }
            }
            await postJson(ctx, '/api/chats/save', { avatar_url: item.avatar, file_name: item.fileName, chat: item.chat, force: true });
            return { applied: true, conflict };
        }
        case 'group': {
            await postJson(ctx, '/api/groups/edit', item.group);
            return { applied: true };
        }
        case 'gchat': {
            if (!Array.isArray(item.chat) || !item.chat.length) return { applied: false };
            let conflict = '';
            if (allowConflictCopy) {
                const existing = await postJson(ctx, '/api/chats/group/get', { id: item.id }).catch(() => null);
                if (Array.isArray(existing) && existing.length) {
                    const cmp = compareChats(existing, item.chat);
                    if (cmp === 'local') return { applied: false };
                    if (cmp === 'diverged') {
                        const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
                        conflict = `${item.id}-conflict-${stamp}`;
                        await postJson(ctx, '/api/chats/group/save', { id: conflict, chat: existing, force: true });
                    }
                }
            }
            await postJson(ctx, '/api/chats/group/save', { id: item.id, chat: item.chat, force: true });
            return { applied: true, conflict };
        }
        case 'lorebook': {
            await postJson(ctx, '/api/worldinfo/edit', { name: item.name, data: item.data });
            return { applied: true };
        }
        case 'preset': {
            await postJson(ctx, '/api/presets/save', { apiId: item.apiId, name: item.name, preset: item.preset });
            return { applied: true, needsReload: true };
        }
        case 'theme': {
            await postJson(ctx, '/api/themes/save', item.theme);
            return { applied: true, needsReload: true };
        }
        case 'qr': {
            await postJson(ctx, '/api/quick-replies/save', item.qr);
            return { applied: true, needsReload: true };
        }
        case 'persona_avatar': {
            const bytes = base64ToBytes(item.b64);
            const form = new FormData();
            form.append('avatar', new Blob([bytes], { type: item.mime || 'image/png' }), item.name);
            form.append('overwrite_name', item.name);
            const res = await fetch('/api/avatars/upload', {
                method: 'POST',
                headers: authHeaders(ctx, false),
                body: form,
            });
            if (!res.ok) throw new Error(`Upload persona avatar ${item.name} failed (HTTP ${res.status})`);
            return { applied: true };
        }
        case 'background': {
            const bytes = base64ToBytes(item.b64);
            const form = new FormData();
            form.append('avatar', new Blob([bytes], { type: item.mime || 'image/jpeg' }), item.name);
            const res = await fetch('/api/backgrounds/upload', {
                method: 'POST',
                headers: authHeaders(ctx, false),
                body: form,
            });
            if (!res.ok) throw new Error(`Upload background ${item.name} failed (HTTP ${res.status})`);
            return { applied: true };
        }
        case 'settings': {
            if (!item.data || typeof item.data !== 'object') return { applied: false };
            // Always take a native SillyTavern backup snapshot before writing settings.json.
            await postJson(ctx, '/api/settings/make-snapshot', {}).catch(() => {});
            const currentBundle = await postJson(ctx, '/api/settings/get', {}).catch(() => null);
            let current = currentBundle?.settings;
            if (typeof current === 'string') {
                try { current = JSON.parse(current); } catch { current = {}; }
            }
            const merged = { ...(current && typeof current === 'object' ? current : {}), ...item.data };
            if (current?.extension_settings && item.data?.extension_settings) {
                merged.extension_settings = { ...current.extension_settings, ...item.data.extension_settings };
            }
            if (current?.power_user && item.data?.power_user) {
                merged.power_user = { ...current.power_user, ...item.data.power_user };
            }
            await postJson(ctx, '/api/settings/save', merged);
            return { applied: true, needsReload: true };
        }
        default:
            return { applied: false };
    }
}
