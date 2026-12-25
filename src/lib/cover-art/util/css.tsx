import USERSCRIPT_ID from 'consts:userscript-id';

import { qsMaybe } from './dom';

export function insertStylesheet(css: string, elementId?: string): void {
    elementId ??= `ROpdebee_${USERSCRIPT_ID}_css`;

    // Skip if already inserted by other script
    if (qsMaybe(`style#${elementId}`) !== null) return;

    const cssElement = <style id={elementId}>{css}</style>;
    document.head.insertAdjacentElement('beforeend', cssElement);
}
