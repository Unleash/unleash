import { capitalizeFirst } from 'utils/capitalizeFirst';
import { isTokenExpired } from '../isTokenExpired.ts';
import { pluralize } from '../pluralize.ts';
import type { IApplicationEnvironment } from './buildApplicationEnvironments.ts';

const DAY = 24 * 60 * 60 * 1000;
const EXPIRES_SOON_DAYS = 14;

// what someone has to act on: an environment whose tokens have all expired, or
// working tokens that are about to
export const buildTokenNotices = (
    environments: Pick<IApplicationEnvironment, 'name' | 'tokens' | 'linked'>[],
    // false when a token the viewer can't see could be the working one
    allTokensVisible: boolean,
): string[] =>
    environments.flatMap(({ name, tokens, linked }) => {
        const label = capitalizeFirst(name);
        if (allTokensVisible && tokens.length > 0 && !linked) {
            return [
                `${label} has no working token: ${
                    tokens.length === 1
                        ? 'its token has'
                        : `all ${tokens.length} have`
                } expired`,
            ];
        }
        const expiring = tokens.filter(
            (token) =>
                token.expiresAt &&
                !isTokenExpired(token) &&
                Date.parse(token.expiresAt) - Date.now() <
                    EXPIRES_SOON_DAYS * DAY,
        ).length;
        return expiring > 0
            ? [
                  `${pluralize(expiring, 'token')} in ${label} ${
                      expiring === 1 ? 'expires' : 'expire'
                  } within ${EXPIRES_SOON_DAYS} days`,
              ]
            : [];
    });
