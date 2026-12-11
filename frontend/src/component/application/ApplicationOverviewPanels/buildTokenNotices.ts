import { capitalizeFirst } from 'utils/capitalizeFirst';
import { isTokenExpired } from '../isTokenExpired.ts';
import { pluralize } from '../pluralize.ts';
import type { IApplicationEnvironment } from './buildApplicationEnvironments.ts';

const DAY = 24 * 60 * 60 * 1000;
const EXPIRES_SOON_DAYS = 14;

const within = (days: number) => `within ${pluralize(days, 'day')}`;

// what someone has to act on: an environment whose tokens have all expired, or
// working tokens that are about to
export const buildTokenNotices = (
    environments: Pick<IApplicationEnvironment, 'name' | 'tokens'>[],
    // false when a token the viewer can't see could be the working one
    allTokensVisible: boolean,
): string[] =>
    environments.flatMap(({ name, tokens }) => {
        const label = capitalizeFirst(name);
        const working = tokens.filter((token) => !isTokenExpired(token));
        if (allTokensVisible && tokens.length > 0 && working.length === 0) {
            return [
                `${label} has no working token: ${
                    tokens.length === 1
                        ? 'its token has'
                        : `all ${tokens.length} have`
                } expired`,
            ];
        }
        const daysLeft = working
            .flatMap(({ expiresAt }) =>
                expiresAt
                    ? [Math.ceil((Date.parse(expiresAt) - Date.now()) / DAY)]
                    : [],
            )
            .filter((days) => days <= EXPIRES_SOON_DAYS)
            .sort((a, b) => a - b);
        if (daysLeft.length === 0) {
            return [];
        }
        return [
            daysLeft.length === 1
                ? `1 token in ${label} expires ${within(daysLeft[0])}`
                : `${daysLeft.length} tokens in ${label} expire within ${EXPIRES_SOON_DAYS} days, the first ${within(daysLeft[0])}`,
        ];
    });
