// The Draft helper's preset filter (DESIGN.md → The chat → Message box → Draft helper → Big presets): a draft goes
// through the person's own preset, so it reads like a reply written with it (its prose rules, voice, jailbreak and
// content rules all stay). Only what conflicts with writing one message for the player is taken out of the prompt:
// - sections that ask for extras around a reply: HTML or scene headers, colour and typography tags, HUDs, trackers,
//   status panels, boards, director notes, review and reasoning sheets, dice rolls;
// - single rules about those extras, and the preset's own length rule (the note sets the length);
// - writing as you or as the narrator: rules that keep the model away from your character ("never write for
//   {{user}}", "I control only {{user}}'s reactions").
// A jailbreak nested inside a section that goes (Sola puts <truth> inside its review sheet) is kept. The character
// card, persona, lorebook and Author's Note text are never touched. Pure functions on the prompt's messages.

/** Parts of a section's tag name that mark an extra around the reply (`sola_hud` → hud, `scene_header` → header). */
const EXTRA_PARTS = new Set([
    'presentation', 'hud', 'tracker', 'trackers', 'tracking', 'status', 'stats', 'board', 'monitor', 'panel', 'header',
    'headers', 'html', 'css', 'color', 'colors', 'colour', 'colours', 'gradient', 'gradients', 'typography', 'kinetic',
    'easel', 'director', 'directives', 'review', 'storyreview', 'sheet', 'ledger', 'journal', 'cot', 'think', 'thinking',
    'reasoning', 'plan', 'planning', 'palace', 'chatterbox', 'chatter', 'footnote', 'infobox', 'dashboard', 'options',
    'choices', 'suggestions', 'roster', 'tempo', 'inventory', 'wardrobe', 'bodies', 'matrix', 'fengine',
    'bond', 'arrow', 'rolls', 'usability', 'mobile', 'notes', 'tracking_consistency', 'lightning', 'margin', 'widget',
]);
/** Sections whose text is the story's own (the card, the persona, the lorebook, a summary): never changed. */
const PROTECTED = /^(?:character|char|characters|description|personality|scenario|persona|user_persona|user|lore|lorebook|world|world_?info|wi|examples?|charexample|mes_?examples?|example_dialogue|memory|summary|chat_summary|authors?_note|first_message)$/i;
/** Sections kept even inside one that goes: the preset's permission and content framing. */
const RESCUED = /(?:truth|fiction|policy|jailbreak|law|permission|consent|nsfw|content|freedom)/i;
/** HTML elements at the top of a prompt are output templates, not instructions. */
const HTML = /^(?:div|span|font|table|details|summary|section|article|aside|header|footer|center|svg|img|ul|ol|li|p|br|hr|b|i|u|em|strong|small|code|pre)$/i;

/** True when a section's text is CSS (a <style> block), not a writing style. */
const isCss = (text: string) => /[{}]/.test(text) && /[\w-]+\s*:\s*[^;{}]+;/.test(text);

/** What happens to a section: 'protect' (left as is), 'drop' or 'keep' (its own text is filtered too). */
function sectionVerdict(name: string, inner: string) {
    const lower = name.toLowerCase();
    if (PROTECTED.test(lower)) return 'protect';
    if (lower === 'style') return isCss(inner) ? 'drop' : 'keep';
    if (HTML.test(lower)) return 'drop';
    if (EXTRA_PARTS.has(lower) || lower.split(/[_-]+/).some(part => EXTRA_PARTS.has(part))) return 'drop';
    return 'keep';
}

/** The sections at the top level of a text: [{ start, end, name, open, inner }], matched with their own closing tag. */
function topSections(text: string) {
    const out: { start: number; end: number; name: string; inner: string; head: string; tail: string }[] = [];
    const open = /<([a-z][\w-]*)(?:\s[^<>]*)?>/gi;
    let m: RegExpExecArray | null;
    while ((m = open.exec(text))) {
        const name = m[1];
        const tag = new RegExp(`<(/?)${name.replace(/-/g, '\\-')}(?:\\s[^<>]*)?>`, 'gi');
        tag.lastIndex = m.index + m[0].length;
        let depth = 1;
        let t: RegExpExecArray | null = null;
        while (depth && (t = tag.exec(text))) depth += t[1] ? -1 : 1;
        if (depth) continue; // never closed: plain text
        out.push({ start: m.index, end: tag.lastIndex, name, inner: text.slice(m.index + m[0].length, t!.index), head: m[0], tail: t![0] });
        open.lastIndex = tag.lastIndex;
    }
    return out;
}

