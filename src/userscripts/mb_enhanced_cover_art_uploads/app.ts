/* istanbul ignore file: Covered by E2E */

import pLimit from 'p-limit';

import { LOGGER } from '~/lib/cover-art/logging/logger';
import { enumerate } from '~/lib/cover-art/util/array';
import { assertHasValue } from '~/lib/cover-art/util/assert';
import { pFinally } from '~/lib/cover-art/util/async';
import { qs } from '~/lib/cover-art/util/dom';
import type { ImageInfo } from '~/userscripts/mb_caa_dimensions/image-info';
import { CoverArtDownloader } from '~/userscripts/mb_enhanced_cover_art_uploads/images/download';
import { CoverArtResolver } from '~/userscripts/mb_enhanced_cover_art_uploads/images/resolve';
import { GuiSink } from '~/userscripts/mb_enhanced_cover_art_uploads/lib/logging/gui-sink';
import { EditNote } from '~/userscripts/mb_enhanced_cover_art_uploads/lib/MB/edit-note';
import { getURLsForRelease } from '~/userscripts/mb_enhanced_cover_art_uploads/lib/MB/urls';
import { ObservableSemaphore } from '~/userscripts/mb_enhanced_cover_art_uploads/lib/util/observable';
import type { CoverArtProvider } from '~/userscripts/mb_enhanced_cover_art_uploads/providers/base';
import { getProvider } from '~/userscripts/mb_enhanced_cover_art_uploads/providers/index';
import { getMaximisedImageInfo } from '~/userscripts/mb_enhanced_cover_art_uploads/seeding/dimensions';
import { SeedParameters } from '~/userscripts/mb_enhanced_cover_art_uploads/seeding/parameters';
import type { InputForm } from '~/userscripts/mb_enhanced_cover_art_uploads/ui/main';
import { EventInputForm, ReleaseInputForm } from '~/userscripts/mb_enhanced_cover_art_uploads/ui/main';

import { fillEditNote } from './form';
import type { CoverArtJob, QueuedImageBatch } from './types';

const PROMISE_LIMIT = 8;

export interface ProviderHandle {
    url: string;
    provider: CoverArtProvider;

    onClick(): void;
    getInfo(): Promise<ImageInfo[]>;
}

export abstract class App {
    private readonly note: EditNote;
    protected readonly resolver: CoverArtResolver;
    protected readonly downloader: CoverArtDownloader;
    protected readonly ui: InputForm;
    private readonly urlsInProgress: Set<string>;
    private readonly loggingSink = new GuiSink();
    private readonly fetchingSema: ObservableSemaphore;

    public static create(): App {
        const pageType = /^\/(\w+)\//.exec(window.location.pathname)?.[1];
        if (pageType === 'release') {
            return new ReleaseApp();
        }
        if (pageType === 'event') {
            return new EventApp();
        }
        throw new Error(`Unsupported page type: ${pageType}`);
    }

    public constructor() {
        this.note = EditNote.withFooterFromGMInfo();
        this.urlsInProgress = new Set();

        // Set up logging banner
        LOGGER.addSink(this.loggingSink);
        qs('.add-files').insertAdjacentElement('afterend', this.loggingSink.rootElement);

        this.fetchingSema = new ObservableSemaphore({
            // Need to use lambdas here to access the original `this`.
            onAcquired: (): void => {
                this.ui.disableSubmissions();
            },
            onReleased: (): void => {
                this.ui.enableSubmissions();
            },
        });
        this.ui = this.createInputForm();
        this.resolver = new CoverArtResolver();
        this.downloader = new CoverArtDownloader(this.ui);
    }

    protected abstract createInputForm(): InputForm;

    public async processURLs(urls: URL[]): Promise<void> {
        return this._processURLs(urls.map(url => ({ url })));
    }

    public clearLogLater(): void {
        this.loggingSink.clearAllLater();
    }

