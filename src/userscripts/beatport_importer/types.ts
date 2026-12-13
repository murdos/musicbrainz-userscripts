export type BeatportImage = {
    id: number;
    uri: string;
    dynamic_uri: string;
};

export type BeatportArtist = {
    id: number;
    name: string;
    slug: string;
    url: string;
    image: BeatportImage;
};

export type BeatportLabel = {
    id: number;
    name: string;
    slug: string;
    image: BeatportImage;
};

export type BeatportPrice = {
    code: string;
    symbol: string;
    value: number;
    display: string;
};

export type BeatportBpmRange = {
    min: number;
    max: number;
};

export type BeatportReleaseType = {
    id: number;
    name: string;
};

export type BeatportReleaseData = {
    id: number;
    name: string;
    new_release_date: string;
    upc: string;
    catalog_number: string;
    track_count: number;
    tracks?: string[];
    artists: Pick<BeatportArtist, 'id' | 'name' | 'slug'>[];
    label: Pick<BeatportLabel, 'id' | 'name' | 'slug'>;
};

export type BeatportReleasePageData = {
    pageProps: Omit<BeatportPageData['pageProps'], 'release'> & {
        release:
            | BeatportReleaseData
            | (Omit<BeatportReleaseData, 'id' | 'name' | 'new_release_date' | 'tracks'> & {
                  release_id: number;
                  release_name: string;
                  release_date: string;
              })
            | undefined;
    };
};

export type BeatportGenre = {
    id: number;
    name: string;
    slug: string;
    url: string;
};

export type BeatportCurrentStatus = {
    id: number;
    name: string;
    url: string;
};

export type BeatportSaleType = {
    id: number;
    name: string;
    url: string;
};

export type BeatportTrackData = {
    id: number;
    name: string;
    mix_name: string;
    length: string;
    length_ms: number;
    isrc: string;
    bpm: number;
    catalog_number: string;
    artists: BeatportArtist[];
    release: {
        id: number;
        name: string;
        label: BeatportLabel;
    };
    genre: BeatportGenre;
    sub_genre: BeatportGenre | null;
    price: BeatportPrice;
    remixers: BeatportArtist[];
    url?: string;
};

export type BeatportSSRState = {
    buildId?: string;
    props: BeatportReleasePageData;
};

export type BeatportPageData = {
    pageProps: {
        release: BeatportReleaseData | undefined;
        dehydratedState: {
            queries: Array<{
                queryKey: string | string[];
                state?: {
                    data: {
                        results: BeatportTrackData[];
                    };
                };
            }>;
        };
    };
};
