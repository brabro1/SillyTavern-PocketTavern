// The Picture first style's opening card (DESIGN.md → Styles → Picture first): the last chat as one large picture with
// who it is with, its last line and Continue. The whole card is the button. Styles in styles/components/hero-card.css.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { avatar } from './avatar.ts';
import { formatPreview } from './chat-row.ts';
import { svgIcon } from './icons.ts';

/**
 * @param options.name who the chat is with (user data)
 * @param [options.picture] their picture at full size
 * @param options.preview the last message
 * @param options.when when it was, already in words ("Sat"), or ''
 */
export function heroCard({ name, picture, preview, when, onOpen }: { name: string; picture?: string; preview: string; when: string; onOpen: () => void; }) {
    const line = h('span', { class: 'pt-hero-card-line', dir: 'auto' });
    line.append(formatPreview(preview));
    return h('button', { type: 'button', class: 'pt-hero-card pt-focus', 'aria-label': t('Continue the chat with {name}', { name }), onclick: onOpen }, [
        avatar({ name, src: picture, size: 'card' }),
        h('span', { class: 'pt-hero-card-text' }, [
            h('span', { class: 'pt-hero-card-name', raw: name, dir: 'auto' }),
            line,
            h('span', { class: 'pt-hero-card-foot' }, [
                h('span', { class: 'pt-hero-card-go' }, [svgIcon('chat'), h('span', { text: 'Continue' })]),
                when ? h('small', { class: 'pt-hero-card-when', raw: when }) : null,
            ]),
        ]),
    ]);
}
