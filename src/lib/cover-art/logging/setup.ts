import USERSCRIPT_ID from 'consts:userscript-id';

import { ConsoleSink } from './console-sink';
import { LogLevel } from './levels';
import { LOGGER } from './logger';

LOGGER.configure({ logLevel: LogLevel.INFO });
LOGGER.addSink(new ConsoleSink(USERSCRIPT_ID));
