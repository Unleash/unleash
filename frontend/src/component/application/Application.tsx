/* eslint react/no-multi-comp:off */
import type React from 'react';
import { displayApplicationName } from 'utils/displayApplicationName';
import { Fragment, useContext, useState } from 'react';
import {
    Box,
    IconButton,
    LinearProgress,
    Link,
    Tab,
    Tabs,
    Typography,
    styled,
} from '@mui/material';
import Delete from '@mui/icons-material/Delete';
import LinkIcon from '@mui/icons-material/Link';
import { ConditionallyRender } from 'component/common/ConditionallyRender/ConditionallyRender';
import { UPDATE_APPLICATION } from 'component/providers/AccessProvider/permissions';
import { ConnectedInstances } from './ConnectedInstances/ConnectedInstances.tsx';
import { Dialogue } from 'component/common/Dialogue/Dialogue';
import { PageContent } from 'component/common/PageContent/PageContent';
import { PageHeader } from 'component/common/PageHeader/PageHeader';
import AccessContext from 'contexts/AccessContext';
import useApplicationsApi from 'hooks/api/actions/useApplicationsApi/useApplicationsApi';
import useApplication from 'hooks/api/getters/useApplication/useApplication';
import { useApplicationApiTokens } from 'hooks/api/getters/useApplicationApiTokens/useApplicationApiTokens';
import { Route, Routes, useLocation, useNavigate } from 'react-router';
import { useLocationSettings } from 'hooks/useLocationSettings';
import useToast from 'hooks/useToast';
import { formatDateYMD } from 'utils/formatDate';
import { formatUnknownError } from 'utils/formatUnknownError';
import { useRequiredPathParam } from 'hooks/useRequiredPathParam';
import ApplicationOverview from './ApplicationOverview.tsx';
import PermissionIconButton from 'component/common/PermissionIconButton/PermissionIconButton';
import { ApplicationApiTokens } from './ApplicationApiTokens/ApplicationApiTokens.tsx';
import { ApplicationFlags } from './ApplicationFlags/ApplicationFlags.tsx';
import { useUiFlag } from 'hooks/useUiFlag';
import { pluralize } from './pluralize.ts';

type Tab = {
    title: string;
    path: string;
    name: string;
};

const StyledHeader = styled('div')(({ theme }) => ({
    backgroundColor: theme.palette.background.paper,
    borderRadius: theme.shape.borderRadiusLarge,
    marginBottom: theme.spacing(3),
}));

const StyledTitle = styled('div')(({ theme }) => ({
    '& h1': {
        display: 'inline-block',
    },
    '& small': {
        marginLeft: theme.spacing(1.5),
        fontSize: theme.typography.body2.fontSize,
        color: theme.palette.text.secondary,
    },
}));

const TabContainer = styled('div')(({ theme }) => ({
    padding: theme.spacing(0, 4),
}));

const Separator = styled('div')(({ theme }) => ({
    width: '100%',
    backgroundColor: theme.palette.divider,
    height: '1px',
}));

const StyledTab = styled(Tab)(({ theme }) => ({
    textTransform: 'none',
    flexGrow: 1,
    flexBasis: 0,
    [theme.breakpoints.down('md')]: {
        paddingLeft: theme.spacing(1),
        paddingRight: theme.spacing(1),
    },
    [theme.breakpoints.up('md')]: {
        minWidth: 160,
    },
}));

const StyledCompactTab = styled(StyledTab)({
    flexGrow: 0,
});

interface IDeleteApplicationDialogProps {
    appName: string;
    onClose: () => void;
    onDelete: (evt: React.SyntheticEvent) => void;
}

const DeleteApplicationDialog = ({
    appName,
    onClose,
    onDelete,
}: IDeleteApplicationDialogProps) => {
    const { tokens, loading, error, hiddenTokenTypes } =
        useApplicationApiTokens(appName);
    const allTokensKnown = !loading && !error && hiddenTokenTypes.length === 0;

    return (
        <Dialogue
            open
            onClose={onClose}
            onClick={onDelete}
            title='Are you sure you want to delete this application?'
            disabledPrimaryButton={loading || tokens.length > 0}
        >
            {tokens.length > 0 ? (
                <Typography>
                    {pluralize(tokens.length, 'token is', 'tokens are')} linked
                    to this application. An application can't be deleted while
                    tokens are linked to it, so, please, delete{' '}
                    {tokens.length === 1 ? 'it' : 'them'} first.
                </Typography>
            ) : (
                <Typography>
                    This removes the application and its instances from Unleash.
                    {allTokensKnown
                        ? null
                        : " It can't be deleted while tokens are linked to it."}
                </Typography>
            )}
        </Dialogue>
    );
};

