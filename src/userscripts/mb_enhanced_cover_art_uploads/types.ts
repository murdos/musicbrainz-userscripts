// Common type definitions

import type { MaximisedImage } from '~/userscripts/mb_enhanced_cover_art_uploads/images/maximise';
import type { ArtworkTypeIDs } from '~/userscripts/mb_enhanced_cover_art_uploads/lib/MB/cover-art';
import type { CoverArtProvider } from '~/userscripts/mb_enhanced_cover_art_uploads/providers/base';

interface CoverArtOptions {
    /**
     * Artwork types to set. May be empty or undefined.
     */
    types?: ArtworkTypeIDs[] | undefined;
    /**
     * Comment to set. May be empty or undefined.
     */
    comment?: string | undefined;
}

interface ResolvedCoverArtOptions {
    types: ArtworkTypeIDs[];
    comment: string;
}

/** Cover art provided by a provider. */
export interface CoverArt extends CoverArtOptions {
    /**
     * URL to fetch.
     */
    url: URL;
    /**
     * Whether maximisation should be skipped for this image. If undefined,
     * interpreted as false.
     */
    skipMaximisation?: boolean;
}

/** Cover art that still needs to be checked before it can be fetched, i.e. URLs provided by the user. */
export interface CoverArtJob extends CoverArtOptions {
    url: URL;
}

/** Contents of a fetched image. */
export interface ImageContents {
    requestedUrl: URL;
    fetchedUrl: URL;
    wasRedirected: boolean;
    file: File;
}

export interface CoverArtMetadata extends ResolvedCoverArtOptions {
    originalUrl: URL;
    maximisedUrlCandidates: MaximisedImage[];
}

/** Image that was fetched, but not yet queued. */
export interface FetchedImage {
    originalUrl: URL;
    maximisedUrl: URL;
    wasMaximised: boolean;
    finalUrl: URL;
    wasRedirected: boolean;

    content: File;
}

interface Batch<ImageType> {
    jobUrl: URL;
    provider?: CoverArtProvider;
    images: ImageType[];
}

export type CoverArtBatch = Batch<CoverArtMetadata>;

/** Image that was fetched and queued. */
export type QueuedImage = FetchedImage & ResolvedCoverArtOptions;

/** Batch of images that were queued, possibly from a provider. */
export interface QueuedImageBatch extends Batch<QueuedImage> {
    containerUrl?: URL | undefined;
}
