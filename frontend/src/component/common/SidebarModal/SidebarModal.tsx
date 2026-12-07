import { type FC, useEffect } from 'react';
import { Modal, Backdrop, styled, IconButton, Tooltip } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import Fade from '@mui/material/Fade';
import { useTracking } from 'hooks/useTracking';
import { SIDEBAR_MODAL_ID } from 'utils/testIds';
import {
    dismissMethodFromCloseReason,
    type Tracking,
} from 'utils/trackingEvents';
import type * as React from 'react';
import {
    ModalCloseGuardProvider,
    useRequestModalClose,
} from './ModalCloseGuard.tsx';

interface ISidebarModalProps {
    open: boolean;
    onClose: () => void;
    label: string;
    onClick?: (e: React.SyntheticEvent) => void;
    children: React.ReactElement<any, any>;
    /**
     * Same contract as the tracking prop on Dialogue.
     */
    tracking?: Tracking;
}

const TRANSITION_DURATION = 250;

const ModalContentWrapper = styled('div')(({ theme }) => ({
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    height: '100vh',
    maxWidth: '98vw',
    overflow: 'auto',
    boxShadow: '0 0 1rem rgba(0, 0, 0, 0.25)',
    background: theme.palette.background.paper,
}));

const FixedWidthContentWrapper = styled(ModalContentWrapper)({
    width: 1300,
});

const StyledIconButton = styled(IconButton)(({ theme }) => ({
    zIndex: 1,
    position: 'absolute',
    top: theme.spacing(3),
    right: theme.spacing(3),
}));

const GuardedModal: FC<ISidebarModalProps> = ({
    open,
    onClose,
    onClick,
    label,
    children,
    tracking,
}) => {
    const trackModal = useTracking(tracking);
    const requestClose = useRequestModalClose();

    useEffect(() => {
        if (open) {
            trackModal('opened');
        }
    }, [open, trackModal]);

    return (
        <Modal
            open={open}
            onClose={(_, reason) =>
                requestClose(() => {
                    trackModal('dismissed', {
                        method: dismissMethodFromCloseReason(reason),
                    });
                    onClose();
                })
            }
            onClick={onClick}
            closeAfterTransition
            aria-label={label}
            slots={{ backdrop: Backdrop }}
            slotProps={{ backdrop: { timeout: TRANSITION_DURATION } }}
            data-testid={SIDEBAR_MODAL_ID}
            sx={{ minHeight: '100vh' }}
        >
            <Fade timeout={TRANSITION_DURATION} in={open}>
                {children}
            </Fade>
        </Modal>
    );
};

export const BaseModal: FC<ISidebarModalProps> = (props) => (
    <ModalCloseGuardProvider>
        <GuardedModal {...props} />
    </ModalCloseGuardProvider>
);

export const SidebarModal: FC<ISidebarModalProps> = (props) => {
    return (
        <BaseModal {...props}>
            <FixedWidthContentWrapper>
                {props.children}
            </FixedWidthContentWrapper>
        </BaseModal>
    );
};

const CloseButton: FC<Pick<ISidebarModalProps, 'onClose' | 'tracking'>> = ({
    onClose,
    tracking,
}) => {
    const trackModal = useTracking(tracking);
    const requestClose = useRequestModalClose();

    return (
        <Tooltip title='Close' arrow describeChild>
            <StyledIconButton
                onClick={() =>
                    requestClose(() => {
                        trackModal('dismissed', { method: 'close-icon' });
                        onClose();
                    })
                }
            >
                <CloseIcon />
            </StyledIconButton>
        </Tooltip>
    );
};

export const DynamicSidebarModal: FC<ISidebarModalProps> = (props) => {
    return (
        <BaseModal {...props}>
            <ModalContentWrapper>
                <CloseButton
                    onClose={props.onClose}
                    tracking={props.tracking}
                />
                {props.children}
            </ModalContentWrapper>
        </BaseModal>
    );
};