export const Application = () => {
    const navigate = useNavigate();
    const name = useRequiredPathParam('name');
    const { application, loading } = useApplication(name);
    const { appName, url, createdAt } = application;
    const { hasAccess } = useContext(AccessContext);
    const { deleteApplication } = useApplicationsApi();
    const { locationSettings } = useLocationSettings();
    const { setToastData, setToastApiError } = useToast();
    const { pathname } = useLocation();
    const applicationOverview = useUiFlag('applicationOverview');

    const basePath = `/applications/${encodeURIComponent(name)}`;

    const [showDialog, setShowDialog] = useState(false);

    const toggleModal = () => {
        setShowDialog(!showDialog);
    };

    const formatDate = (v: string) => formatDateYMD(v, locationSettings.locale);

    const onDeleteApplication = async (evt: React.SyntheticEvent) => {
        evt.preventDefault();
        try {
            await deleteApplication(appName);
            setToastData({
                text: 'Deleted Successfully',
                type: 'success',
            });
            navigate('/applications');
        } catch (error: unknown) {
            setToastApiError(formatUnknownError(error));
        }
    };

    const renderModal = () => {
        if (!applicationOverview) {
            return (
                <Dialogue
                    open={showDialog}
                    onClose={toggleModal}
                    onClick={onDeleteApplication}
                    title='Are you sure you want to delete this application?'
                />
            );
        }
        return showDialog ? (
            <DeleteApplicationDialog
                appName={name}
                onClose={toggleModal}
                onDelete={onDeleteApplication}
            />
        ) : null;
    };

    if (loading) {
        return (
            <div>
                <p>Loading...</p>
                <LinearProgress />
            </div>
        );
    } else if (!application) {
        return <p>Application ({displayApplicationName(appName)}) not found</p>;
    }

    const tabs: Tab[] = applicationOverview
        ? [
              { title: 'Overview', path: basePath, name: 'overview' },
              { title: 'Flags', path: `${basePath}/flags`, name: 'flags' },
              {
                  title: 'Instances',
                  path: `${basePath}/instances`,
                  name: 'instances',
              },
              { title: 'Tokens', path: `${basePath}/tokens`, name: 'tokens' },
          ]
        : [
              { title: 'Overview', path: basePath, name: 'overview' },
              {
                  title: 'Last seen instances (24h)',
                  path: `${basePath}/instances`,
                  name: 'instances',
              },
          ];

    const newActiveTab = tabs.find((tab) => tab.path === pathname);
    const Title = applicationOverview ? StyledTitle : Fragment;
    const PageTab = applicationOverview ? StyledCompactTab : StyledTab;

    return (
        <>
            <StyledHeader>
                <PageContent>
                    <Title>
                        <PageHeader
                            title={displayApplicationName(appName)}
                            subtitle={
                                applicationOverview
                                    ? `Created ${formatDate(createdAt)}`
                                    : undefined
                            }
                            actions={
                                <>
                                    <ConditionallyRender
                                        condition={Boolean(url)}
                                        show={
                                            <IconButton
                                                component={Link}
                                                nativeButton={false}
                                                href={url}
                                                size='large'
                                            >
                                                <LinkIcon titleAccess={url} />
                                            </IconButton>
                                        }
                                    />

                                    <PermissionIconButton
                                        tooltipProps={{
                                            title: 'Delete application',
                                        }}
                                        onClick={toggleModal}
                                        permission={UPDATE_APPLICATION}
                                    >
                                        <Delete />
                                    </PermissionIconButton>
                                </>
                            }
                        />
                    </Title>
                    {applicationOverview ? null : (
                        <Box sx={(theme) => ({ marginTop: theme.spacing(1) })}>
                            <Typography variant='body2'>
                                Created: {formatDate(createdAt)}
                            </Typography>
                        </Box>
                    )}
                </PageContent>
                {applicationOverview ? null : <Separator />}
                <TabContainer>
                    <Tabs
                        value={newActiveTab?.path}
                        indicatorColor='primary'
                        textColor='primary'
                        variant='scrollable'
                        allowScrollButtonsMobile
                    >
                        {tabs.map((tab) => {
                            return (
                                <PageTab
                                    key={tab.title}
                                    label={tab.title}
                                    value={tab.path}
                                    onClick={() => navigate(tab.path)}
                                    data-testid={`TAB_${tab.title}`}
                                />
                            );
                        })}
                    </Tabs>
                </TabContainer>
            </StyledHeader>
            <ConditionallyRender
                condition={hasAccess(UPDATE_APPLICATION)}
                show={<div>{renderModal()}</div>}
            />
            <Routes>
                {applicationOverview ? (
                    // these bring their own page content, with a header
                    <>
                        <Route
                            path='instances'
                            element={<ConnectedInstances />}
                        />
                        <Route
                            path='tokens'
                            element={<ApplicationApiTokens />}
                        />
                        <Route path='flags' element={<ApplicationFlags />} />
                    </>
                ) : (
                    <Route
                        path='instances'
                        element={
                            <PageContent>
                                <ConnectedInstances />
                            </PageContent>
                        }
                    />
                )}
                <Route
                    path='*'
                    element={
                        <PageContent>
                            <ApplicationOverview />
                        </PageContent>
                    }
                />
            </Routes>
        </>
    );
};
