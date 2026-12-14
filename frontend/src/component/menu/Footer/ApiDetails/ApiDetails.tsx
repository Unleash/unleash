import type { ReactElement } from 'react';
import { ConditionallyRender } from 'component/common/ConditionallyRender/ConditionallyRender';
import {
    formatCurrentVersion,
    formatEdition,
    formatUpdateNotification,
    type IPartialUiConfig,
} from 'utils/formatVersion';
import { FooterTitle } from 'component/menu/Footer/FooterTitle';

interface IApiDetailsProps {
    uiConfig: IPartialUiConfig;
}

export const ApiDetails = (props: IApiDetailsProps): ReactElement => {
    const instanceId = props.uiConfig.versionInfo?.instanceId;
    const { version, buildNumber } = formatCurrentVersion(props.uiConfig);
    const updateNotification = formatUpdateNotification(props.uiConfig);

    const displayVersion = buildNumber ? (
        <small>build {buildNumber}</small>
    ) : (
        version
    );
    return (
        <section title='API details'>
            <FooterTitle>
                {formatEdition(props.uiConfig)} {displayVersion}
            </FooterTitle>
            <ConditionallyRender
                condition={Boolean(updateNotification)}
                show={
                    <small>
                        {updateNotification}
                        <br />
                    </small>
                }
            />
            <br />
            <small>{props.uiConfig.slogan}</small>
            <br />
            <ConditionallyRender
                condition={Boolean(instanceId)}
                show={<small>{`${instanceId}`}</small>}
            />
        </section>
    );
};