/** What one run of the filter carries: what it removed, the rules about your character, the story's own texts. */
type FilterContext = { removed: number; agency: RegExp[] | null; isProtected: (piece: string) => boolean };

const RULE_START = /^\s*(?:[*\-•+]|\d+[.)]|#{1,6})\s*/;
const SPEAKS_TO_MODEL = /\b(?:I|I'm|I'll|my|me|you|your|we|the (?:ai|assistant|model|narrator|writer))\b/i;
const IMPERATIVE = /^\s*(?:[*\-•+]|\d+[.)])?\s*(?:never|don't|do not|avoid|always|only|must|write|narrate|describe|output|include|add|use|end|keep|make)\b/i;
const EXTRA_LINE = /\b(?:trackers?|hud|status (?:blocks?|bars?|panels?|lines?)|html|css|scene headers?|headers?|colou?r(?:ed)? (?:tags?|codes?|dialogue)|font colou?r|gradients?|chatterbox|footnotes?|ledger|journal|(?:the|my|story|review|this|filled|planning) sheets?|dashboard|info ?box|monitor|dice|d20|rolls?\b)|<(?!character|user_persona|persona|description|personality|scenario|lore|truth|fiction)[a-z][\w-]*>/i;
const LENGTH_LINE = /\b\d{2,4}\s*(?:[-–—]|to)\s*\d{2,4}\s*words\b|^\s*(?:[*\-•+]\s*)?(?:length|word count)\s*[:：]/i;
/** Framing that is never taken out of a line: the preset's permission and content rules. */
const FRAMING = /\b(?:fiction|consent|policy|permission|boundar(?:y|ies)|jailbreak|uncensored|explicit|mature)\b/i;
const RESCUE_HEADING = /(?:truth|fiction|policy|jailbreak|permission|consent|freedom|\blaw\b|before i write|back to the page|post[\s_-]?history|reminders?)/i;

/**
 * The clauses of a rule that keep the model off your character, as patterns around a name (`U`): "never write for
 * U", "I control only U's reactions", "U's reaction stays the user's", "leaving U's thoughts to the user", "the
 * user seeds actions for U", "U's state appears only as U wrote it".
 */
function agencyPatterns(u: string) {
    return [
        new RegExp(`\\b(?:never|don't|do not|must not|mustn't|avoid|refrain from)\\b[^.;:]{0,60}\\b(?:write|writes|writing|speak|speaking|act|acting|decide|deciding|control|controlling|narrate|narrating|describe|describing|portray|portraying|commit|committing|voice|voicing|puppet|dictate|play|playing)\\b[^.;:]{0,40}${u}`, 'i'),
        new RegExp(`\\b(?:only|just|limited to)\\b[^.;:]{0,30}${u}'s`, 'i'),
        new RegExp(`${u}'s\\b[^.;:]{0,60}\\b(?:stays?|remains?|belongs?|is|are)\\b[^.;:]{0,20}\\b(?:the user's|the player's|theirs|yours|reserved)`, 'i'),
        new RegExp(`\\b(?:leav(?:e|es|ing)|reserv\\w*)\\b[^.;:]{0,40}${u}[^.;:]{0,60}\\bto the (?:user|player)\\b`, 'i'),
        new RegExp(`\\bthe (?:user|player) (?:seeds|controls|decides|writes|chooses|plays)\\b[^.;:]{0,40}${u}`, 'i'),
        new RegExp(`\\bonly as ${u} (?:wrote|writes|says|said)`, 'i'),
    ];
}

/**
 * A rule line without its clauses that keep the model off your character, or null when nothing is left of it but
 * its label ("* force:"). The line as it was when none of its clauses does that.
 */
function withoutAgency(line: string, patterns: RegExp[]) {
    if (FRAMING.test(line) || !patterns.some(re => re.test(line))) return line;
    const [, lead, body] = line.match(/^(\s*(?:[*\-•+]|\d+[.)])?\s*(?:[\w\s'-]{1,30}:\s)?)([\s\S]*)$/) || [null, '', line];
    const clauses = body.replace(/([;.])\s+/g, '$1\u0000').split('\u0000').filter(clause => !patterns.some(re => re.test(clause)));
    const rest = clauses.join(' ').trim();
    return /[\p{L}]{3}/u.test(rest) ? `${lead}${rest.replace(/;$/, ".")}` : null;
}

/**
 * True for a line that tells the model what to do (a bullet, a heading, an order, or "I …"/"you …"), as opposed to
 * story text such as a lorebook entry ("Ash never writes letters").
 */
const isRule = (line: string) => RULE_START.test(line) || IMPERATIVE.test(line) || SPEAKS_TO_MODEL.test(line);

/**
 * Filters plain text line by line: markdown sections about extras, rules about extras, the preset's length rule,
 * and (writing as you or the narrator) rules that keep the model off your character.
 */
function filterLines(text: string, ctx: FilterContext) {
    const lines = text.split('\n');
    const kept: string[] = [];
    let skipLevel = 0;
    for (const line of lines) {
        const heading = line.match(/^\s*(#{1,6})\s+(.+)$/);
        if (heading) {
            const level = heading[1].length;
            if (skipLevel && level > skipLevel) continue;
            skipLevel = 0;
            const words = heading[2].toLowerCase().split(/[^a-z]+/).filter(Boolean);
            if (words.some((word: string) => EXTRA_PARTS.has(word))) {
                skipLevel = level;
                ctx.removed++;
                continue;
            }
        } else if (skipLevel) continue;
        const trimmed = line.trim();
        if (trimmed && trimmed.length < 700 && !ctx.isProtected(trimmed) && isRule(trimmed) && !FRAMING.test(trimmed)) {
            if (EXTRA_LINE.test(trimmed) || LENGTH_LINE.test(trimmed)) {
                ctx.removed++;
                continue;
            }
            if (ctx.agency) {
                const fitted = withoutAgency(line, ctx.agency);
                if (fitted !== line) ctx.removed++;
                if (fitted === null) continue;
                kept.push(fitted);
                continue;
            }
        }
        kept.push(line);
    }
    return kept.join('\n');
}

/**
 * From a section that goes, the markdown parts headed as the preset's framing or its last reminders ("# My truth",
 * "### before I write"), each up to the next heading, filtered like any other text.
 */
function rescueHeadings(text: string, ctx: FilterContext) {
    let out = '';
    let taking = false;
    let part: string[] = [];
    const flush = () => {
        if (part.length) out += `${filterLines(part.join('\n'), ctx).trim()}\n\n`;
        part = [];
    };
    for (const line of text.split('\n')) {
        const heading = line.match(/^\s*#{1,6}\s+(.+)$/);
        if (heading) {
            flush();
            taking = RESCUE_HEADING.test(heading[1]);
        }
        if (taking) part.push(line);
    }
    flush();
    return out;
}

/** Filters one text: sections first (recursively), then the lines between them. */
function filterText(text: string, ctx: FilterContext): string {
    let out = '';
    let at = 0;
    for (const section of topSections(text)) {
        out += filterLines(text.slice(at, section.start), ctx);
        at = section.end;
        const verdict = ctx.isProtected(section.inner.trim().slice(0, 200)) ? 'protect' : sectionVerdict(section.name, section.inner);
        if (verdict === 'protect') out += text.slice(section.start, section.end);
        else if (verdict === 'keep') out += section.head + filterText(section.inner, ctx) + section.tail;
        else {
            ctx.removed++;
            // Its permission framing stays (a jailbreak inside a review sheet).
            for (const inner of topSections(section.inner)) {
                if (RESCUED.test(inner.name)) out += `${inner.head}${inner.inner}${inner.tail}\n`;
            }
            out += rescueHeadings(section.inner, ctx);
        }
    }
    out += filterLines(text.slice(at), ctx);
    return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
}

const letters = (text: string) => String(text ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * @param text a prompt message
 * @param options.user your persona's name
 * @param options.freeUser writing as you or the narrator: rules keeping the model off you go
 * @param [options.story] the card, persona, lorebook and Author's Note texts: never touched
 */
export function filterPresetText(text: string, { user, freeUser, story = [] }: { user: string; freeUser: boolean; story?: string[]; }): { text: string; removed: number; } {
    const storyText = letters(story.join('\n'));
    const escaped = String(user || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const name = `(?:${escaped ? `${escaped}|` : ''}\\{\\{user\\}\\})`;
    const ctx = {
        removed: 0,
        agency: freeUser ? agencyPatterns(name) : null,
        isProtected: (piece: string) => {
            const p = letters(piece);
            return p.length >= 12 && storyText.includes(p);
        },
    };
    const out = filterText(String(text ?? ''), ctx);
    return { text: ctx.removed ? out.trim() : String(text ?? ''), removed: ctx.removed };
}
