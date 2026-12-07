import type { ProjectAccess } from '../../private-project/privateProjectStore.js';
import type {
    ApplicationFlag,
    ApplicationFlagsQuery,
    IApplicationFlagsReadModel,
} from './application-flags-read-model.type.js';

export class FakeApplicationFlagsReadModel
    implements IApplicationFlagsReadModel
{
    async getApplicationFlags(
        _appName: string,
        _accessibleProjects: ProjectAccess,
        _query: ApplicationFlagsQuery,
    ): Promise<{ flags: ApplicationFlag[]; total: number }> {
        return { flags: [], total: 0 };
    }
}
