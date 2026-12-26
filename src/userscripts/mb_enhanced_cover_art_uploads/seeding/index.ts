/* istanbul ignore file: Imports TSX, covered by E2E */

import { AtasketSeeder, AtisketSeeder } from '~/userscripts/mb_enhanced_cover_art_uploads/seeding/atisket/index';
import { HarmonySeeder } from '~/userscripts/mb_enhanced_cover_art_uploads/seeding/harmony/index';

import { registerSeeder } from './base';
import { MusicBrainzSeeder } from './musicbrainz';
import { VGMdbSeeder } from './vgmdb';

registerSeeder(AtisketSeeder);
registerSeeder(AtasketSeeder);
registerSeeder(HarmonySeeder);
registerSeeder(MusicBrainzSeeder);
registerSeeder(VGMdbSeeder);

export { seederFactory } from './base';
