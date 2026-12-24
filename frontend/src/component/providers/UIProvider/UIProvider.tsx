import React, { useState } from 'react';
import UIContext, { createEmptyToast } from 'contexts/UIContext';
import type { IToast } from 'interfaces/toast';

const UIProvider: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
    const [toastData, setToast] = useState<IToast>(createEmptyToast());
    const [showFeedback, setShowFeedback] = useState(false);
    const [surveyVisible, setSurveyVisible] = useState(false);

    const context = React.useMemo(
        () => ({
            setToast,
            toastData,
            showFeedback,
            setShowFeedback,
            surveyVisible,
            setSurveyVisible,
        }),
        [toastData, showFeedback, surveyVisible],
    );

    return <UIContext.Provider value={context}>{children}</UIContext.Provider>;
};

export default UIProvider;
