import type { LoggingSink } from '~/lib/cover-art/logging/sink';
import { insertBetween } from '~/lib/cover-art/util/array';
import { insertStylesheet } from '~/lib/cover-art/util/css';

import css from './gui-sink.scss';

export class GuiSink implements LoggingSink {
    // public so that users of the GUI sink can add the container to the page.
    public readonly rootElement: HTMLElement;
    private persistentMessages: HTMLSpanElement[] = [];
    private transientMessages: HTMLSpanElement[] = [];

    public constructor() {
        // Inject our custom CSS
        insertStylesheet(css, 'ROpdebee_GUI_Logger');

        this.rootElement = <div id="ROpdebee_log_container" style={{ display: 'none' }} />;
    }

    private createMessage(className: string, message: string, exception?: unknown): HTMLSpanElement {
        const extraMessage = exception instanceof Error ? `: ${exception.message}` : '';
        const content = message + extraMessage;
        // Insert word-break hints before all forward slashes so that URLs are
        // more likely to be split in natural places. In case it's still too
        // long, CSS properties will break even further, but without these,
        // the long URLs tend to be put on their own line.
        // Need to use a factory for insertBetween, otherwise the same <wbr>
        // element will be reused and it'll only be placed at the last slash.
        const children = insertBetween(content.split(/(?=[/?&%])/), () => <wbr />);

        return <span className={`msg ${className}`}>{children}</span>;
    }

    private addMessage(element: HTMLSpanElement): void {
        this.removeTransientMessages();
        this.rootElement.append(element);
        this.rootElement.style.display = 'block';
    }

    private removeTransientMessages(): void {
        for (const element of this.transientMessages) {
            element.remove();
        }
        this.transientMessages = [];
    }

    private addPersistentMessage(element: HTMLSpanElement): void {
        this.addMessage(element);
        this.persistentMessages.push(element);
    }

    private addTransientMessage(element: HTMLSpanElement): void {
        this.addMessage(element);
        this.transientMessages.push(element);
    }

    public onLog(message: string): void {
        this.addTransientMessage(this.createMessage('info', message));
    }

    public readonly onInfo = this.onLog.bind(this);

    public onSuccess(message: string): void {
        this.addTransientMessage(this.createMessage('success', message));
    }

    public onWarn(message: string, exception?: unknown): void {
        this.addPersistentMessage(this.createMessage('warning', message, exception));
    }

    public onError(message: string, exception?: unknown): void {
        this.addPersistentMessage(this.createMessage('error', message, exception));
    }

    public clearAllLater(): void {
        this.transientMessages = [...this.transientMessages, ...this.persistentMessages];
        this.persistentMessages = [];
    }
}
