// A picture for a character or persona: cropped by SillyTavern, as it does for every avatar, and kept to a sensible size.
import { h } from '../core/dom.ts';
import { t } from '../core/i18n.ts';
import { safe } from '../core/lifecycle.ts';
import type { AppDeps } from '../core/deps.ts';

/** Pictures are kept no larger than this: SillyTavern shows them smaller, and the browser has little room to keep them. */
const LARGEST = 1024;

const readAsUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = safe('a picture', () => resolve(String(reader.result)));
    reader.onerror = safe('a picture', () => reject(reader.error));
    reader.readAsDataURL(blob);
});

async function smaller(url: string) {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, LARGEST / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = h('canvas', { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) });
    const pen = canvas.getContext('2d')!;
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    // A cut-out picture stays cut out; the rest take a tenth of the room.
    const corner = pen.getImageData(0, 0, 1, 1).data[3];
    return canvas.toDataURL(corner < 255 ? 'image/png' : 'image/jpeg', 0.92);
}

/** The picture as an address to save, or '' when it was cancelled. */
export async function croppedPicture(context: ReturnType<AppDeps['context']>, blob: Blob) {
    let url = await readAsUrl(blob);
    if (!context.powerUserSettings.never_resize_avatars) {
        const cropped = await context.callGenericPopup(t('Set the crop position of the avatar image'), context.POPUP_TYPE.CROP, '', { cropAspect: 2 / 3, cropImage: url });
        if (!cropped) return '';
        url = String(cropped);
    }
    return smaller(url);
}
