import type { AreaDef, AreaId } from '../types.ts';
import { valley } from './valley.ts';
import { grove } from './grove.ts';
import { ember } from './ember.ts';
import { spire } from './spire.ts';

export const AREAS: Record<AreaId, AreaDef> = { valley, grove, ember, spire };

export const AREA_IDS = Object.keys(AREAS) as AreaId[];
