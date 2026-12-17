import type { ApplicationOverviewSchema } from 'openapi';
import { capitalizeFirst } from 'utils/capitalizeFirst';
import { pluralize } from '../pluralize.ts';
import type { INotice } from '../NeedsAttention/NeedsAttention.tsx';

const listNames = (names: string[]) => names.join(', ');

// what the SDKs report that someone has to act on
export const buildIssueNotices = (
    {
        environments,
        issues: { missingStrategies },
    }: Pick<ApplicationOverviewSchema, 'environments' | 'issues'>,
    // where the instances and their SDKs are listed
    instancesPath: string,
): INotice[] => {
    const missingFlags = [
        ...new Set(environments.flatMap((e) => e.issues.missingFeatures)),
    ];

    const outdated = Map.groupBy(
        environments.flatMap((e) =>
            e.issues.outdatedSdks.map((sdk) => ({
                sdk,
                environment: capitalizeFirst(e.name),
            })),
        ),
        ({ sdk }) => sdk,
    );

    return [
        ...[...outdated].map(([sdk, uses]) => ({
            text: `Outdated SDK ${sdk} runs in ${listNames(uses.map((use) => use.environment))}`,
            to: instancesPath,
        })),
        ...(missingFlags.length > 0
            ? [
                  {
                      text: `${pluralize(missingFlags.length, 'flag')} the SDKs ask for ${
                          missingFlags.length === 1 ? 'does' : 'do'
                      } not exist in Unleash: ${listNames(missingFlags)}`,
                  },
              ]
            : []),
        ...(missingStrategies.length > 0
            ? [
                  {
                      text: `${pluralize(missingStrategies.length, 'strategy type')} the SDKs use ${
                          missingStrategies.length === 1 ? 'does' : 'do'
                      } not exist in Unleash: ${listNames(missingStrategies)}`,
                  },
              ]
            : []),
    ];
};