    protected async _processURLs(jobs: readonly CoverArtJob[], origin?: string): Promise<void> {
        // Run the fetcher in a section during which submitting the edit form
        // will be blocked. This is to prevent users from submitting the edits
        // while we're still adding images. We run the whole loop in the section
        // to prevent toggling the button in between two URLs.
        const batches = await this.fetchingSema.runInSection(async () => {
            const queuedBatches: QueuedImageBatch[] = [];

            for (const [job, index] of enumerate(jobs)) {
                // Don't process a URL if we're already doing so, e.g. a user
                // clicked a button that was already processing via a seed param.
                if (this.urlsInProgress.has(job.url.href)) {
                    continue;
                }

                this.urlsInProgress.add(job.url.href);
                if (jobs.length > 1) {
                    LOGGER.info(`Fetching ${job.url} (${index + 1}/${jobs.length})`);
                } else {
                    // Don't specify progress if there's just one image to process.
                    LOGGER.info(`Fetching ${job.url}`);
                }
                try {
                    const batchMetadata = await this.resolver.resolveImages(job);
                    const fetchResult = await this.downloader.fetchAndEnqueueCoverArt(batchMetadata);
                    queuedBatches.push(fetchResult);
                } catch (error) {
                    LOGGER.error('Failed to fetch or enqueue images', error);
                }

                this.urlsInProgress.delete(job.url.href);
            }

            return queuedBatches;
        });

        fillEditNote(batches, origin ?? '', this.note);
        const totalNumberImages = batches.reduce((accumulator, batch) => accumulator + batch.images.length, 0);
        if (totalNumberImages > 0) {
            LOGGER.success(`Successfully added ${totalNumberImages} image(s)`);
        }
    }

    public async processSeedingParameters(): Promise<void> {
        const parameters = SeedParameters.decode(new URLSearchParams(document.location.search));
        await this._processURLs(parameters.images, parameters.origin);
        this.clearLogLater();
    }

    protected async prefetchCoverArtInfo(url: URL): Promise<ImageInfo[]> {
        const artInfo = await this.resolver.resolveImages({ url });

        const limit = pLimit(PROMISE_LIMIT);
        const infoPromises = await Promise.allSettled(
            artInfo.images.map(image => limit(() => getMaximisedImageInfo(image.originalUrl.href, image.maximisedUrlCandidates))),
        );

        const infos = [];
        for (const [infoPromise, index] of enumerate(infoPromises)) {
            if (infoPromise.status === 'rejected') {
                LOGGER.warn(`Could not retrieve image info for ${artInfo.images[index]!.originalUrl.href}`, infoPromise.reason);
            } else {
                infos.push(infoPromise.value);
            }
        }

        return infos;
    }

    public abstract addImportButtons(): Promise<void>;
}

class ReleaseApp extends App {
    protected override createInputForm(): InputForm {
        return new ReleaseInputForm(this);
    }

    public override async addImportButtons(): Promise<void> {
        const mbid = /musicbrainz\.org\/release\/([a-f\d-]+)\//.exec(window.location.href)?.[1];
        assertHasValue(mbid);
        const attachedURLs = await getURLsForRelease(mbid, {
            excludeEnded: true,
            excludeDuplicates: true,
        });
        const supportedURLs = attachedURLs.filter(url => getProvider(url)?.allowButtons);

        if (supportedURLs.length === 0) return;

        // Helper to ensure we don't silently ignore promise rejections in
        // `this.processURL`, as the callback given to `ui.addImportButton`
        // expects a synchronous function.
        // eslint-disable-next-line unicorn/consistent-function-scoping -- Requires access to `this`.
        const syncProcessURL = (url: URL): void => {
            void pFinally(
                this.processURLs([url]).catch((error: unknown) => {
                    LOGGER.error(`Failed to process URL ${url.href}`, error);
                }),
                this.clearLogLater.bind(this),
            );
        };

        const providers = supportedURLs
            .map(url => {
                const provider = getProvider(url);
                assertHasValue(provider);
                return { url, provider };
            })
            .sort((a, b) => a.provider.name.localeCompare(b.provider.name));

        await Promise.all(
            providers.map(({ url, provider }) =>
                this.ui.addImportButton({
                    provider,
                    url: url.href,
                    onClick: syncProcessURL.bind(this, url),
                    getInfo: this.prefetchCoverArtInfo.bind(this, url),
                }),
            ),
        );
    }
}

class EventApp extends App {
    protected override createInputForm(): InputForm {
        return new EventInputForm(this);
    }

    public override addImportButtons(): Promise<void> {
        // No event art providers supported at this time.
        return Promise.resolve();
    }
}
