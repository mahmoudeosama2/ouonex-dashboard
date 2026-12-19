// Feature dictionaries for LocaleContext `t()`. Each area owns one file to keep keys grouped.
import { common } from './common';
import { menu } from './menu';
import { dawaty } from './dawaty';
import { settings } from './settings';
import { finance } from './finance';
import { users } from './users';
import { system } from './system';
import { partners } from './partners';
import { localStore } from './localStore';
import { offers } from './offers';

export type Dict = Record<string, { en: string; ar: string }>;

export const EXTRA_DICTS: Dict[] = [common, menu, dawaty, settings, finance, users, system, partners, localStore, offers];
