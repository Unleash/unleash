import { expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { render } from 'utils/testRenderer';
import { testServerSetup } from 'utils/testServer';
import { ADMIN } from 'component/providers/AccessProvider/permissions';
import { Admin } from './Admin.tsx';

testServerSetup();

test('redirects the old create user address to the Users section, keeping the prefilled name and email', async () => {
    render(
        <Routes>
            <Route path='/admin/*' element={<Admin />} />
        </Routes>,
        {
            route: '/admin/create-user?name=Ann&email=ann@example.com',
            permissions: [{ permission: ADMIN }],
        },
    );

    expect(await screen.findByLabelText('Full name')).toHaveValue('Ann');
    expect(screen.getByLabelText('Email')).toHaveValue('ann@example.com');
    expect(window.location.pathname).toBe('/admin/users/create-user');
});
